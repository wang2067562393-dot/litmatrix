// Local fixtures only. This directory stays outside both upload roots.
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export class LocalError extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }

export function createMemoryRuntime() {
  const tables = { qca_locks: [], extract_jobs: [], usage_days: [] };
  const state = { failExtract: false };
  function reset() {
    tables.qca_locks.length = 0; tables.extract_jobs.length = 0; tables.usage_days.length = 0;
    state.failExtract = false;
    cloudState.agents.length = 0; cloudState.environments.length = 0; cloudState.sessions.length = 0;
  }
  const db = { from(table) {
    if (!(table in tables)) throw new LocalError('invalid_table', 400);
    const filters = [], order = []; let mode = 'read', values, conflict, columns, count = 1000;
    const query = {
      select(value) { columns = value; return query; }, eq(key, value) { filters.push([key, value]); return query; },
      order(key, options = {}) { order.push([key, options.ascending !== false]); return query; }, limit(value) { count = value; return query; },
      insert(value) { mode = 'insert'; values = value; return query; },
      insertIfAbsent(value, options) { mode = 'insert'; values = value; conflict = options.onConflict.split(','); return query; },
      update(value) { mode = 'update'; values = value; return query; },
      then(fulfilled, rejected) {
        return Promise.resolve().then(() => {
          let result;
          if (mode === 'insert') {
            if (conflict && tables[table].some(row => conflict.every(key => row[key] === values[key]))) result = [];
            else { const row = { created_at: new Date().toISOString(), ...values }; tables[table].push(row); result = [row]; }
          } else {
            result = tables[table].filter(row => filters.every(([key, value]) => row[key] === value));
            if (mode === 'update') result.forEach(row => Object.assign(row, values));
          }
          for (const [key, asc] of [...order].reverse()) result = [...result].sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (asc ? 1 : -1));
          result = result.slice(0, count).map(row => columns ? Object.fromEntries(columns.split(',').map(key => [key, row[key]])) : { ...row });
          return { data: result, error: null };
        }).then(fulfilled, rejected);
      },
    };
    return query;
  } };

  // In-memory fake of the Cloud Agents API: exercises the real coordinator and intent logic.
  const cloudState = { agents: [], environments: [], sessions: [] };
  let eventSeq = 0;
  const evtId = () => `evt_local${++eventSeq}`;
  const cloud = {
    async request(path, { method = 'GET', body } = {}) {
      const url = new URL(path, 'https://fake.local');
      const p = url.pathname;
      if (p === '/api/v1/cloud/models') return { data: [{ id: 'local-fake-max', enabled: true }] };
      if (p === '/api/v1/cloud/agents' && method === 'POST') {
        const agent = { id: `agent_local${cloudState.agents.length + 1}`, version: 1, metadata: body.metadata };
        cloudState.agents.push(agent); return agent;
      }
      if (p === '/api/v1/cloud/environments' && method === 'POST') {
        const env = { id: `env_local${cloudState.environments.length + 1}`, metadata: body.metadata };
        cloudState.environments.push(env); return env;
      }
      if (p === '/api/v1/cloud/agents') return { data: cloudState.agents, has_more: false };
      if (p === '/api/v1/cloud/environments') return { data: cloudState.environments, has_more: false };
      if (p === '/api/v1/cloud/sessions' && method === 'POST') {
        const session = { id: `sess_local${cloudState.sessions.length + 1}`, metadata: body.metadata, archived_at: null, events: [] };
        cloudState.sessions.push(session); return { id: session.id, metadata: session.metadata };
      }
      if (p === '/api/v1/cloud/sessions') return { data: cloudState.sessions.map(s => ({ id: s.id, metadata: s.metadata, archived_at: s.archived_at })), has_more: false };
      const eventsMatch = p.match(/^\/api\/v1\/cloud\/sessions\/(sess_[A-Za-z0-9]+)\/events$/);
      if (eventsMatch) {
        const session = cloudState.sessions.find(s => s.id === eventsMatch[1]);
        if (!session) throw new LocalError('ai_resource_not_found', 404);
        if (method === 'POST') {
          const text = body.events[0].content[0].text;
          const userEvent = { id: evtId(), type: 'user.message', content: [{ type: 'text', text }] };
          session.events.push(userEvent);
          const fail = state.failExtract; state.failExtract = false;
          setTimeout(() => {
            if (fail) {
              session.events.push({ id: evtId(), type: 'session.error', error: { type: 'unknown_error', retry_status: { type: 'exhausted' } } });
            } else if (text.includes('横向综合分析')) {
              session.events.push({ id: evtId(), type: 'agent.message', content: [{ type: 'text', text: JSON.stringify({
                overview: '本地模拟洞察：这批文献围绕同一主题展开。',
                similarities: '模拟共性：均采用数据驱动范式。',
                differences: '模拟差异：方法一侧重结构先验，方法二侧重规模扩展。',
                evolution: '模拟演进：从结构化建模走向大规模预训练。',
                gaps: '- 模拟空白一：低资源场景验证不足\n- 模拟空白二：可解释性欠缺\n- 仅本地有效（推断）',
              }) }] });
            } else {
              const firstLine = text.split('\n').find(line => line.trim().length > 10) ?? '本地模拟论文';
              session.events.push({ id: evtId(), type: 'agent.message', content: [{ type: 'text', text: JSON.stringify({
                title: firstLine.slice(0, 80), authors: '本地模拟作者', year: '2024', venue: 'Local Fixture Conf',
                problem: '这是本地模拟抽取结果，用于开发调试。', method: '模拟方法：内存夹具直接生成结构化字段。',
                dataset: '本地夹具数据', metrics: '准确率', results: '模拟结果：流程跑通。', limitations: '仅本地有效（推断）', keywords: '模拟,本地,测试',
              }) }] });
            }
            session.events.push({ id: evtId(), type: 'session.status_idle' });
          }, 1500);
          return { data: [userEvent] };
        }
        return { data: session.events, has_more: false };
      }
      throw new LocalError('ai_request_invalid', 400);
    },
    async findResources(kind, metadata) {
      const list = kind === 'agents' ? cloudState.agents : cloudState.environments;
      return list.filter(r => !r.archived_at && Object.entries(metadata).every(([k, v]) => r.metadata?.[k] === v));
    },
  };

  reset();
  return { db, cloud, state, tables, reset, BackendError: LocalError, requireUser(ctx) { return ctx.user ?? { id: 'local' }; } };
}

const controls = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>本地测试控制台</title><style>body{font:16px/1.7 system-ui;max-width:700px;margin:50px auto;padding:20px;color:#1a2b3c}button{font:inherit;padding:10px;margin:6px;border:1px solid #b9c6d2;background:#f2f6f9;border-radius:6px;cursor:pointer}p{color:#5b6e7e}</style><h1>本地测试控制台</h1><p>只影响本次内存数据，不连接云端。AI 抽取使用本地模拟响应。</p><p><a href="/">← 返回工作台</a></p><div id="controls"></div><p id="status" role="status"></p><script>const actions={'reset':'重置全部数据','fail-extract':'下一次 AI 抽取失败'};for(const [action,label]of Object.entries(actions)){const b=document.createElement('button');b.textContent=label;b.onclick=async()=>{const r=await fetch('/__local/control',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action})});document.querySelector('#status').textContent=r.ok?'已设置：'+label:'设置失败'};document.querySelector('#controls').append(b)}</script></html>`;

export async function startLocalBackend(application, { port = 0 } = {}) {
  const runtime = createMemoryRuntime(), handle = application(runtime);
  const server = createServer(async (incoming, outgoing) => {
    try {
      const url = new URL(incoming.url, `http://${incoming.headers.host}`);
      if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new LocalError('invalid_host', 403);
      if (!['GET', 'HEAD'].includes(incoming.method) && incoming.headers.origin && incoming.headers.origin !== url.origin) throw new LocalError('invalid_origin', 403);
      let size = 0; const chunks = [];
      for await (const chunk of incoming) { size += chunk.length; if (size > 1024 * 1024) throw new LocalError('payload_too_large', 413); chunks.push(chunk); }
      const request = new Request(url, { method: incoming.method, headers: incoming.headers, ...(['GET', 'HEAD'].includes(incoming.method) ? {} : { body: Buffer.concat(chunks) }) });
      let response;
      if (url.pathname === '/__local/' && incoming.method === 'GET') response = new Response(controls, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      else if (url.pathname === '/__local/control' && incoming.method === 'POST') {
        const { action } = await request.json();
        if (action === 'reset') runtime.reset();
        else if (action === 'fail-extract') runtime.state.failExtract = true;
        else throw new LocalError('invalid_control', 400);
        response = Response.json({ ok: true });
      } else {
        response = await handle({ request, user: { id: 'local' } });
      }
      outgoing.writeHead(response.status, { ...Object.fromEntries(response.headers), 'cache-control': 'no-store' }); outgoing.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) { outgoing.writeHead(error instanceof LocalError ? error.status : 500, { 'content-type': 'application/json', 'cache-control': 'no-store' }); outgoing.end(JSON.stringify({ error: error instanceof LocalError ? error.code : 'local_failure' })); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return { runtime, server, origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { application } = await import(/* @vite-ignore */ new URL('../functions/routes.mjs', import.meta.url).href);
  const backend = await startLocalBackend(application);
  process.env.RECORDS_LOCAL_API = backend.origin;
  const vite = await import('vite');
  let frontend;
  try { frontend = await vite.createServer(); await frontend.listen(); frontend.printUrls(); }
  catch (error) { await backend.close(); throw error; }
  console.log('Local fixture mode. Data resets on restart. Open /__local/ for controls.');
  const stop = async () => { await frontend.close(); await backend.close(); process.exit(0); };
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
}