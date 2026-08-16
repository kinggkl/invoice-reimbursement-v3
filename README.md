# 发票报销系统 v3 — ai-provider 第三方模型接入 POC

> 本仓库 `poc/ai-provider` 分支是「发票报销系统 v3」的第三方大模型接入验证分支（脱敏公开版）。
> 主线应用介绍见仓库 main 分支。本 README 只介绍这个分支的内容。

## 分支定位

妙搭（Miaoda）full_stack 应用的 AI 能力默认走飞书平台插件，受企业 AI 额度（约 20 次/应用/天）与每日调用次数限制。本 POC 验证：**应用后端直连第三方大模型 API 作为平级替代路径**，与平台插件并存、可按场景路由、失败自动降级回插件。

状态：POC 已完成本地全链路验证；平台侧运行时验证进行中。

## 架构

```
前端（零改动）
  └─ POST /api/invoices/ocr / /api/policy/ask（接口契约不变）
      └─ server/modules/ai-provider/          ← 新增模块
          ├─ 配置驱动：AI_PROVIDERS_CONFIG（providers + models 声明式注册）
          ├─ 协议归一：OpenAI Chat Completions 兼容（覆盖 DeepSeek/豆包/通义/智谱等）
          ├─ 统一入口：completeText / extractJson / extractImageJson
          └─ 路由与降级：环境变量场景开关，third_party 失败自动回退平台插件
```

发票识别分层（按输入形态）：

| 输入 | 路径 | AI 消耗 |
|---|---|---|
| 图片（拍照/截图） | 视觉模型识图（多模态） | 1 次调用 |
| PDF 带文本层（多数数电票） | anydoc 转 Markdown → 程序字段提取（零 AI）→ 缺口交文本模型复核 | 0~1 次调用 |
| PDF 纯扫描件 | 平台插件/人工填写兜底 | 按平台 |

## 关键结论（123 份真实发票样本实测）

- 程序提取器可零 AI 直出约 20% 样本（标准数电票版式），8 字段全对
- 其余样本多为 1-2 个字段缺口（竖排交叉版式名称、机票税额等），一次轻量文本模型调用补全
- 实测模型选型（火山方舟 coding 接入点）：`doubao-embedding-vision` 是向量化模型**不能**识图；识图用 `doubao-seed-2.0-lite`（8 字段实测全对）；文本用 `deepseek-v4-flash`（成本约为视觉路线 1/3）
- 程序提取器坚持「宁缺勿错」：金额须满足会计恒等式、名称歧义版式整篇置 null 交 AI——杜绝错误回填

## 目录

```
server/modules/ai-provider/   ai-provider 模块（配置/加载/适配器/服务）
server/modules/invoices/invoice-field-extractor.ts   发票字段程序提取器（零 AI）
server/modules/invoices/invoice-pdf-route.poc.spec.ts PDF 链路验证 spec
server/modules/ai-provider/ai-provider.poc.spec.ts   AI 链路验证 spec
docs/ai-provider-poc-review-rules.md                 代码审查规则（中文）
docs/ai-provider-poc-review-rules.en.md              代码审查规则（英文，供 Codex/OMX）
docs/plans/20260816-ai-provider-poc.md               POC 实施计划
```

## 如何验证

前置：`.env.local` 配置（本仓库不含任何密钥；键名如下）：

```
AI_PROVIDERS_CONFIG          # providers/models JSON（apiKey 字段写 $VAR 引用）
AI_PROVIDER_ARK_API_KEY      # 第三方 API Key（值仅存本地环境）
AI_ROUTING_POLICY / AI_ROUTING_OCR   # third_party | platform（默认 platform 走插件）
AI_PROVIDER_MODEL_POLICY / _OCR / _PDF   # 场景模型引用（providerId/modelId）
```

运行验证：

```bash
npm install
npm run type:check
npx jest --config jest.poc.config.js server/modules/ai-provider/ai-provider.poc.spec.ts --testTimeout=130000
npx jest --config jest.poc.config.js server/modules/invoices/invoice-pdf-route.poc.spec.ts --testTimeout=60000
```

注意：PDF 链路 spec 依赖真实发票样本文件（本仓库不含），样本缺失时自动跳过。

## 脱敏声明

本分支为公开脱敏版：poc spec 中的真实票面值（发票号码、公司名称、金额）已移除，断言弱化为格式与关系校验。内部完整版（含真值断言）保留在妙搭平台仓库 `poc/ai-provider` 分支。

## 边界（POC 未覆盖）

- 数电票 XML 直接解析（零 AI 零误差的最优路径，需扩展上传类型，规划中）
- 平台运行时出站连通性/超时边界的线上验证（进行中）
- 合规预审（compliance-judge）接入第三方（规划中）
- 扫描件 OCR（走平台插件或人工，与现状一致）
