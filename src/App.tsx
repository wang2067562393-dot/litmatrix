import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BookOpenText, Download, FileUp, FlaskConical, Plus, ClipboardPaste, FileDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toaster } from '@/components/ui/sonner';
import { extractFields, insightFields, message, RequestError } from './api';
import type { Paper, PaperFields } from './lib/types';
import { emptyFields, normalizeFields, normalizeInsight } from './lib/types';
import { SAMPLE_PAPERS } from './lib/samples';
import { loadPapers, savePapers } from './lib/store';
import { extractPdfText } from './lib/pdf';
import { toCsv, toReviewMarkdown, downloadFile } from './lib/export';
import type { InsightState } from './lib/insight';
import { buildDigest, insightKey, loadInsight, saveInsight, usablePapers } from './lib/insight';
import { MatrixView } from './MatrixView';
import { ReviewView } from './ReviewView';
import { PaperSheet } from './PaperSheet';

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_TEXT = 20000;

export default function App() {
  const [papers, setPapers] = useState<Paper[]>(loadPapers);
  const [tab, setTab] = useState<'matrix' | 'review'>('matrix');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [textOpen, setTextOpen] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [dragging, setDragging] = useState(false);
  const [insight, setInsight] = useState<InsightState | null>(loadInsight);

  const papersRef = useRef(papers);
  papersRef.current = papers;
  const insightRef = useRef(insight);
  insightRef.current = insight;
  const controllers = useRef(new Map<string, AbortController>());
  const fileInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const resumed = useRef(false);

  useEffect(() => { savePapers(papers); }, [papers]);
  useEffect(() => { saveInsight(insight); }, [insight]);

  const patchPaper = useCallback((id: string, patch: Partial<Paper>) => {
    setPapers(list => list.map(p => p.id === id ? { ...p, ...patch } : p));
  }, []);

  const runExtraction = useCallback(async (paper: Paper) => {
    const id = paper.id;
    if (!paper.rawText) return;
    // 明确失败的任务重试时换新 requestId；超时/网络中断等不确定结果沿用原 requestId 幂等续查。
    const requestId = paper.status === 'failed' && !paper.resumeSame ? crypto.randomUUID() : paper.requestId;
    if (!requestId) return;
    controllers.current.get(id)?.abort();
    const controller = new AbortController();
    controllers.current.set(id, controller);
    patchPaper(id, { status: 'extracting', error: undefined, requestId });
    const text = paper.rawText;
    if (text.length < 100) {
      patchPaper(id, { status: 'failed', error: message('invalid_input'), resumeSame: false });
      return;
    }
    try {
      const outcome = await extractFields(requestId, text, paper.fileName || '文献', controller.signal);
      if (outcome.status === 'done') {
        patchPaper(id, { status: 'ready', fields: normalizeFields(outcome.result), error: undefined, resumeSame: false });
        toast.success(`「${paper.fileName || '文献'}」抽取完成`);
      } else if (outcome.status === 'failed') {
        patchPaper(id, { status: 'failed', error: message(outcome.error), resumeSame: false });
      } else {
        patchPaper(id, { status: 'failed', resumeSame: true, error: '等待超时，AI 可能仍在处理。点击「重试」可继续查询同一任务，不会重复计费。' });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      patchPaper(id, { status: 'failed', error: message(error), resumeSame: error instanceof RequestError && error.uncertain });
    } finally {
      controllers.current.delete(id);
    }
  }, [patchPaper]);

  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    for (const p of papersRef.current) {
      if (p.status === 'extracting' && p.requestId && p.rawText) void runExtraction(p);
    }
  }, [runExtraction]);

  const generateInsight = useCallback(async (resume = false) => {
    const list = papersRef.current;
    if (usablePapers(list).length < 2) { toast.error('至少需要 2 篇已填写字段的文献才能生成横向洞察'); return; }
    const key = insightKey(list);
    const prev = insightRef.current;
    if (!resume && prev?.status === 'running' && prev.key === key) return;
    const requestId = (resume || (prev?.key === key && prev.status === 'failed' && prev.resumeSame)) && prev?.requestId
      ? prev.requestId : crypto.randomUUID();
    const digest = buildDigest(list);
    setInsight({ key, requestId, status: 'running' });
    try {
      const outcome = await insightFields(requestId, digest);
      if (outcome.status === 'done') {
        const result = normalizeInsight(outcome.result);
        if (result) {
          setInsight({ key, requestId, status: 'done', result });
          toast.success('AI 横向洞察已生成');
        } else {
          setInsight({ key, requestId, status: 'failed', error: message('extract_parse_failed') });
        }
      } else if (outcome.status === 'failed') {
        setInsight({ key, requestId, status: 'failed', error: message(outcome.error) });
      } else {
        setInsight({ key, requestId, status: 'failed', resumeSame: true, error: '等待超时，AI 可能仍在处理。点击「重试」继续查询同一任务。' });
      }
    } catch (error) {
      setInsight({ key, requestId, status: 'failed', error: message(error), resumeSame: error instanceof RequestError && error.uncertain });
    }
  }, []);

  const insightResumed = useRef(false);
  useEffect(() => {
    if (insightResumed.current) return;
    insightResumed.current = true;
    const saved = insightRef.current;
    if (saved?.status === 'running' && saved.key === insightKey(papersRef.current)) void generateInsight(true);
  }, [generateInsight]);

  const addFiles = useCallback(async (files: File[]) => {
    const pdfs = files.filter(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (!pdfs.length) { toast.error('请选择 PDF 文件'); return; }
    for (const file of pdfs) {
      if (file.size > MAX_PDF_BYTES) { toast.error(`「${file.name}」超过 10 MB，已跳过`); continue; }
      const id = crypto.randomUUID();
      try {
        toast.info(`正在解析「${file.name}」…`);
        const text = await extractPdfText(file);
        const paper: Paper = {
          id, source: 'pdf', status: 'extracting', fileName: file.name,
          requestId: crypto.randomUUID(), fields: emptyFields(),
          rawText: text.slice(0, MAX_TEXT), addedAt: Date.now(),
        };
        if (text.length < 100) {
          paper.status = 'failed';
          paper.error = 'PDF 中几乎没有可提取的文字（可能是扫描版）。请先 OCR，或手动填写字段。';
          setPapers(list => [...list, paper]);
          setActiveId(id);
          continue;
        }
        setPapers(list => [...list, paper]);
        void runExtraction(paper);
      } catch {
        toast.error(`「${file.name}」解析失败，可能已加密或损坏`);
      }
    }
  }, [runExtraction]);

  const loadSamples = useCallback(() => {
    const existing = new Set(papersRef.current.map(p => p.id));
    const fresh = SAMPLE_PAPERS.filter(p => !existing.has(p.id)).map(p => ({ ...p, addedAt: Date.now() }));
    if (!fresh.length) { toast.info('示例文献已在矩阵中'); return; }
    setPapers(list => [...list, ...fresh]);
    toast.success(`已加载 ${fresh.length} 篇示例文献（人工整理，仅作演示）`);
  }, []);

  const submitText = useCallback((mode: 'ai' | 'manual') => {
    const text = textDraft.trim();
    const id = crypto.randomUUID();
    const paper: Paper = {
      id, source: 'text', status: mode === 'ai' ? 'extracting' : 'manual',
      fileName: nameDraft.trim() || text.slice(0, 40) || '粘贴文本',
      requestId: mode === 'ai' ? crypto.randomUUID() : undefined,
      fields: emptyFields(), rawText: text.slice(0, MAX_TEXT), addedAt: Date.now(),
    };
    setPapers(list => [...list, paper]);
    setTextOpen(false); setTextDraft(''); setNameDraft('');
    if (mode === 'ai') {
      void runExtraction(paper);
    } else {
      setActiveId(id);
    }
  }, [textDraft, nameDraft, runExtraction]);

  const deletePaper = useCallback((id: string) => {
    controllers.current.get(id)?.abort();
    setPapers(list => list.filter(p => p.id !== id));
    toast.success('已删除');
  }, []);

  const saveFields = useCallback((id: string, fields: PaperFields) => {
    setPapers(list => list.map(p => p.id === id
      ? { ...p, fields: normalizeFields(fields), status: p.status === 'failed' ? 'manual' : p.status, error: p.status === 'failed' ? undefined : p.error }
      : p));
    toast.success('已保存');
  }, []);

  const retry = useCallback((id: string) => {
    const paper = papersRef.current.find(p => p.id === id);
    if (paper) void runExtraction(paper);
  }, [runExtraction]);

  const exportCsv = () => {
    downloadFile(`文献矩阵-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(papers), 'text/csv;charset=utf-8');
    toast.success('CSV 已导出，可用 Excel / WPS 打开');
  };
  const exportReview = () => {
    const freshInsight = insight?.status === 'done' && insight.key === insightKey(papers) ? insight.result ?? null : null;
    downloadFile(`文献综述初稿-${new Date().toISOString().slice(0, 10)}.md`, toReviewMarkdown(papers, freshInsight), 'text/markdown;charset=utf-8');
    toast.success('Markdown 综述初稿已导出');
  };

  const activePaper = papers.find(p => p.id === activeId) ?? null;
  const extractingCount = papers.filter(p => p.status === 'extracting').length;
  const currentInsightKey = insightKey(papers);
  const insightStale = !!insight && insight.key !== currentInsightKey;

  return (
    <div
      className="min-h-screen bg-background text-foreground"
      onDragEnter={e => { e.preventDefault(); dragDepth.current++; if (e.dataTransfer.types.includes('Files')) setDragging(true); }}
      onDragOver={e => e.preventDefault()}
      onDragLeave={e => { e.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
      onDrop={e => { e.preventDefault(); dragDepth.current = 0; setDragging(false); void addFiles(Array.from(e.dataTransfer.files)); }}
    >
      <input ref={fileInput} type="file" accept="application/pdf,.pdf" multiple className="hidden"
        onChange={e => { if (e.target.files?.length) void addFiles(Array.from(e.target.files)); e.target.value = ''; }} />

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-primary/10 backdrop-blur-sm">
          <div className="rounded-xl border-2 border-dashed border-primary bg-card px-10 py-8 text-center shadow-lg">
            <FileUp className="mx-auto size-8 text-primary" />
            <p className="mt-2 font-medium">松开即可上传 PDF（可多选）</p>
          </div>
        </div>
      )}

      <header className="border-b bg-card/60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BookOpenText className="size-7 text-primary" />
            <div>
              <h1 className="font-serif text-xl font-bold leading-tight">文献矩阵 <span className="text-muted-foreground font-normal text-base">LitMatrix</span></h1>
              <p className="text-xs text-muted-foreground">上传论文 → AI 结构化抽取 → 对比矩阵 → 综述初稿</p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" disabled={!papers.length}>
                  <Download />导出
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={exportCsv}>文献矩阵 CSV（Excel 可开）</DropdownMenuItem>
                <DropdownMenuItem onSelect={exportReview}>综述初稿 Markdown</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button><Plus />添加文献</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuItem onSelect={() => fileInput.current?.click()}>
                  <FileUp />上传 PDF（可多选 / 拖拽）
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTextOpen(true)}>
                  <ClipboardPaste />粘贴论文文本
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={loadSamples}>
                  <FlaskConical />加载示例文献（3 篇经典论文）
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">没有 PDF？下载虚构示例论文试试上传：</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <a href="/samples/sample-graph-retrieval.pdf" download><FileDown />示例：图增强检索（英文）</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href="/samples/sample-protein-contrastive.pdf" download><FileDown />示例：蛋白质功能预测（英文）</a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {papers.length === 0 ? (
          <Empty className="mt-10 border bg-card py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon"><BookOpenText /></EmptyMedia>
              <EmptyTitle className="font-serif text-xl">把要读的论文放进同一张矩阵</EmptyTitle>
              <EmptyDescription className="max-w-md">
                上传 PDF 后，AI 自动抽取研究问题、方法、数据集、结果与局限性等 11 个字段，
                生成可横向对比的文献矩阵，并一键导出综述初稿。所有数据仅保存在你的浏览器中。
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row flex-wrap justify-center gap-2">
              <Button onClick={() => fileInput.current?.click()}><FileUp />上传 PDF</Button>
              <Button variant="outline" onClick={loadSamples}><FlaskConical />先看示例文献</Button>
              <Button variant="ghost" onClick={() => setTextOpen(true)}><ClipboardPaste />粘贴文本</Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <Tabs value={tab} onValueChange={v => setTab(v as 'matrix' | 'review')}>
                <TabsList>
                  <TabsTrigger value="matrix">矩阵视图</TabsTrigger>
                  <TabsTrigger value="review">综述初稿</TabsTrigger>
                </TabsList>
              </Tabs>
              <Badge variant="secondary">{papers.length} 篇文献</Badge>
              {extractingCount > 0 && <Badge variant="outline" className="text-primary">AI 抽取中 {extractingCount} 篇…</Badge>}
              <p className="ml-auto hidden text-xs text-muted-foreground sm:block">点击任意单元格可编辑；拖动 PDF 到页面即可添加</p>
            </div>
            {tab === 'matrix'
              ? <MatrixView papers={papers} onOpen={setActiveId} onRetry={retry} />
              : <ReviewView papers={papers} insight={insight} insightStale={insightStale} onGenerate={() => void generateInsight()} />}
          </>
        )}
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-8 sm:px-6">
        <p className="border-t pt-4 text-xs leading-relaxed text-muted-foreground">
          数据保存在本设备浏览器（localStorage），不会上传原文；AI 字段抽取由 Qoder Cloud Agents 提供，仅发送论文文本。
          抽取结果为 AI 生成，引用前请核对原文。
          {import.meta.env.DEV && <> · <a className="underline" href="/__local/">本地调试面板</a></>}
        </p>
      </footer>

      <PaperSheet
        paper={activePaper}
        open={!!activePaper}
        onOpenChange={open => { if (!open) setActiveId(null); }}
        onSave={saveFields}
        onDelete={deletePaper}
        onRetry={retry}
      />

      <Dialog open={textOpen} onOpenChange={setTextOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>粘贴论文文本</DialogTitle>
            <DialogDescription>粘贴摘要 + 引言 + 方法 + 结论等部分即可（100–20000 字符）。文本越完整，抽取越准确。</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="paste-name">文献名称（可选）</Label>
              <Input id="paste-name" value={nameDraft} maxLength={200} onChange={e => setNameDraft(e.target.value)} placeholder="例如：Attention Is All You Need" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="paste-text">论文文本</Label>
              <Textarea id="paste-text" value={textDraft} rows={10} onChange={e => setTextDraft(e.target.value.slice(0, MAX_TEXT))} placeholder="在此粘贴论文内容…" />
              <p className="text-xs text-muted-foreground">{textDraft.trim().length} 字符{textDraft.trim().length > 0 && textDraft.trim().length < 100 ? '（不足 100，无法 AI 抽取，可手动填写）' : ''}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => submitText('manual')}>仅添加，手动填写</Button>
            <Button disabled={textDraft.trim().length < 100} onClick={() => submitText('ai')}>AI 抽取字段</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Toaster position="bottom-center" richColors />
    </div>
  );
}