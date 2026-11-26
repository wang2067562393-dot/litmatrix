import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import type { Paper, PaperFields } from './lib/types';
import { FIELD_KEYS, FIELD_LABELS } from './lib/types';

const SHORT_FIELDS = new Set(['title', 'authors', 'year', 'venue', 'keywords']);

export function PaperSheet({ paper, open, onOpenChange, onSave, onDelete, onRetry }: {
  paper: Paper | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (id: string, fields: PaperFields) => void;
  onDelete: (id: string) => void;
  onRetry: (id: string) => void;
}) {
  const [draft, setDraft] = useState<PaperFields | null>(null);
  useEffect(() => { setDraft(paper ? { ...paper.fields } : null); }, [paper?.id, open]);

  if (!paper || !draft) return null;
  const set = (key: keyof PaperFields, value: string) => setDraft(d => d ? { ...d, [key]: value } : d);
  const canRetry = !!paper.rawText && !!paper.requestId && paper.status !== 'extracting';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="pr-6 text-lg leading-snug">
            {paper.fields.title || paper.fileName || '未命名文献'}
          </SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2">
            {paper.source === 'sample' && <Badge variant="secondary">示例</Badge>}
            {paper.source === 'pdf' && <Badge variant="outline">PDF · {paper.fileName}</Badge>}
            {paper.source === 'text' && <Badge variant="outline">粘贴文本</Badge>}
            {paper.status === 'manual' && <Badge variant="outline">手动填写</Badge>}
            {paper.status === 'failed' && <Badge variant="destructive">抽取失败</Badge>}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-4">
          {paper.status === 'failed' && paper.error && (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {paper.error}
            </div>
          )}
          {FIELD_KEYS.map(key => (
            <div key={key} className="grid gap-1.5">
              <Label htmlFor={`field-${key}`}>{FIELD_LABELS[key]}</Label>
              {SHORT_FIELDS.has(key) ? (
                <Input id={`field-${key}`} value={draft[key]} maxLength={600}
                  onChange={e => set(key, e.target.value)} placeholder={`填写${FIELD_LABELS[key]}`} />
              ) : (
                <Textarea id={`field-${key}`} value={draft[key]} maxLength={600} rows={3}
                  onChange={e => set(key, e.target.value)} placeholder={`填写${FIELD_LABELS[key]}`} />
              )}
            </div>
          ))}
          {paper.rawText && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">查看原文文本（前 2 万字符）</summary>
              <pre className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs leading-relaxed">{paper.rawText}</pre>
            </details>
          )}
        </div>
        <SheetFooter className="flex-row flex-wrap gap-2">
          <Button onClick={() => { onSave(paper.id, draft); onOpenChange(false); }}>保存</Button>
          {canRetry && (
            <Button variant="outline" onClick={() => { onSave(paper.id, draft); onRetry(paper.id); onOpenChange(false); }}>
              重试 AI 抽取
            </Button>
          )}
          <Button variant="ghost" className="text-destructive hover:text-destructive"
            onClick={() => { onDelete(paper.id); onOpenChange(false); }}>
            删除此文献
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}