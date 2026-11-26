// 生成两篇虚构英文示例论文的 PDF（纯 PDF 语法 + Helvetica 基础字体），供上传演示。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'samples');
mkdirSync(outDir, { recursive: true });

function esc(s) { return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }

function wrap(text, width = 92) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > width) { lines.push(line.trim()); line = w; }
    else line += ' ' + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

// blocks: [{text, size, bold, gap}]
function buildPdf(blocks) {
  const pageLines = [];
  let current = [];
  let y = 760;
  for (const block of blocks) {
    const size = block.size ?? 11;
    const leading = size * 1.45;
    const width = Math.floor(560 / (size * 0.5));
    for (const line of wrap(block.text, width)) {
      if (y < 60) { pageLines.push(current); current = []; y = 760; }
      current.push({ line, size, bold: block.bold ?? false, y });
      y -= leading;
    }
    y -= block.gap ?? 8;
  }
  if (current.length) pageLines.push(current);

  const objects = [];
  const add = body => { objects.push(body); return objects.length; };

  const fontRegular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pagesId = objects.length + 1 + pageLines.length * 2; // pages object placed after page objs+contents
  const pageIds = [];
  for (const lines of pageLines) {
    const ops = lines.map(l =>
      `BT /${l.bold ? 'F2' : 'F1'} ${l.size} Tf 50 ${l.y} Td (${esc(l.line)}) Tj ET`
    ).join('\n');
    const contentId = add(`<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`);
    const pageId = add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  }
  const actualPagesId = add(`<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
  if (actualPagesId !== pagesId) throw new Error('pages id mismatch');
  const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

const paper1 = [
  { text: 'Graph-Augmented Retrieval for Scientific Question Answering', size: 17, bold: true, gap: 10 },
  { text: 'Elena Marsh, Tobias Reiner, and Priya Venkatesan (fictional authors)', size: 11, gap: 4 },
  { text: 'Proceedings of the Fictional Conference on Information Retrieval (FCIR 2023), pages 112-124.', size: 10, gap: 14 },
  { text: 'NOTE: This is a fictional sample paper generated solely for demonstrating the LitMatrix literature-matrix tool. All authors, venues, datasets and numbers below are invented and must not be cited.', size: 9, gap: 14 },
  { text: 'Abstract', size: 13, bold: true, gap: 6 },
  { text: 'Scientific question answering requires evidence that spans multiple papers, yet dense retrievers rank passages independently and often miss connective evidence. We propose GraphRAG-S, a retrieval framework that builds a citation-aware concept graph over a corpus of 48,000 open-access papers and expands the initial dense-retrieval candidate set along graph edges. A lightweight reranker then scores passages jointly with their graph neighborhoods. On the invented SciQA-Bench benchmark, GraphRAG-S improves answer exact-match from 41.2 to 49.7 over a strong dense-retrieval baseline, with the largest gains on multi-hop questions (31.5 to 44.8). Ablations show that citation edges contribute more than co-mention edges, and that two expansion hops are sufficient. We release the benchmark construction pipeline and discuss failure cases where graph expansion introduces topically related but causally irrelevant evidence.', gap: 12 },
  { text: '1. Introduction', size: 13, bold: true, gap: 6 },
  { text: 'Researchers routinely ask questions whose answers are distributed across several publications: which methods were compared, on which datasets, and with what outcomes. Standard retrieval-augmented pipelines embed each passage in isolation, so a passage that only makes sense together with a cited companion passage is ranked low. Prior work on graph-based retrieval focused on entity graphs inside a single document. Our setting differs in two ways. First, the graph spans the whole corpus, with nodes for papers and extracted scientific concepts. Second, the question itself mentions concepts rather than entities, so we align question terms to concept nodes with a contrastive encoder before expansion.', gap: 12 },
  { text: '2. Method', size: 13, bold: true, gap: 6 },
  { text: 'GraphRAG-S has three stages. (1) Graph construction: we parse references and section headings, extract candidate concepts with a sequence tagger, and connect papers through citation edges and shared-concept edges. (2) Seeded expansion: the top 50 passages from a bi-encoder retriever seed the graph; we expand two hops with edge-type-specific decay factors of 0.6 for citation edges and 0.35 for co-mention edges. (3) Joint reranking: a cross-encoder scores each candidate together with up to three neighborhood passages, using a budget of 512 tokens per group. The reranker is trained with listwise supervision derived from answer-support annotations.', gap: 12 },
  { text: '3. Experimental Setup', size: 13, bold: true, gap: 6 },
  { text: 'We evaluate on SciQA-Bench, an invented benchmark of 3,200 questions written by graduate students over the fictional corpus, split into single-hop (60 percent) and multi-hop (40 percent) subsets. Metrics are answer exact-match (EM), supporting-passage recall at 10 (R@10), and mean latency per question. Baselines include BM25, a dense bi-encoder, and a hypothetical prior graph method, DocGraph. All systems retrieve from the same 2.1 million passage index. Each configuration is run three times; we report the mean.', gap: 12 },
  { text: '4. Results', size: 13, bold: true, gap: 6 },
  { text: 'GraphRAG-S reaches 49.7 EM overall versus 41.2 for the dense baseline and 44.1 for DocGraph. On multi-hop questions the improvement is larger: 44.8 versus 31.5. Supporting-passage recall rises from 58.3 to 71.9 R@10. Latency increases from 210 ms to 340 ms per question, dominated by joint reranking. Removing citation edges drops EM by 4.9 points, while removing co-mention edges costs 1.6 points, indicating that explicit citation structure carries most of the useful signal. A third expansion hop adds 0.2 EM but 120 ms latency, so we keep two hops.', gap: 12 },
  { text: '5. Limitations', size: 13, bold: true, gap: 6 },
  { text: 'Graph expansion can surface topically related but causally irrelevant evidence, which occasionally misleads the reader model; in our error analysis this accounts for 23 percent of remaining failures. The concept tagger was trained on computer-science abstracts and transfers unevenly to biomedicine. Finally, the benchmark answers were verified by only two annotators per question, and the reported numbers should be treated as illustrative because the entire study is fictional.', gap: 12 },
  { text: '6. Conclusion', size: 13, bold: true, gap: 6 },
  { text: 'Citation-aware graph expansion is a cheap and effective complement to dense retrieval for scientific question answering. Future work should learn edge decay factors per question type and integrate extraction of comparative claims, so that retrieval can target the exact axis of comparison a researcher asks about.', gap: 12 },
];

const paper2 = [
  { text: 'Contrastive Pretraining for Low-Resource Protein Function Prediction', size: 17, bold: true, gap: 10 },
  { text: 'Sofia Lindqvist, Daniel Okafor, and Mei-Ling Chen (fictional authors)', size: 11, gap: 4 },
  { text: 'Journal of Imaginary Computational Biology, 18(4), 2024, pages 233-251.', size: 10, gap: 14 },
  { text: 'NOTE: This is a fictional sample paper generated solely for demonstrating the LitMatrix literature-matrix tool. All authors, venues, datasets and numbers below are invented and must not be cited.', size: 9, gap: 14 },
  { text: 'Abstract', size: 13, bold: true, gap: 6 },
  { text: 'Predicting protein function for under-studied families is difficult because supervised models need many labeled homologs. We introduce ConFunc, a contrastive pretraining scheme that treats sequence neighborhoods from unlabeled metagenomic clusters as positive pairs and structurally dissimilar proteins as negatives. ConFunc pretrains a 150M-parameter encoder on 12 million unlabeled sequences, then fine-tunes with as few as 20 labeled examples per function. On the invented LowGO benchmark covering 214 rare Gene Ontology terms, ConFunc raises mean F1 from 0.38 to 0.52 over supervised-only training and outperforms a masked-language-model pretraining baseline by 0.06 F1. Gains concentrate on terms with fewer than 50 known annotations, suggesting that neighborhood contrast is an effective inductive bias when labels are scarce.', gap: 12 },
  { text: '1. Introduction', size: 13, bold: true, gap: 6 },
  { text: 'More than a third of sequenced protein families have no experimentally characterized member. Homology transfer fails when the nearest annotated relative shares less than 30 percent identity. Language-model pretraining captures general sequence statistics but is agnostic to the functional neighborhoods that matter for rare terms. We hypothesize that contrastive objectives built on cluster structure align the representation space with function more directly, because metagenomic clusters enrich for shared ecological and biochemical roles even without labels.', gap: 12 },
  { text: '2. Method', size: 13, bold: true, gap: 6 },
  { text: 'ConFunc samples anchor sequences from clustered metagenomic contigs. Positives are sequences within the same cluster at 50-90 percent identity; hard negatives come from different clusters matched on length and amino-acid composition. The encoder is a 12-layer transformer with rotary embeddings, trained with an InfoNCE loss at temperature 0.07 for 400k steps. For downstream prediction we attach one linear head per GO term and fine-tune with focal loss to handle extreme label imbalance. We compare against supervised-only training and against MLM pretraining on the same corpus and architecture.', gap: 12 },
  { text: '3. Experimental Setup', size: 13, bold: true, gap: 6 },
  { text: 'LowGO contains 214 rare GO terms with 20-200 annotations each, split by cluster to prevent leakage between train and test. We report macro F1 and per-term AUPRC, averaging over five splits. A calibration study varies the number of labeled examples per term from 5 to 200. All numbers in this paper are fictional and intended only as demonstration data.', gap: 12 },
  { text: '4. Results', size: 13, bold: true, gap: 6 },
  { text: 'With 20 labels per term, ConFunc achieves 0.52 macro F1 versus 0.38 supervised-only and 0.46 for MLM pretraining. With 200 labels the gap narrows to 0.61 versus 0.57, consistent with the hypothesis that contrastive structure matters most in the low-label regime. Per-term analysis shows the largest gains on catalytic-activity terms and the smallest on broad localization terms, where sequence signals are weak. Removing hard negatives reduces F1 by 0.04, and random instead of cluster-based positives reduces it by 0.07.', gap: 12 },
  { text: '5. Limitations', size: 13, bold: true, gap: 6 },
  { text: 'Cluster-based positives assume ecological co-occurrence implies functional similarity, which fails for moonlighting proteins. The encoder context is limited to 1024 residues, truncating long multi-domain proteins. Evaluation covers only molecular-function terms; biological-process prediction remains untested. Because the study is fictional, none of the reported measurements correspond to real experiments.', gap: 12 },
  { text: '6. Conclusion', size: 13, bold: true, gap: 6 },
  { text: 'Contrastive pretraining over unlabeled sequence neighborhoods is a practical route to function prediction for rare protein families. Combining neighborhood contrast with structure-aware negatives is a promising next step.', gap: 12 },
];

writeFileSync(join(outDir, 'sample-graph-retrieval.pdf'), buildPdf(paper1));
writeFileSync(join(outDir, 'sample-protein-contrastive.pdf'), buildPdf(paper2));
console.log('wrote public/samples/sample-graph-retrieval.pdf and sample-protein-contrastive.pdf');