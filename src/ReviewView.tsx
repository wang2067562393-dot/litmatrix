import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import type { Paper } from './lib/types';
import { MATRIX_COLUMNS, FIELD_LABELS, INSIGHT_LABELS } from './lib/types';
import type { InsightState } from './lib/insight';
import { usablePapers } from './lib/insight';

export function ReviewView({ papers, insight, insightStale, onGenerate }: {
  papers: Paper[];
  insight: InsightState | null;
  insightStale: boolean;
  onGenerate: () => void;
}) {
  const usable = usablePapers(papers);
  const withLimitations = usable.filter(p => p.fields.limitations);
  const running = insight?.status === 'running' && !insightStale;
  const freshResult = insight?.status === 'done' && !insightStale ? insight.result : null;
  const failed = insight?.status === 'failed' && !insightStale;
  return (
    <div className="mx-auto max-w-3xl rounded-lg border bg-card px-6 py-8 sm:px-10">
      <p className="mb-4 rounded-md bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        本页为自动生成的综述初稿预览，观点与表述需人工核对与润色后方可使用。点击右上角「导出」可下载 Markdown 全文。
      </p>
      <div className="mb-6 flex flex-wrap items-center gap-2 rounded-md border border-primary/25 bg-primary/5 px-3 py-2.5">
        <Sparkles className="size-4 shrink-0 text-primary" />
        <p className="text-xs leading-relaxed text-foreground/80">
          AI 横向洞察：把整个矩阵交给 AI，生成共性、差异、演进脉络与研究空白。
          {insightStale && insight?.status === 'done' && <span className="text-destructive">（矩阵已变化，建议重新生成）</span>}
        </p>
        <Button size="sm" className="ml-auto" onClick={onGenerate}
          disabled={running || usable.length < 2}>
          {running ? <><Spinner className="size-3.5" />分析中…</> : freshResult || insightStale ? '重新生成洞察' : '生成 AI 横向洞察'}
        </Button>
      </div>
      {usable.length < 2 && <p className="mb-4 text-xs text-muted-foreground">至少需要 2 篇已填写字段的文献。</p>}
      {failed && (
        <p className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">{insight?.error}</p>
      )}
      <h1 className="font-serif text-2xl font-bold">文献综述初稿</h1>

      <h2 className="mt-8 font-serif text-lg font-semibold">一、主题概述</h2>
      <p className="mt-2 text-sm leading-7">
        本综述整理了 {usable.length} 篇相关文献。以下逐篇概括其研究问题、方法与关键结果，并在第三节进行横向对比，最后讨论可能的研究空白。
      </p>

      <h2 className="mt-8 font-serif text-lg font-semibold">二、逐篇文献概括</h2>
      {usable.map((p, i) => (
        <section key={p.id} className="mt-5">
          <h3 className="font-serif text-base font-semibold">
            {i + 1}. {p.fields.title || p.fileName || `文献 ${i + 1}`}
          </h3>
          {(p.fields.authors || p.fields.year || p.fields.venue) && (
            <p className="mt-1 text-xs italic text-muted-foreground">
              {[p.fields.authors, p.fields.venue, p.fields.year].filter(Boolean).join('，')}
            </p>
          )}
          <dl className="mt-2 space-y-1.5 text-sm leading-7">
            {p.fields.problem && <p><span className="font-medium">研究问题：</span>{p.fields.problem}</p>}
            {p.fields.method && <p><span className="font-medium">方法：</span>{p.fields.method}</p>}
            {p.fields.results && <p><span className="font-medium">关键结果：</span>{p.fields.results}</p>}
            {p.fields.limitations && <p><span className="font-medium">局限：</span>{p.fields.limitations}</p>}
            {!p.fields.problem && !p.fields.method && !p.fields.results && (
              <p className="text-muted-foreground">（该文献字段尚未填写完整。）</p>
            )}
          </dl>
        </section>
      ))}

      <h2 className="mt-8 font-serif text-lg font-semibold">三、横向对比</h2>
      <div className="mt-3 overflow-x-auto rounded-md border">
        <table className="w-full text-xs leading-relaxed">
          <thead>
            <tr className="border-b bg-muted/60 text-left">
              <th className="px-3 py-2 font-medium">文献</th>
              {MATRIX_COLUMNS.map(k => <th key={k} className="min-w-36 px-3 py-2 font-medium">{FIELD_LABELS[k]}</th>)}
            </tr>
          </thead>
          <tbody>
            {usable.map((p, i) => (
              <tr key={p.id} className="border-b last:border-0 align-top">
                <td className="max-w-44 px-3 py-2 font-medium">{p.fields.title || p.fileName || `文献 ${i + 1}`}</td>
                {MATRIX_COLUMNS.map(k => <td key={k} className="px-3 py-2">{p.fields[k] || '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {freshResult ? (
        <>
          <h2 className="mt-8 font-serif text-lg font-semibold">四、AI 横向洞察（自动生成，需人工核对）</h2>
          {(Object.keys(INSIGHT_LABELS) as (keyof typeof INSIGHT_LABELS)[]).filter(k => freshResult[k]).map(k => (
            <section key={k} className="mt-4">
              <h3 className="text-sm font-semibold text-primary">{INSIGHT_LABELS[k]}</h3>
              {k === 'gaps' ? (
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-7">
                  {freshResult.gaps.split(/\r?\n/).map(l => l.replace(/^-\s*/, '').trim()).filter(Boolean).map((line, i) => <li key={i}>{line}</li>)}
                </ul>
              ) : (
                <p className="mt-1.5 text-sm leading-7">{freshResult[k]}</p>
              )}
            </section>
          ))}
        </>
      ) : (
        <>
          <h2 className="mt-8 font-serif text-lg font-semibold">四、研究空白与展望（待人工撰写，或生成 AI 横向洞察）</h2>
          {withLimitations.length ? (
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-7">
              {withLimitations.map(p => (
                <li key={p.id}><span className="font-medium">{p.fields.title || p.fileName || '未命名文献'}：</span>{p.fields.limitations}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">（暂无已填写的局限性字段，请结合矩阵补充。）</p>
          )}
        </>
      )}

      <h2 className="mt-8 font-serif text-lg font-semibold">参考列表</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-7">
        {usable.map((p, i) => (
          <li key={p.id}>
            {[p.fields.authors, p.fields.title, p.fields.venue, p.fields.year].filter(Boolean).join('. ') || p.fileName || `文献 ${i + 1}`}
          </li>
        ))}
      </ol>
    </div>
  );
}