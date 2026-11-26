import type { Paper, InsightResult } from './types';
import { FIELD_KEYS, FIELD_LABELS, MATRIX_COLUMNS, INSIGHT_LABELS } from './types';

function csvCell(value: string): string {
  const v = value.replace(/\r?\n/g, ' ');
  return /[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCsv(papers: Paper[]): string {
  const header = ['文献', ...FIELD_KEYS.map(k => FIELD_LABELS[k])];
  const rows = papers.map(p => [
    p.fileName || p.fields.title || '未命名文献',
    ...FIELD_KEYS.map(k => p.fields[k] || ''),
  ]);
  const body = [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  return '\uFEFF' + body;
}

function paperHeading(p: Paper, index: number): string {
  const title = p.fields.title || p.fileName || `文献 ${index + 1}`;
  return `${index + 1}. ${title}`;
}

export function toReviewMarkdown(papers: Paper[], insight?: InsightResult | null): string {
  const date = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    '# 文献综述初稿',
    '',
    `> 由文献矩阵 LitMatrix 于 ${date} 自动生成，基于 ${papers.length} 篇文献的结构化抽取结果。**本稿为草稿，观点与表述需人工核对与润色后方可使用。**`,
    '',
    '## 一、主题概述',
    '',
    `本综述整理了 ${papers.length} 篇相关文献。以下逐篇概括其研究问题、方法与关键结果，并在第三节进行横向对比，最后讨论可能的研究空白。`,
    '',
    '## 二、逐篇文献概括',
    '',
  ];
  papers.forEach((p, i) => {
    lines.push(`### ${paperHeading(p, i)}`, '');
    if (p.fields.authors || p.fields.year || p.fields.venue) {
      lines.push(`*${[p.fields.authors, p.fields.venue, p.fields.year].filter(Boolean).join('，')}*`, '');
    }
    if (p.fields.problem) lines.push(`**研究问题**：${p.fields.problem}`, '');
    if (p.fields.method) lines.push(`**方法**：${p.fields.method}`, '');
    if (p.fields.results) lines.push(`**关键结果**：${p.fields.results}`, '');
    if (p.fields.limitations) lines.push(`**局限**：${p.fields.limitations}`, '');
    if (!p.fields.problem && !p.fields.method && !p.fields.results) {
      lines.push('（该文献字段尚未填写完整。）', '');
    }
  });
  lines.push('## 三、横向对比', '');
  lines.push(`| 文献 | ${MATRIX_COLUMNS.map(k => FIELD_LABELS[k]).join(' | ')} |`);
  lines.push(`| --- | ${MATRIX_COLUMNS.map(() => '---').join(' | ')} |`);
  papers.forEach((p, i) => {
    const title = (p.fields.title || p.fileName || `文献 ${i + 1}`).replace(/\|/g, '\\|');
    const cells = MATRIX_COLUMNS.map(k => (p.fields[k] || '—').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|'));
    lines.push(`| ${title} | ${cells.join(' | ')} |`);
  });
  if (insight) {
    lines.push('', '## 四、AI 横向洞察（自动生成，需人工核对）', '');
    for (const key of Object.keys(INSIGHT_LABELS) as (keyof InsightResult)[]) {
      if (insight[key]) lines.push(`### ${INSIGHT_LABELS[key]}`, '', insight[key], '');
    }
  } else {
    lines.push('', '## 四、研究空白与展望（待人工撰写）', '');
    const limitations = papers.filter(p => p.fields.limitations);
    if (limitations.length) {
      lines.push('各文献报告的局限可作为切入点：', '');
      limitations.forEach(p => {
        lines.push(`- ${p.fields.title || p.fileName || '未命名文献'}：${p.fields.limitations}`);
      });
    } else {
      lines.push('（暂无已填写的局限性字段，请结合矩阵补充。）');
    }
  }
  lines.push('', '## 参考列表', '');
  papers.forEach((p, i) => {
    const parts = [p.fields.authors, p.fields.title, p.fields.venue, p.fields.year].filter(Boolean);
    lines.push(`${i + 1}. ${parts.join('. ') || p.fileName || '未命名文献'}`);
  });
  lines.push('');
  return lines.join('\n');
}

export function downloadFile(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}