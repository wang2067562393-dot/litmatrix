export type ExtractOutcome =
  | { status: 'done'; result: Record<string, string> }
  | { status: 'failed'; error: string }
  | { status: 'running' };

export class RequestError extends Error {
  constructor(public code: string, public status = 0, public uncertain = false) { super(code); }
}

async function requestBackend(path: string, init?: RequestInit & { timeoutMs?: number }): Promise<any> {
  const { timeoutMs = 20_000, ...rest } = init ?? {};
  let response: Response;
  try {
    response = await fetch(`/functions/v1/app${path}`, {
      ...rest,
      credentials: 'same-origin',
      signal: rest.signal ?? AbortSignal.timeout(timeoutMs),
    });
  } catch { throw new RequestError('network_error', 0, true); }
  let body: any;
  try { body = await response.json(); } catch { throw new RequestError('invalid_response', response.status, true); }
  if (!response.ok) {
    throw new RequestError(
      typeof body?.error === 'string' ? body.error : 'request_failed',
      response.status,
      response.status >= 500 || response.status === 408,
    );
  }
  return body;
}

function outcome(value: unknown): ExtractOutcome {
  const v = value as ExtractOutcome;
  if (v?.status === 'done' && v.result && typeof v.result === 'object') return v;
  if (v?.status === 'failed') return { status: 'failed', error: typeof v.error === 'string' ? v.error : 'extract_generation_failed' };
  if (v?.status === 'running') return v;
  throw new RequestError('invalid_response', 0, true);
}

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
});

async function runJob(
  basePath: string,
  requestId: string,
  text: string,
  fileName: string,
  signal?: AbortSignal,
): Promise<ExtractOutcome> {
  let current = outcome(await requestBackend(basePath, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ requestId, text, fileName }),
    timeoutMs: 95_000,
    signal,
  }));
  const deadline = Date.now() + 240_000;
  while (current.status === 'running') {
    if (Date.now() > deadline) return current;
    await sleep(4_000, signal);
    current = outcome(await requestBackend(`${basePath}/${requestId}`, { signal }));
  }
  return current;
}

export function extractFields(requestId: string, text: string, fileName: string, signal?: AbortSignal) {
  return runJob('/api/extract', requestId, text, fileName, signal);
}

export function insightFields(requestId: string, text: string, signal?: AbortSignal) {
  return runJob('/api/insight', requestId, text, '文献矩阵', signal);
}

export function message(error: unknown): string {
  const code = error instanceof RequestError ? error.code : typeof error === 'string' ? error : '';
  return ({
    invalid_input: '文本内容不符合要求：需 100–60000 字符的可读文本。扫描版 PDF 请先做 OCR。',
    daily_limit_reached: '今日 AI 抽取额度已用完，请明天再试；你也可以手动填写字段。',
    extract_generation_failed: 'AI 抽取失败，请重试；多次失败可改为手动填写。',
    extract_parse_failed: 'AI 返回的内容无法解析为结构化字段，请重试或手动填写。',
    extract_service_rejected: 'AI 服务拒绝了本次请求，请稍后重试。',
    idempotency_conflict: '同一请求对应了不同文本，请重新添加这篇文献。',
    ai_initialization_pending: 'AI 服务正在初始化，请稍后重试。',
    network_error: '连接中断，尚无法确认本次抽取的结果。可稍后点击重试。',
    invalid_response: '服务返回了无法识别的结果，请重试。',
    not_found: '抽取任务不存在或已过期。',
  } as Record<string, string>)[code] ?? '暂时无法完成操作，请稍后重试。';
}