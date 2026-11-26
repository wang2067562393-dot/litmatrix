import { ensureCloudResources, CloudAgentsError } from './cloud-agents.mjs';
import { APP_SCOPE, EXTRACT_SYSTEM, extractPrompt, INSIGHT_SYSTEM, insightPrompt, SESSION_CREDIT_BUDGET, POLL_BUDGET_MS, POLL_INTERVAL_MS, DAILY_JOB_LIMIT } from './config.mjs';

const FIELDS = ['title', 'authors', 'year', 'venue', 'problem', 'method', 'dataset', 'metrics', 'results', 'limitations', 'keywords'];
const INSIGHT_FIELDS = ['overview', 'similarities', 'differences', 'evolution', 'gaps'];

function parseJsonBlock(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch { return null; }
}

function parseExtraction(text) {
  const value = parseJsonBlock(text);
  if (!value) return null;
  const out = {};
  for (const field of FIELDS) {
    const raw = value[field];
    out[field] = typeof raw === 'string' ? raw.slice(0, 600) : (typeof raw === 'number' ? String(raw) : '');
  }
  if (!out.title && !out.method && !out.results) return null;
  return out;
}

function parseInsight(text) {
  const value = parseJsonBlock(text);
  if (!value) return null;
  const out = {};
  for (const field of INSIGHT_FIELDS) {
    const raw = value[field];
    out[field] = typeof raw === 'string' ? raw.slice(0, 1500) : '';
  }
  if (!out.overview || (!out.similarities && !out.differences && !out.gaps)) return null;
  return out;
}

export const EXTRACT_PROFILE = {
  agentName: 'LitMatrix literature extractor',
  purpose: 'paper-extraction',
  sessionTitle: '文献结构化抽取',
  system: EXTRACT_SYSTEM,
  buildPrompt: extractPrompt,
  parse: parseExtraction,
};

export const INSIGHT_PROFILE = {
  agentName: 'LitMatrix matrix synthesizer',
  purpose: 'matrix-insight',
  sessionTitle: '文献矩阵横向洞察',
  system: INSIGHT_SYSTEM,
  buildPrompt: text => insightPrompt(text),
  parse: parseInsight,
};

export function createExtractService({ db, cloud, coordinator, BackendError, profile = EXTRACT_PROFILE }) {
  const fail = (code, status) => { throw new BackendError(code, status); };
  const rows = result => { if (result.error) fail(result.error.code, result.error.status); return result.data; };
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  async function sha256(value) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  }

  async function readJob(requestId) {
    const found = rows(await db.from('extract_jobs')
      .select('request_id,fingerprint,status,session_id,result,error,version,created_at')
      .eq('request_id', requestId).limit(1));
    return found?.[0] ?? null;
  }

  async function patchJob(job, patch) {
    const updated = rows(await db.from('extract_jobs')
      .update({ ...patch, version: job.version + 1, updated_at: new Date().toISOString() })
      .eq('request_id', job.request_id).eq('version', job.version)
      .select('request_id,fingerprint,status,session_id,result,error,version,created_at'));
    return updated?.[0] ?? readJob(job.request_id);
  }

  async function bumpDailyUsage() {
    const day = new Date().toISOString().slice(0, 10);
    for (let attempt = 0; attempt < 4; attempt++) {
      const inserted = rows(await db.from('usage_days').insertIfAbsent({ day, count: 1, version: 1 }, { onConflict: 'day' }).select('day,count,version'));
      if (inserted?.length) return;
      const found = rows(await db.from('usage_days').select('day,count,version').eq('day', day).limit(1));
      const row = found?.[0];
      if (!row) continue;
      if (row.count >= DAILY_JOB_LIMIT) fail('daily_limit_reached', 429);
      const updated = rows(await db.from('usage_days').update({ count: row.count + 1, version: row.version + 1 }).eq('day', day).eq('version', row.version).select('day'));
      if (updated?.length) return;
    }
    fail('service_busy', 503);
  }

  async function selectModel() {
    const result = await cloud.request('/api/v1/cloud/models');
    const list = Array.isArray(result?.data) ? result.data : [];
    const enabled = list.filter(m => m && typeof m.id === 'string' && m.enabled !== false && m.status !== 'disabled');
    if (!enabled.length) fail('ai_not_configured', 503);
    const sorted = enabled.map(m => m.id).sort();
    return sorted.find(id => /max|pro|plus/i.test(id)) ?? sorted[0];
  }

  async function ensureResources() {
    const model = await selectModel();
    return ensureCloudResources({
      client: cloud,
      coordinator,
      applicationScope: APP_SCOPE,
      agent: {
        name: profile.agentName,
        model,
        system: profile.system,
        tools: [],
        metadata: { app: 'litmatrix', purpose: profile.purpose },
      },
      environment: { name: 'LitMatrix extraction environment', config: { type: 'cloud' } },
    });
  }

  async function listEvents(sessionId) {
    const events = [];
    let page;
    for (let i = 0; i < 10; i++) {
      const query = `order=asc&limit=100&types=user.message,agent.message,session.status_idle,session.error${page ? `&page=${encodeURIComponent(page)}` : ''}`;
      const result = await cloud.request(`/api/v1/cloud/sessions/${sessionId}/events?${query}`);
      if (!Array.isArray(result?.data)) fail('ai_response_invalid', 503);
      events.push(...result.data);
      if (!result.has_more) return { events, complete: true };
      if (typeof result.next_page !== 'string' || !result.next_page) return { events, complete: false };
      page = result.next_page;
    }
    return { events, complete: false };
  }

  function eventText(event) {
    return Array.isArray(event?.content)
      ? event.content.filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n')
      : '';
  }

  // Returns {state:'done',result} | {state:'failed',error} | {state:'running'}
  function evaluateEvents(events, complete) {
    const userIdx = events.findIndex(e => e?.type === 'user.message');
    const agentMessages = events.filter(e => e?.type === 'agent.message');
    if (agentMessages.length) {
      const parsed = profile.parse(eventText(agentMessages[agentMessages.length - 1]));
      if (parsed) return { state: 'done', result: parsed };
      return { state: 'failed', error: 'extract_parse_failed' };
    }
    const fatal = events.some(e => e?.type === 'session.error' && ['exhausted', 'terminal'].includes(e?.error?.retry_status?.type));
    if (fatal) return { state: 'failed', error: 'extract_generation_failed' };
    const idleAfterUser = userIdx >= 0 && events.slice(userIdx + 1).some(e => e?.type === 'session.status_idle');
    if (idleAfterUser && complete) return { state: 'failed', error: 'extract_generation_failed' };
    return { state: 'running' };
  }

  async function pollUntilSettled(job, budgetMs) {
    const deadline = Date.now() + budgetMs;
    for (;;) {
      let evaluation;
      try {
        const { events, complete } = await listEvents(job.session_id);
        evaluation = evaluateEvents(events, complete);
      } catch (error) {
        if (error instanceof CloudAgentsError && ['ai_access_denied', 'ai_resource_not_found'].includes(error.code)) {
          job = await patchJob(job, { status: 'failed', error: 'extract_generation_failed' });
          return { status: 'failed', error: 'extract_generation_failed' };
        }
        evaluation = { state: 'running' };
      }
      if (evaluation.state === 'done') {
        job = await patchJob(job, { status: 'done', result: JSON.stringify(evaluation.result), error: null });
        return { status: 'done', result: evaluation.result };
      }
      if (evaluation.state === 'failed') {
        job = await patchJob(job, { status: 'failed', error: evaluation.error });
        return { status: 'failed', error: evaluation.error };
      }
      if (Date.now() + POLL_INTERVAL_MS > deadline) return { status: 'running' };
      await sleep(POLL_INTERVAL_MS);
    }
  }

  async function findSessionByRequest(requestId) {
    let page;
    const matches = [];
    for (let i = 0; i < 20; i++) {
      const result = await cloud.request(`/api/v1/cloud/sessions?limit=100${page ? `&page=${encodeURIComponent(page)}` : ''}`);
      if (!Array.isArray(result?.data)) fail('ai_response_invalid', 503);
      for (const session of result.data) {
        if (session && !session.archived_at && session.metadata?.app === 'litmatrix' && session.metadata?.request_id === requestId) matches.push(session);
      }
      if (!result.has_more) return matches;
      if (typeof result.next_page !== 'string' || !result.next_page) return matches;
      page = result.next_page;
    }
    return matches;
  }

  async function createSession(job, binding) {
    try {
      const session = await cloud.request('/api/v1/cloud/sessions', {
        method: 'POST',
        body: {
          ...binding,
          title: profile.sessionTitle,
          metadata: { app: 'litmatrix', request_id: job.request_id },
          budget: { type: 'limit', max_credit_cost: SESSION_CREDIT_BUDGET },
        },
      });
      if (typeof session?.id !== 'string' || !session.id.startsWith('sess_')) fail('ai_response_invalid', 503);
      return patchJob(job, { session_id: session.id, status: 'sending' });
    } catch (error) {
      if (error instanceof CloudAgentsError && error.outcome === 'rejected') {
        await patchJob(job, { status: 'failed', error: 'extract_service_rejected' });
        fail('extract_service_rejected', 503);
      }
      // Unknown outcome: keep creating_session; a later request reconciles by metadata.
      throw error;
    }
  }

  async function sendMessage(job, text, fileName) {
    try {
      const result = await cloud.request(`/api/v1/cloud/sessions/${job.session_id}/events`, {
        method: 'POST',
        body: { events: [{ type: 'user.message', content: [{ type: 'text', text: profile.buildPrompt(text, fileName) }] }] },
      });
      const accepted = Array.isArray(result?.data) ? result.data : (result?.id ? [result] : []);
      return patchJob(job, { status: 'running', event_id: accepted[0]?.id ?? null });
    } catch (error) {
      if (error instanceof CloudAgentsError && error.outcome === 'rejected') {
        await patchJob(job, { status: 'failed', error: 'extract_service_rejected' });
        fail('extract_service_rejected', 503);
      }
      throw error;
    }
  }

  function publicState(job) {
    if (job.status === 'done') {
      let result = null;
      try { result = JSON.parse(job.result); } catch { /* fall through to failed */ }
      if (result) return { status: 'done', result };
      return { status: 'failed', error: 'extract_parse_failed' };
    }
    if (job.status === 'failed') return { status: 'failed', error: job.error || 'extract_generation_failed' };
    return { status: 'running' };
  }

  return {
    async start({ requestId, text, fileName }) {
      const fingerprint = await sha256(text);
      const inserted = rows(await db.from('extract_jobs').insertIfAbsent(
        { request_id: requestId, fingerprint, status: 'new', version: 1 },
        { onConflict: 'request_id' },
      ).select('request_id,fingerprint,status,session_id,result,error,version,created_at'));
      let job = inserted?.[0];
      if (!job) {
        job = await readJob(requestId);
        if (!job) fail('service_busy', 503);
        if (job.fingerprint !== fingerprint) fail('idempotency_conflict', 409);
        if (job.status !== 'new') return this.resume(job, text, fileName);
      }
      // 'new' 状态尚未产生 AI 调用；每次引导都计额度，避免失败重试绕过每日上限。
      await bumpDailyUsage();
      try {
        const binding = await ensureResources();
        job = await patchJob(job, { status: 'creating_session' });
        job = await createSession(job, binding);
        job = await sendMessage(job, text, fileName);
        return await pollUntilSettled(job, POLL_BUDGET_MS);
      } catch (error) {
        if (error instanceof BackendError) throw error;
        if (error instanceof CloudAgentsError && error.outcome === 'rejected') {
          const current = await readJob(requestId);
          if (current && !['done', 'failed'].includes(current.status)) await patchJob(current, { status: 'failed', error: 'extract_service_rejected' });
          fail('extract_service_rejected', 503);
        }
        // Unknown cloud outcome or pending initialization: work stays recoverable.
        return { status: 'running' };
      }
    },

    async resume(job, text, fileName) {
      const settled = publicState(job);
      if (settled.status !== 'running') return settled;
      try {
        if (job.status === 'creating_session' || !job.session_id) {
          const matches = await findSessionByRequest(job.request_id);
          if (matches.length > 1) fail('extract_conflict', 409);
          if (matches.length === 1) {
            job = await patchJob(job, { session_id: matches[0].id, status: 'sending' });
          } else {
            return { status: 'running' };
          }
        }
        if (job.status === 'sending') {
          const { events, complete } = await listEvents(job.session_id);
          if (events.some(e => e?.type === 'user.message')) {
            job = await patchJob(job, { status: 'running' });
          } else if (complete) {
            if (!text) return { status: 'running' };
            job = await sendMessage(job, text, fileName);
          } else {
            return { status: 'running' };
          }
        }
        return await pollUntilSettled(job, 12000);
      } catch (error) {
        if (error instanceof BackendError) throw error;
        return { status: 'running' };
      }
    },

    async status(requestId) {
      const job = await readJob(requestId);
      if (!job) fail('not_found', 404);
      const settled = publicState(job);
      if (settled.status !== 'running') return settled;
      return this.resume(job, null, null);
    },
  };
}