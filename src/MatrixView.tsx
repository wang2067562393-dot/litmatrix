import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import type { Paper } from './lib/types';
import { MATRIX_COLUMNS, FIELD_LABELS } from './lib/types';

function StatusBadge({ paper }: { paper: Paper }) {
  if (paper.status === 'extracting') return <Badge variant="secondary" className="gap-1"><Spinner className="size-3" />AI 抽取中</Badge>;
  if (paper.status === 'failed') return <Badge variant="destructive">抽取失败</Badge>;
  if (paper.status === 'manual') return <Badge variant="outline">手动</Badge>;
  if (paper.source === 'sample') return <Badge variant="secondary">示例</Badge>;
  return <Badge variant="outline" className="border-primary/40 text-primary">AI 抽取</Badge>;
}

export function MatrixView({ papers, onOpen, onRetry }: {
  papers: Paper[];
  onOpen: (id: string) => void;
  onRetry: (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="sticky left-0 z-10 min-w-52 max-w-64 bg-card">文献</TableHead>
            {MATRIX_COLUMNS.map(key => (
              <TableHead key={key} className="min-w-56">{FIELD_LABELS[key]}</TableHead>
            ))}
            <TableHead className="min-w-24">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {papers.map(paper => (
            <TableRow key={paper.id} className="align-top">
              <TableCell className="sticky left-0 z-10 max-w-64 bg-card">
                <button type="button" onClick={() => onOpen(paper.id)}
                  className="block w-full text-left">
                  <span className="block font-medium leading-snug text-foreground hover:text-primary line-clamp-3">
                    {paper.fields.title || paper.fileName || '未命名文献'}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground line-clamp-1">
                    {[paper.fields.authors, paper.fields.year].filter(Boolean).join(' · ') || paper.fileName || ''}
                  </span>
                  <span className="mt-1.5 block"><StatusBadge paper={paper} /></span>
                </button>
              </TableCell>
              {MATRIX_COLUMNS.map(key => (
                <TableCell key={key} className="max-w-72">
                  {paper.status === 'extracting' ? (
                    <span className="text-xs text-muted-foreground">抽取中…</span>
                  ) : paper.fields[key] ? (
                    <button type="button" onClick={() => onOpen(paper.id)}
                      className="block w-full text-left text-sm leading-relaxed text-foreground/90 hover:text-foreground">
                      <span className="line-clamp-4">{paper.fields[key]}</span>
                    </button>
                  ) : (
                    <button type="button" onClick={() => onOpen(paper.id)}
                      className="text-xs text-muted-foreground hover:text-primary">
                      {paper.status === 'failed' ? '—' : '点击填写'}
                    </button>
                  )}
                </TableCell>
              ))}
              <TableCell>
                <div className="flex flex-col items-start gap-1">
                  <Button variant="ghost" size="sm" onClick={() => onOpen(paper.id)}>编辑</Button>
                  {paper.status === 'failed' && paper.rawText && (
                    <Button variant="ghost" size="sm" className="text-primary" onClick={() => onRetry(paper.id)}>重试</Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}