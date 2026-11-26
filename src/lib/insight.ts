import type { Paper, InsightResult } from './types';
import { FIELD_KEYS, FIELD_LABELS, normalizeInsight } from './types';

export type InsightState = {
  key: string;
  requestId: string;
  status: 'running' | 'done' | 'failed';
  result?: InsightResult;
  error?: string;
  resumeSame?: boolean;
};

const KEY = 'litmatrix.insight.v1';

export function usablePapers(papers: Paper[]): Paper[] {
  return papers.filter(p => p.status !== 'extracting' && (p.fields.title || p.fields.method || p.fields.results));
}

export function buildDigest(papers: Paper[]): string {
  return usablePapers(papers).map((p, i) => {
    const lines = FIELD_KEYS.filter(k => p.fields[k]).map(k => `${FIELD_LABELS[k]}: ${p.fields[k]}`);
    return `【文献 ${i + 1}】\n${lines.join('\n')}`;
  }).join('\n\n').slice(0, 30000);
}

export function insightKey(papers: Paper[]): string {
  const source = usablePapers(papers).map(p => `${p.id}:${JSON.stringify(p.fields)}`).join('|');
  let hash = 5381;
  for (let i = 0; i < source.length; i++) hash = ((hash << 5) + hash + source.charCodeAt(i)) | 0;
  return `${usablePapers(papers).length}-${(hash >>> 0).toString(36)}`;
}

export function loadInsight(): InsightState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || typeof v.key !== 'string' || typeof v.requestId !== 'string') return null;
    if (!['running', 'done', 'failed'].includes(v.status)) return null;
    return {
      key: v.key, requestId: v.requestId, status: v.status,
      result: normalizeInsight(v.result) ?? undefined,
      error: typeof v.error === 'string' ? v.error : undefined,
      resumeSame: v.resumeSame === true,
    };
  } catch { return null; }
}

export function saveInsight(state: InsightState | null) {
  try {
    if (state) localStorage.setItem(KEY, JSON.stringify(state));
    else localStorage.removeItem(KEY);
  } catch { /* 存储满时忽略 */ }
}