export type PaperFields = {
  title: string; authors: string; year: string; venue: string;
  problem: string; method: string; dataset: string; metrics: string;
  results: string; limitations: string; keywords: string;
};

export type PaperStatus = 'extracting' | 'ready' | 'failed' | 'manual';
export type PaperSource = 'sample' | 'pdf' | 'text';

export type Paper = {
  id: string;
  source: PaperSource;
  status: PaperStatus;
  fileName?: string;
  requestId?: string;
  resumeSame?: boolean;
  error?: string;
  fields: PaperFields;
  rawText?: string;
  addedAt: number;
};

export const FIELD_KEYS: (keyof PaperFields)[] = ['title', 'authors', 'year', 'venue', 'problem', 'method', 'dataset', 'metrics', 'results', 'limitations', 'keywords'];

export const FIELD_LABELS: Record<keyof PaperFields, string> = {
  title: '标题', authors: '作者', year: '年份', venue: '发表于',
  problem: '研究问题', method: '核心方法', dataset: '数据集', metrics: '评价指标',
  results: '关键结果', limitations: '局限性', keywords: '关键词',
};

export const MATRIX_COLUMNS: (keyof PaperFields)[] = ['problem', 'method', 'dataset', 'metrics', 'results', 'limitations'];

export function emptyFields(): PaperFields {
  return { title: '', authors: '', year: '', venue: '', problem: '', method: '', dataset: '', metrics: '', results: '', limitations: '', keywords: '' };
}

export function normalizeFields(value: unknown): PaperFields {
  const out = emptyFields();
  if (value && typeof value === 'object') {
    for (const key of FIELD_KEYS) {
      const raw = (value as Record<string, unknown>)[key];
      if (typeof raw === 'string') out[key] = raw.slice(0, 600);
    }
  }
  return out;
}

export type InsightResult = {
  overview: string; similarities: string; differences: string; evolution: string; gaps: string;
};

export const INSIGHT_LABELS: Record<keyof InsightResult, string> = {
  overview: '主题概述', similarities: '共性', differences: '差异与权衡', evolution: '演进脉络', gaps: '研究空白与展望',
};

export function normalizeInsight(value: unknown): InsightResult | null {
  if (!value || typeof value !== 'object') return null;
  const out = { overview: '', similarities: '', differences: '', evolution: '', gaps: '' };
  for (const key of Object.keys(out) as (keyof InsightResult)[]) {
    const raw = (value as Record<string, unknown>)[key];
    if (typeof raw === 'string') out[key] = raw.slice(0, 1500);
  }
  return out.overview ? out : null;
}