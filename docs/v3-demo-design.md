# 发票报销系统 v3 Demo 设计与验收

## 需求来源（群聊实测，2026-08-14 回读）
- 张景 2026-07-28：基于飞书 aily 构建「财务报销助手」；官方场景为**政策问答、发票识别、一键登记、预审合规、数据汇总与异常预警**；任务分工：潘济元实现逻辑、Mi 定义规范。
- v1（app_17bp2mx4r7b，妙搭 AI 生成）＝成熟参考基线：12 表、4 个 AI 插件实例、4 平台角色、7 态状态机、AI 合规审核、财务闭环。
- v2（app_17c3dy3dxad）＝模板级 Demo：内存数据、硬编码问答，不作为 v3 基准。
- DeepSeek 相关讨论为「能否用于妙搭开发」的调研线，非 v3 运行时需求。

## 范围（MVP 决策：事实/推断）
- 继承 v1 架构（NestJS10 + React19 + Drizzle/Postgres + shadcn/ui + 妙搭 AI 插件），独立应用 `app_17c3k815n9w`，不修改 v1/v2。
- 必做：发票图片/PDF AI 识别、一键登记、智能组单提交、审批链、财务复核/打款、合规预审（规则+AI）、政策问答（AI 基于政策库）、汇总看板、异常预警（重复发票/超额/滞留审批）。
- 简化（相对 v1）：预审为提交时同步执行并落库（无异步 ai_audit_result 表）；通知仅 webhook 通知（不做 cron 催办触发器，Demo 阶段手工验证）。
- 非目标：真实银行打款、飞书审批原生集成、SSE 流式输出、多语言。

## 数据模型（10 表）
invoice / reimbursement / reimbursement_invoice / approval_step / payment_record /
approval_rule / department_config / compliance_rule / policy_doc / app_config
- 状态机：pending → approved → processing → paid；pending → rejected；pending → withdrawn；approved → finance_returned。
- 预审结果存 reimbursement 行内 jsonb（precheck_result/precheck_conclusion/precheck_risk_level）。

## 模块与页面
| 模块 | 后端 server/modules/ | 页面 client/src/pages/ | 角色 |
|---|---|---|---|
| invoices 发票识别/登记 | invoices | Invoices | 四角色 |
| reimbursements 智能组单/审批 | reimbursements | Reimbursements + ReimbursementDetail + SmartSubmit | 四角色 |
| finance 财务复核/打款 | finance | Finance | finance/admin |
| policy 政策库+AI 问答 | policy | Policy | 四角色 |
| dashboard 汇总+异常预警 | dashboard | Dashboard | 四角色 |
| admin 规则/部门/政策库/设置 | admin | Admin/(Rules|Departments|ComplianceRules|PolicyDocs|Settings) | admin |
| compliance 合规预审服务 | compliance（被 reimbursements 调用） | 内嵌详情页 | — |
| notifications 飞书 webhook 通知 | notifications | — | — |

## 验收标准
1. `npm run type:check`、`npm run lint`、`npm run build` 全绿。
2. dev 启动后业务写读实测：发票 OCR 落库 → 组单提交 → 审批通过 → 财务打款 → 状态 paid；重启用后数据仍在（持久化，区别于 v2）。
3. 异常预警：重复发票号拦截；超额提示；滞留审批列表。
4. 政策问答返回 AI 生成答案并附来源文档。
5. 四角色 +role-match-list 与代码 @CanRole 一致；无角色用户落 /unauthorized。
6. 发布：sprint/default push → release finished → online_url 可访问。
