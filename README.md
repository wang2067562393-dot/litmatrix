# 文献矩阵 LitMatrix

> 上传论文 PDF → AI 抽取 11 个结构化字段 → 一张矩阵横向对比 → AI 横向洞察 → 一键导出综述初稿。

**在线体验（公开访问，无需注册登录）：<https://litmatrix-rpwwj5zjr6w.qoder.zone>**

2026 Qoder 高校创造力大赛 · **StudyHack 学习科研赛道** 参赛作品。从想法到上线全程在 Qoder Desktop 中完成。

---

## 解决什么问题

读 10 篇论文容易，回答"这 10 篇的方法 / 数据 / 结论有什么异同"很难——信息散在几十个 PDF 里。现有文献管理工具管"引用"，不管"内容对比"；通用 AI 聊天工具每次都要重新粘贴、重新提问，结果不沉淀。

LitMatrix 的闭环：**论文丢进去 → 结构化字段出来 → 一张矩阵横向看 → AI 找出共性与研究空白 → 综述初稿直接改。**

## 功能特性

| 功能 | 说明 |
| --- | --- |
| 📄 PDF 上传 | 多选 / 拖拽上传，浏览器内解析文本（pdf.js），也支持直接粘贴论文文本 |
| 🤖 AI 结构化抽取 | 每篇自动抽取标题、作者、年份、出处、研究问题、方法、数据集、指标、关键结果、局限性、关键词共 11 个字段 |
| 📊 文献矩阵 | 首列冻结的横向对比表，任意单元格可人工核对、编辑 |
| ✨ AI 横向洞察 | 把整张矩阵交给第二个 AI 角色，生成主题概述、共性、差异与权衡、按年份的演进脉络、研究空白与展望；矩阵变化后自动提示过期 |
| 📤 一键导出 | CSV 对比表（Excel / WPS 可开）与 Markdown 综述初稿（含 AI 洞察章节） |
| 🔒 隐私优先 | 论文原文与矩阵数据只存在你自己的浏览器（localStorage）；服务端无状态，不保存文献库 |
| ♻️ 可靠任务 | 幂等请求 ID、超时 / 失败断点恢复（重试不重复计费）、每日额度保护、每会话积分预算 |

## 使用方法（5 步）

1. 打开[在线站点](https://litmatrix-rpwwj5zjr6w.qoder.zone)，点「添加文献 → 上传 PDF」（没有 PDF 可先「加载示例文献」或下载站内示例论文）。
2. 等待 AI 抽取完成（每篇约 30–90 秒），矩阵自动填入 11 个字段；点击单元格可人工核对修改。
3. 在「矩阵视图」横向对比各篇的研究问题、核心方法、数据集、评价指标、关键结果、局限性。
4. 切到「综述初稿」，点「生成 AI 横向洞察」，得到共性 / 差异 / 演进脉络 / 研究空白的初稿。
5. 点「导出」下载 CSV 或 Markdown 综述初稿，人工润色后使用。

> AI 生成内容（抽取字段与洞察）均需人工核对后再引用。

## 真实论文实测

用 5 篇深度学习经典论文的 arXiv 原文 PDF 在线上实测，11 个字段全部准确抽取，关键数值与原文一致：

| 论文 | 年份 | 抽取到的关键结果（与原文核对一致） |
| --- | --- | --- |
| Attention Is All You Need（Transformer） | 2017 | WMT14 英德 28.4 BLEU、英法 41.8 BLEU |
| Deep Residual Learning（ResNet） | 2015 | 152 层，ImageNet 集成 3.57% top-5 错误率 |
| BERT | 2019 | GLUE 80.5（+7.7），SQuAD v1.1 F1 93.2 |
| An Image is Worth 16x16 Words（ViT） | 2021 | ImageNet 88.55%（ViT-H/14） |
| Adam | 2015 | O(√T) 遗憾界、偏差修正机制 |

AI 横向洞察正确梳理出 2015 → 2021 的方法演进脉络（优化器 / 残差连接 → 纯注意力架构 → 预训练-微调范式 → 视觉 Transformer），并从各篇局限性推导出 5 条研究空白。

## 技术架构

```
浏览器（React SPA，数据仅存 localStorage）
   │  同源 /functions/v1/app/api/*
   ▼
Qoder Sites Edge Function（Deno，服务端持有平台配置的 QODER_PAT）
   │  幂等任务表 + 乐观锁协调器 + 每日额度
   ▼
Qoder Cloud Agents（两个 AI 角色，复用同一套任务基础设施）
   ├─ 文献结构化抽取器（paper-extraction）
   └─ 矩阵综合分析器（matrix-insight）
```

- **前端**：React 19 + Vite + Tailwind CSS 4 + shadcn/ui，pdf.js 浏览器内解析 PDF
- **后端**：Qoder Sites Function（`functions/`），平台注入数据库与身份 SDK；PAT 仅存在于服务端环境变量
- **数据库**：3 张表 —— `extract_jobs`（幂等任务）、`qca_locks`（资源初始化协调）、`usage_days`（每日额度）
- **可靠性**：请求指纹幂等、版本围栏条件更新、未知结果保持可恢复、明确失败才换新请求 ID

## 目录结构

```
├── src/                  # React 前端（矩阵 / 综述 / 抽取状态机 / 导出）
│   └── lib/              # 类型、本地存储、洞察状态、PDF 解析、导出
├── functions/            # Sites Edge Function（路由 / 抽取服务 / QCA 客户端 / 协调器）
├── components/ui/        # shadcn/ui 组件目录
├── dev/                  # 本地内存夹具（不随站点上传）
├── scripts/              # 构建检查、示例 PDF 生成
├── public/samples/       # 站内示例论文（虚构，带声明）
├── schema.sql            # 数据库迁移
└── 作品帖.md             # 比赛论坛作品帖草稿
```

## 本地开发

需要 Node.js 22+。

```sh
npm ci
npm run dev        # Vite 前端 + 内存夹具后端（AI 为本地模拟响应，不连接云端）
```

打开 Vite 输出的 loopback URL；访问 `/__local/` 测试控制台可重置数据、模拟下一次 AI 抽取失败。

```sh
npm run build      # 生产构建，输出 dist/
```

本地夹具只替换数据库与 QCA 依赖，业务路由与真实部署完全一致。

## 部署（Qoder Sites）

1. 在已授权的 Project / Site 中启用 `qoder` + `database` 能力（function_backend），应用 `schema.sql` 迁移。
2. 以 `webDirectory: dist`、`functionDirectory: functions`、`databaseAccess: read_write` 准备完整草稿并发布。
3. 站点访问策略设为 public；`QODER_PAT` 由平台自动创建并注入服务端，无需手动配置任何密钥。

## 致谢

- UI 组件与主题基于 Qoder Sites React 模板（来源见 [PROVENANCE.md](PROVENANCE.md)）。
- AI 能力由 [Qoder Cloud Agents](https://qoder.cn/) 提供；建站、后端、数据库与发布由 Qoder Sites 托管。