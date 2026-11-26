import type { Paper } from './types';

// 示例条目：三篇公开论文的结构化摘要由人工整理，仅用于演示矩阵效果。
export const SAMPLE_PAPERS: Paper[] = [
  {
    id: 'sample-attention', source: 'sample', status: 'ready', addedAt: 0,
    fields: {
      title: 'Attention Is All You Need',
      authors: 'Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, Illia Polosukhin',
      year: '2017', venue: 'NeurIPS 2017',
      problem: '主流序列转导模型依赖 RNN/CNN，难以并行训练，长距离依赖建模成本高。',
      method: '提出 Transformer：完全基于多头自注意力与前馈网络的编码器-解码器架构，用位置编码注入序列顺序，摒弃循环与卷积。',
      dataset: 'WMT 2014 英德翻译, WMT 2014 英法翻译',
      metrics: 'BLEU',
      results: '英德 28.4 BLEU、英法 41.8 BLEU，均超过当时最优结果，且训练成本显著更低。',
      limitations: '自注意力计算量随序列长度平方增长；生成阶段仍为自回归串行解码。',
      keywords: 'Transformer, 自注意力, 机器翻译, 并行训练',
    },
  },
  {
    id: 'sample-bert', source: 'sample', status: 'ready', addedAt: 0,
    fields: {
      title: 'BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding',
      authors: 'Jacob Devlin, Ming-Wei Chang, Kenton Lee, Kristina Toutanova',
      year: '2019', venue: 'NAACL 2019',
      problem: '单向语言模型无法同时利用左右上下文，限制了句子级与词级理解任务的表现。',
      method: '基于 Transformer 编码器的双向预训练：掩码语言模型（MLM）+ 下一句预测（NSP），下游任务仅需轻量微调。',
      dataset: 'GLUE, SQuAD v1.1, SQuAD v2.0, SWAG（预训练语料：BooksCorpus + 英文维基百科）',
      metrics: 'GLUE 得分, F1, 准确率',
      results: 'GLUE 80.5%（绝对提升 7.7 个点），SQuAD v1.1 F1 93.2，11 项 NLP 任务刷新纪录。',
      limitations: 'MLM 的 [MASK] 标记造成预训练-微调不一致；输入长度受限 512 token；NSP 任务收益后续受到质疑。',
      keywords: '预训练, 双向编码, 掩码语言模型, 微调',
    },
  },
  {
    id: 'sample-gpt3', source: 'sample', status: 'ready', addedAt: 0,
    fields: {
      title: 'Language Models are Few-Shot Learners',
      authors: 'Tom B. Brown, Benjamin Mann, Nick Ryder, Melanie Subbiah 等（OpenAI）',
      year: '2020', venue: 'NeurIPS 2020',
      problem: '预训练+微调范式每个新任务都需要大量标注样本，限制了语言模型的通用性。',
      method: '训练 1750 亿参数的自回归语言模型 GPT-3，通过上下文学习（in-context learning）在提示中给少量示例即可完成任务，不更新梯度。',
      dataset: 'LAMBADA, TriviaQA, SuperGLUE 等 45 个评测基准',
      metrics: '准确率, F1, 困惑度',
      results: 'LAMBADA few-shot 准确率 86.4%；TriviaQA 71.2%，超过当时微调最优模型。',
      limitations: '生成文本存在重复与自相矛盾；few-shot 表现对示例选择敏感；训练算力与能耗成本极高。',
      keywords: '少样本学习, 上下文学习, 大语言模型, GPT-3',
    },
  },
];