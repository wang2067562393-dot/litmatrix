// Server-only trusted configuration. Values come from sites.get_context at development time.
export const CLOUD_API_ORIGIN = 'https://api.qoder.com.cn';
export const APP_SCOPE = 'litmatrix-cn-prod-v1';
export const MAX_TEXT_CHARS = 60000;
export const MIN_TEXT_CHARS = 100;
export const DAILY_JOB_LIMIT = 200;
export const SESSION_CREDIT_BUDGET = '2.00';
export const POLL_BUDGET_MS = 70000;
export const POLL_INTERVAL_MS = 3000;

export const EXTRACT_SYSTEM = `你是文献结构化抽取助手。用户给出一篇学术论文的正文文本（可能含排版噪声）。你只输出一个 JSON 对象，不输出任何其他文字、解释或 Markdown 代码块标记。
JSON 字段（全部为字符串，缺失时填空字符串 ""）：
- title: 论文标题（原文语言）
- authors: 作者列表，逗号分隔
- year: 发表年份（4 位数字）
- venue: 期刊/会议名称
- problem: 研究问题，1-2 句中文概括
- method: 核心方法，2-3 句中文概括
- dataset: 使用的数据集/实验对象，逗号分隔
- metrics: 评价指标，逗号分隔
- results: 关键结果（含具体数值），2-3 句中文概括
- limitations: 局限性，1-2 句中文概括；原文未提及则根据方法推断并标注"（推断）"
- keywords: 3-5 个关键词，逗号分隔
要求：忠于原文，不编造数值；概括用中文（title/authors/venue/dataset/metrics 保留原文）；每个字段不超过 200 字。`;

export function extractPrompt(text, fileName) {
  const head = fileName ? `文件名：${fileName}\n\n` : '';
  return `${head}请从以下论文文本中抽取结构化信息，只输出 JSON：\n\n${text}`;
}

export const INSIGHT_SYSTEM = `你是文献综述分析助手。用户给出多篇论文的结构化字段（标题/作者/年份/研究问题/方法/数据集/指标/结果/局限性）。你只输出一个 JSON 对象，不输出任何其他文字、解释或 Markdown 代码块标记。
JSON 字段（全部为字符串）：
- overview: 这批文献共同关注的研究主题概述，2-3 句
- similarities: 研究范式、方法或结论上的共性，2-4 句
- differences: 各方法之间的关键差异与权衡，逐条比较具体机制与适用场景，3-5 句
- evolution: 按年份梳理方法演进脉络与驱动逻辑，2-4 句
- gaps: 研究空白与未来方向，3-5 条，每条以"- "开头单独一行，必须基于给定字段的局限性与差异推导
要求：只基于给定字段分析，不编造数值、不引入未给出的论文；中文输出（论文标题保留原文语言）；每个字段不超过 400 字。`;

export function insightPrompt(text) {
  return `请对以下文献矩阵做横向综合分析，只输出 JSON：\n\n${text}`;
}