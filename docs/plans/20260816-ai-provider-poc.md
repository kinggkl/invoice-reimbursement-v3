# 发票报销 v3 — ai-provider 第三方模型接入 POC 计划

- 日期：2026-08-16
- 分支：`poc/ai-provider`（从 `sprint/default` 切出）
- 文档落点：`source/docs/plans/20260816-ai-provider-poc.md`（随分支入库）
- 状态：待用户批准

---

## 1. 背景与目标

现状（实测，代码基线 1f106c8）：

- 全部 AI 能力走妙搭平台插件（CapabilityService，5 个插件实例），消耗企业 AI 额度（约 20/应用/天，既往会话结论，需以平台现状复核），且平台 AI 接口有每日调用限制。
- 插件机制无第三方模型入口（17 个官方插件全部为 @official-plugins，modelID 由平台下发）。
- 平台模板本身支持后端三方集成：coding-guide 明文规定"调用第三方 API 需在后端实现，使用 @nestjs/axios"；notifications.service.ts 已有 HttpModule 出站先例。

目标：新增 `ai-provider` 服务模块，使发票识别/政策问答/合规预审可选走第三方 LLM API（多平台兼容），与现有平台插件链路并存、可切换、可降级。POC 阶段以最小验证面证明链路可行。

## 2. 设计蓝本：pi.dev 对接设计（提炼）

参考 Pi Coding Agent（pi.dev / earendil-works/pi）的 provider 设计，取其适用部分：

1. **声明式配置**：providers 字典 → 每个 provider 含 `baseUrl`、`api`（协议类型）、`apiKey`、`models[]`。模型单独声明能力。
2. **协议归一**：四种 API 类型适配（openai-completions / openai-responses / anthropic-messages / google-generative-ai），其中 openai-completions 兼容面最广（DeepSeek、通义、智谱、Moonshot、OpenRouter、Ollama 等）。
3. **模型能力声明**：`id`、`input`（text / image）、`contextWindow`、`maxTokens`、`compat`（协议差异开关，如 supportsDeveloperRole / maxTokensField）。
4. **凭据值解析**：apiKey 支持 `$ENV_VAR` 环境变量插值，与代码分离。
5. **覆盖与扩展**：同 provider 可被 baseUrl 覆盖（代理场景）；新增平台只需加一段配置，无需改代码。

v3 采纳：配置模型 + 协议适配器分层 + OpenAI 兼容为主协议 + $ENV 凭据插值。**不引入** pi 的 OAuth/流式/成本核算（YAGNI，POC 不需要）。

## 3. 架构设计

### 3.1 模块结构（MVCS，符合 coding-guide 约束）

```
server/modules/ai-provider/
├── ai-provider.module.ts          # HttpModule + service 注册
├── ai-provider.config.ts          # ProviderConfig / ModelConfig 接口 + 默认配置常量
├── ai-provider.loader.ts          # 配置加载与 $ENV 插值解析
├── openai-chat-completions.adapter.ts  # OpenAI 兼容协议适配器（唯一 POC 协议）
└── ai-provider.service.ts         # 统一入口：completeText / extractJson / extractImageJson
```

注册位置：`server/app.module.ts`（聚合文件，由主 agent 串行编辑，业务任务不碰）。

### 3.2 配置模型（TS 接口，精简自 pi）

```typescript
interface ProviderConfig {
  id: string;            // 如 'deepseek' | 'qwen'
  baseUrl: string;       // 如 'https://api.deepseek.com/v1'
  api: 'openai-completions';  // POC 仅此一种，字段保留以便扩展
  apiKey: string;        // 支持 $ENV_VAR 引用，如 '$AI_PROVIDER_DEEPSEEK_API_KEY'
  models: ModelConfig[];
}
interface ModelConfig {
  id: string;            // 如 'deepseek-chat' | 'qwen-vl-plus'
  input: Array<'text' | 'image'>;
  maxTokens: number;
  temperature?: number;
  jsonMode: boolean;     // 是否支持 response_format json_object（结构化场景）
}
```

配置来源：环境变量 `AI_PROVIDERS_CONFIG`（JSON 字符串，经平台 +env-set 或 .env.local 注入）。API Key 只存在于环境变量，ProviderConfig.apiKey 里只写 `$VAR` 引用，代码与配置文件中永不出现明文密钥。

### 3.3 统一能力接口（对应现有 3 个调用点）

| 接口 | 用途 | 对应现有插件调用点 |
|---|---|---|
| `completeText(model, messages)` | 文本生成/问答 | policy.service.ts（policy-qa） |
| `extractJson(model, prompt, jsonStructure)` | 文本→结构化 JSON | compliance-judge、invoice-text-to-json |
| `extractImageJson(model, imageUrl, prompt, jsonStructure)` | 图片→结构化 JSON（多模态 messages，image_url 传平台文件 URL） | invoice-ocr（imageToJson） |

响应经 normalizer 严格归一（枚举校验、字段提取），产出结构必须与现有 normalizeOcrResult / normalizePrecheckResult 契约一致——接口层与前端零感知，shared/api.interface.ts 不动。

### 3.4 路由与降级

- 场景开关（环境变量，默认 `platform` 不改现状）：
  - `AI_ROUTING_POLICY`（policy-qa）
  - `AI_ROUTING_OCR`（发票识别）
  - `AI_ROUTING_COMPLIANCE`（合规预审，阶段 3 才接）
- 取值：`platform`（现有插件）| `third_party`（ai-provider）
- 降级链（third_party 时）：第三方调用失败（网络/超时/限流/解析失败）→ Logger 记录 → 自动回退平台插件 → 插件也失败走现有业务降级（人工填写 / need_human_review / 友好文案）。与 AGENTS.md 平台铁律第 9 条一致。

### 3.5 适配器行为

- @nestjs/axios（HttpModule），非流式（平台不支持 SSE，与插件一致）。
- 超时：连接 10s / 读取 120s（LLM 长响应，上限待线上实测校准）。
- 重试：限流/5xx 指数退避 3 次（1s/2s/4s），4xx 不重试。
- 结构化：优先 `response_format: json_object`（模型 jsonMode=true），模型不支持时 prompt 约束 + normalizer 兜底解析。
- 日志：全程 Logger（禁 console），仅记录模型/耗时/错误类别，不回显 prompt 中的发票敏感字段。

## 4. 范围

POC 内：
- ai-provider 模块 + OpenAI 兼容适配器（单一协议）
- 两个代表场景接入：政策问答（文本）、发票图片 OCR（多模态）
- 本地 dev 实测 + 线上 release 实测
- 降级链路验证

POC 外（明确不做）：
- Anthropic Messages / Gemini 等第二协议适配器（有需求时按配置模型扩展）
- compliance-judge 接入（阶段 3 决策后再做）
- 前端任何改动、接口契约改动
- 流式输出、成本核算、OAuth

## 5. 任务分解

### 阶段 0：分支与基线（主 agent）

- T0.1 `git checkout -b poc/ai-provider`（自 sprint/default）
- T0.2 基线记录：5 插件实例、3 调用点、现有降级路径清单写入 docs/plans/（本文档附录 A，执行时补齐）

### 阶段 1：ai-provider 模块骨架（本地）

- T1.1 `ai-provider.config.ts`：接口 + 常量（默认 maxTokens/temperature/超时/重试）
- T1.2 `ai-provider.loader.ts`：读 process.env.AI_PROVIDERS_CONFIG → JSON.parse → $ENV 插值 → 校验（缺 baseUrl/apiKey/models 报错并指明 provider）
- T1.3 `openai-chat-completions.adapter.ts`：POST {baseUrl}/chat/completions；messages 透传；text/image 输入支持；json_object 处理；错误分类（4xx/5xx/超时）
- T1.4 `ai-provider.service.ts`：三接口实现 + normalizer + 重试 + Logger
- T1.5 `ai-provider.module.ts` + app.module.ts 注册（聚合文件，主 agent 串行）
- 验证：`npm run type:check` + `npx eslint server/modules/ai-provider --quiet` 全绿

### 阶段 2：场景接入 + 本地实测

- T2.1 policy.service.ts：AI_ROUTING_POLICY=third_party 分支走 completeText，默认分支不变
- T2.2 invoices.service.ts recognize()：AI_ROUTING_OCR=third_party 时图片走 extractImageJson（PDF 两步链本阶段不动，仍走插件）
- T2.3 降级：两处 third_party 失败自动回退插件调用（封装 try/catch + 回退标记日志）
- T2.4 本地实测（真实 API，非 mock）：
  - .env.local 注入 AI_PROVIDERS_CONFIG + API Key（凭据只进 .env.local，不提交）
  - dev 服务实测政策问答 + 发票图片识别（需要 1 张真实发票样本图片）
  - 同一样本质量对比：第三方 vs 插件输出字段一致性
  - 断 key 模拟降级回退验证
- 验证：type:check + eslint + `python3 scripts/e2e_flow_test.py` 业务闭环不回归

### 阶段 3：部署与线上验证

- T3.1 平台环境变量：+env-set online（AI_PROVIDERS_CONFIG、AI_PROVIDER_*_API_KEY）
- T3.2 合并回 sprint/default → release-create → release-get 轮询 finished
- T3.3 线上实测：政策问答/OCR 走 third_party 的真实业务验证；出口 IP 观测（echo 服务回读）；超时边界；确认平台 AI 额度不再被消耗
- T3.4 出 POC 结论报告（context/）：证据、成本对比、是否推广到 compliance-judge 与 PDF 链路的建议

## 6. 验收标准（全部满足才叫 POC 通过）

1. 第三方 API 真实响应驱动业务（字段回填/回答展示），实测证据（请求-响应记录，脱敏）
2. 降级可用：断 key/超时场景自动回退插件或人工路径，日志可追溯
3. type:check + eslint + build 全绿；e2e 业务闭环不回归
4. 线上 release 后连通性实测通过（连通性、时延、超时边界三项记录）
5. 代码/配置/文档无明文密钥；发票敏感字段不出现在日志
6. 平台企业 AI 额度消耗归零（同场景对比记录）

## 7. 风险与待实测项

| 风险 | 等级 | 说明 | 对策 |
|---|---|---|---|
| 线上出站连通性 | 高 | dev 通 ≠ 线上通，未见平台文档明文保证 | 阶段 3 首个实测项，失败则 POC 终止并如实上报 |
| 平台网关超时限制 | 中 | LLM 长响应可能撞平台 HTTP 超时上限 | 实测边界；必要时模型层限 maxTokens 压缩响应时长 |
| 出口 IP 不固定 | 中 | 第三方 API 若配 IP 白名单将不可用 | 只用 API Key 鉴权，不用 IP 白名单 |
| 发票数据出境合规 | 决策项 | 发票抬头/税号/金额发往第三方供应商 | 需用户按企业口径评估；首选国内合规供应商 |
| 视觉模型选型 | 中 | DeepSeek 官方 API 无视觉模型 | 视觉场景选通义 qwen-vl 或智谱 glm-4v（均为 OpenAI 兼容） |
| 识别质量差异 | 中 | 第三方视觉模型对发票的识别准确率未验证 | POC 同一样本质量对比，量化后决策 |

## 8. 决策点（批准本计划时请一并确认）

- D1 目标平台：默认 **DeepSeek（deepseek-chat，文本场景）+ 通义千问（qwen-vl-plus，视觉场景）**；备选：智谱 GLM 单平台覆盖两类场景
- D2 API Key：由用户提供（DeepSeek + 通义各一把），只存平台环境变量 / .env.local
- D3 分支与合并：`poc/ai-provider` 开发，验收通过后合并回 `sprint/default` 再 release（妙搭发布分支为 sprint/default）
- D4 测试样本：需要 1 张真实发票图片（图片场景实测必须真票据，无样本则该场景本地验证受限，只能线上用真实业务验证）

## 9. 时间线

- 阶段 0+1：半天（骨架 + 注册）
- 阶段 2：半天~1 天（含真样本实测；样本缺失则图片场景顺延）
- 阶段 3：半天（release + 线上实测，依赖平台发布节奏）

## 附录 A：基线（执行 T0.2 时填写）

- 插件实例：compliance-judge / invoice-doc-parser / invoice-ocr / invoice-text-to-json / policy-qa
- 调用点：invoices.service.ts:371 recognize()（imageToJson / parseDocToMarkdown / textToJson）、compliance-judge.client.ts:162（textToJson）、policy.service.ts:105（policy-qa）
- 待补：各调用点现有降级路径逐条核对记录
