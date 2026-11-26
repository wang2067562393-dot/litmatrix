// Dependency injection is only for local tests. index.ts retains Deno.serve.
import { createCoordinator } from './coordinator.mjs';
import { createExtractService, INSIGHT_PROFILE } from './extract.mjs';
import { MAX_TEXT_CHARS, MIN_TEXT_CHARS } from './config.mjs';

export function application({ db, cloud, requireUser, BackendError }) {
  const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
  const fail = (code, status) => { throw new BackendError(code, status); };
  const coordinator = createCoordinator({ db, BackendError });
  const extract = createExtractService({ db, cloud, coordinator, BackendError });
  const insight = createExtractService({ db, cloud, coordinator, BackendError, profile: INSIGHT_PROFILE });

  async function input(request) {
    if (!request.headers.get('content-type')?.startsWith('application/json')) fail('invalid_input', 400);
    const reader = request.body?.getReader(); if (!reader) fail('invalid_input', 400);
    let size = 0; const chunks = [];
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.length;
        if (size > 512 * 1024) { await reader.cancel(); fail('payload_too_large', 413); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { fail('invalid_input', 400); }
  }

  return async ctx => {
    const request = ctx.request;
    const pathname = new URL(request.url).pathname;
    const match = pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
    if (!match) fail('not_found', 404);
    const path = match[1] || '/';

    if (path === '/api/health' && request.method === 'GET') return Response.json({ ok: true });

    if (path === '/api/extract' && request.method === 'POST') {
      const body = await input(request);
      const requestId = body?.requestId;
      const text = body?.text;
      const fileName = body?.fileName;
      if (!uuid(requestId) || typeof text !== 'string' || text.length < MIN_TEXT_CHARS || text.length > MAX_TEXT_CHARS) fail('invalid_input', 400);
      if (fileName !== undefined && (typeof fileName !== 'string' || fileName.length > 200)) fail('invalid_input', 400);
      const outcome = await extract.start({ requestId, text, fileName: typeof fileName === 'string' ? fileName : undefined });
      return Response.json(outcome, { status: outcome.status === 'done' ? 200 : outcome.status === 'failed' ? 200 : 202 });
    }

    const job = path.match(/^\/api\/extract\/([0-9a-f-]{36})$/);
    if (job && uuid(job[1]) && request.method === 'GET') {
      const outcome = await extract.status(job[1]);
      return Response.json(outcome, { status: outcome.status === 'running' ? 202 : 200 });
    }

    if (path === '/api/insight' && request.method === 'POST') {
      const body = await input(request);
      const requestId = body?.requestId;
      const text = body?.text;
      if (!uuid(requestId) || typeof text !== 'string' || text.length < 200 || text.length > 30000) fail('invalid_input', 400);
      const outcome = await insight.start({ requestId, text });
      return Response.json(outcome, { status: outcome.status === 'running' ? 202 : 200 });
    }

    const insightJob = path.match(/^\/api\/insight\/([0-9a-f-]{36})$/);
    if (insightJob && uuid(insightJob[1]) && request.method === 'GET') {
      const outcome = await insight.status(insightJob[1]);
      return Response.json(outcome, { status: outcome.status === 'running' ? 202 : 200 });
    }

    fail('not_found', 404);
  };
}