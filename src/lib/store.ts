import type { Paper } from './types';
import { normalizeFields } from './types';

const KEY = 'litmatrix.papers.v1';
const RAW_TEXT_CAP = 20000;

export function loadPapers(): Paper[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .filter(p => p && typeof p.id === 'string')
      .map(p => ({
        id: p.id,
        source: ['sample', 'pdf', 'text'].includes(p.source) ? p.source : 'text',
        status: ['extracting', 'ready', 'failed', 'manual'].includes(p.status) ? p.status : 'manual',
        fileName: typeof p.fileName === 'string' ? p.fileName : undefined,
        requestId: typeof p.requestId === 'string' ? p.requestId : undefined,
        resumeSame: p.resumeSame === true,
        error: typeof p.error === 'string' ? p.error : undefined,
        fields: normalizeFields(p.fields),
        rawText: typeof p.rawText === 'string' ? p.rawText.slice(0, RAW_TEXT_CAP) : undefined,
        addedAt: typeof p.addedAt === 'number' ? p.addedAt : 0,
      } satisfies Paper));
  } catch {
    return [];
  }
}

export function savePapers(papers: Paper[]) {
  const trimmed = papers.map(p => ({
    ...p,
    rawText: p.rawText ? p.rawText.slice(0, RAW_TEXT_CAP) : undefined,
  }));
  try { localStorage.setItem(KEY, JSON.stringify(trimmed)); } catch { /* 存储满时忽略，内存状态仍可用 */ }
}