# AI Provider POC 代码审查规则（中文版）

本文件是 POC 代码的审查靶子（review rules）。英文版 AI_PROVIDER_POC_REVIEW_RULES.en.md 供 Codex/OMX 审查使用，两者内容一致。

## R1 模块边界
- ai-provider 代码仅存在于 `server/modules/ai-provider/`，不得新建一级目录。
- `server/app.module.ts` 中 AiProviderModule 必须注册在 business-modules 区段、ViewModule 之前。

## R2 聚合文件
- `server/app.module.ts`、`client/src/app.tsx`、`client/src/api/index.ts` 三个聚合文件本次仅允许 app.module.ts 出现一行 import + 一行注册（主 agent 已执行），其余两个文件不得有任何改动。

## R3 接口契约
- `shared/api.interface.ts` 不得改动；`PolicyAskResponse`、`InvoiceOcrResult` 契约不变；前端代码零改动。

## R4 默认行为不变
- `AI_ROUTING_POLICY` / `AI_ROUTING_OCR` 未设置（或非 third_party）时，行为必须与改造前完全一致：政策问答走插件 policy-qa，发票识别走插件链。

## R5 降级链
- third_party 分支失败必须 catch，logger.warn 只记录 modelRef、route、errorCategory（不回显用户问题全文、发票内容与密钥），然后回退到既有插件路径；插件路径保留原有异常处理与业务降级（人工填写 / 默认文案）。

## R6 错误分类与重试
- HTTP 429 / 5xx / 网络错误 / 超时 → RetryableError，最多重试 3 次，退避 1000/2000/4000ms。
- HTTP 4xx → NonRetryableError，不得重试。
- 最终失败抛出的 Error 信息必须带类别前缀（[retryable] / [non_retryable]）。

## R7 结构化输出
- extractJson / extractImageJson 必须返回 Record<string, unknown>；JSON 解析失败（含兜底提取失败）抛错，不得返回非对象。
- 图片场景 user message content 为 [text, image_url] 数组；文本场景为字符串。

## R8 凭据安全
- 任何代码、配置提交、日志中禁止出现明文 API Key。
- ProviderConfig.apiKey 只允许 `$ENV_VAR` 引用；AI_PROVIDERS_CONFIG 只能从 process.env 读取。
- .env.local 已被 gitignore；仓库内不得出现 .env.local 或备份文件。

## R9 编码风格
- 禁止 any；变量与函数参数显式类型。
- 后端日志必须用 @nestjs/common Logger，禁止 console。
- 导入路径：模块内相对导入（./xxx）为项目既有风格；跨模块导入使用 @server / @shared 别名。
- 模板字符串/正则等遵循项目 ESLint（@eslint/js + typescript-eslint）。

## R10 提取器保守原则（invoice-field-extractor.ts）
- 任何字段不确定时必须返回 null，严禁猜测值。
- 金额（amount）语义为价税合计；税额（taxAmount）为恒等式加数中的较小者；加数超过 2 个时税额必须返回 null。
- 金额必须满足会计恒等式（价税合计 = 各加数之和，0.01 容差）才可返回；仅 2 个货币值时的两值求和模式为有意支持（滴滴发票）。
- 货币值正则必须覆盖 ¥、￥、CNY、RMB 四种前缀。
- 名称提取：出现竖排交叉版式（名称标签前窗口含 ≥2 个不同买卖标记字）时，买卖双方名称必须整体返回 null。
- category 仅在关键词规则命中时返回非 null（accommodation/meal/transport/office），否则 null。
- missingFieldNames 不得把 invoiceCode 缺失计入缺口。

## R11 PDF 第三方路由（invoices.service.ts recognize）
- 仅 `fileType` 非 image（PDF 分支）时走：下载文件（30s 超时）→ toMarkdownBytes → 提取器。
- anydoc 转换异常或结果为空 → 回退平台插件路径，不得直接抛 500。
- 程序字段完整且关键词归类命中 → 直接 normalizeOcrResult（零 AI 路径）。
- 有缺口或归类未命中 → extractJson（AI 复核），prompt 必须包含程序已提取字段与 Markdown 原文（6000 字符截断）。
- 图片分支仍走 extractImageJson 视觉模型，不得被 PDF 逻辑影响。

## R12 平台限制
- 平台不支持 SSE/WebSocket，所有调用一次性返回。
- 禁止 db.transaction。
- PDF 文本提取为空 → BadRequestException（人工填写提示），与原有行为一致。

## R13 测试资产
- POC spec 从 .env.local 读取凭据，不得硬编码密钥；spec 断言基于真实样本基准值。
- 临时批量分析脚本不得提交入库。

## 审查范围文件
- server/modules/ai-provider/（全部文件，含 2 个 poc spec）
- server/modules/invoices/invoice-field-extractor.ts、invoices.service.ts、invoices.module.ts、invoice-pdf-route.poc.spec.ts
- server/modules/policy/policy.service.ts、policy.module.ts
- server/app.module.ts

## 分级
- P0：必然 500/崩溃/凭据泄露/买卖方归错方向
- P1：错误配置生成、错误字段值、降级链断裂
- P2：测试缺口、风格违规
