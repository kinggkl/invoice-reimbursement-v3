# 发票报销系统 v3（Invoice Reimbursement v3）

基于飞书妙搭（Miaoda）full_stack 平台的企业发票报销系统 Demo：AI 发票识别、一键登记、合规预审、多级审批、财务打款、数据汇总与异常预警、政策问答。

> 线上 Demo：https://alphacore.feishuapp.com/app/app_17c3k815n9w （需企业内身份登录）

## 功能总览

| 能力 | 说明 |
|---|---|
| 发票识别 | 图片：多模态 AI 单步识别 8 字段；PDF：文档解析 + 大模型两步链；失败人工填写兜底 |
| 一键登记 | 识别结果回填可修正，发票号唯一约束防重（409） |
| 合规预审 | 确定性交叉验证（重复/金额一致性/大额阈值）+ AI 合规审核（结论/风险等级/命中规则），提交时同步执行并落库 |
| 审批流转 | 规则引擎按金额区间/类别/部门匹配审批链（部门负责人占位符自动解析），7 态状态机 |
| 财务打款 | 复核通过/退回/确认打款，条件 UPDATE 防并发（0 行→409），支付流水审计 |
| 汇总与异常预警 | 本月金额/类别分布/月度趋势/待办计数；重复占用、大额、滞留审批、高风险预审预警 |
| 政策问答 | 政策库检索 + AI 生成答案（限定引用政策上下文），附来源文档 |

## 技术栈与架构

- NestJS 10 + React 19 + TypeScript + Drizzle ORM/PostgreSQL + shadcn/ui + Tailwind
- 妙搭平台能力：AI 插件（5 实例）、平台角色鉴权（@CanRole/@NeedLogin）、Dataloom 文件存储

```
server/modules/
├── invoices/        发票 CRUD + AI OCR（图片单步 / PDF 两步链）+ 防重
├── reimbursements/  智能组单、规则引擎、审批链状态机、行级权限
├── finance/         财务队列、复核/退回/打款、流水审计
├── policy/          政策库 + AI 问答
├── dashboard/       统计 + 异常预警
├── admin/           审批规则/部门/合规规则/政策库/系统设置
├── compliance/      交叉验证 + AI 合规审核（normalizer 严格枚举归一）
└── notifications/   飞书群 webhook 通知（HMAC 签名）
```

数据库 10 表：`invoice / reimbursement / reimbursement_invoice / approval_step / payment_record / approval_rule / department_config / compliance_rule / policy_doc / app_config`（见 `db/migration-0001-init.sql`，全部含平台审计列 + RLS）。

## 安全设计要点

- 双保险鉴权：前端 ProtectedRoute + CanRole，后端 @CanRole + service 行级过滤；发票查询按创建人隔离，财务/管理员全局
- 已占用发票禁止修改；写操作 @NeedLogin；admin 接口限管理员角色
- 异常响应不回传 SQL 堆栈（仅服务端日志）；无硬编码密钥/用户 ID
- AI 提示词注入防护：用户问题与业务字段作为不可信数据边界标记，模型输出经严格枚举归一
- 审批/财务跨表更新采用「条件 UPDATE 先行 + 失败补偿」，不依赖事务（平台禁 db.transaction）

## 部署（妙搭平台）

1. 妙搭后台创建 full_stack 应用 → 初始化本地仓库（`lark-cli apps +init --app-id app_xxx --dir .`）
2. 本仓库代码推送到 `sprint/default` → `lark-cli apps +release-create --branch sprint/default` 发布
3. 数据库：`lark-cli apps +db-execute` 依次执行 `db/migration-0001-init.sql` 与 `db/seed-0001-demo.sql`（dev/online 需分别写入；**种子里的部门负责人 ID 为占位符，需替换为真实妙搭用户 ID**）
4. 平台资源：创建 `submitter/approver/finance/admin` 四角色并分配成员；安装 4 个官方插件包（ai-doc-parser / ai-image-to-json / ai-text-to-json / ai-text-generate）
5. 插件实例配置在 `server/capabilities/*.json`（随代码发布，无需手工创建）

## 本地开发

```bash
npm install
lark-cli apps +env-pull --app-id <app_id> --project-path .   # 生成 .env.local
npm run dev          # vite 8080 + NestJS（默认 3000，被占用时在 .env.local 设 SERVER_PORT=3100）
```

- API 全部带全局前缀 `/app/<app_id>`，直连后端端口也必须带
- 本地登录态 roles 为空，业务验证用 `scripts/e2e_flow_test.py`（构造 `x-larkgw-suda-webuser` 头模拟四角色）

## 验证

- `npm run type:check`（server+client）、`npx eslint server client shared --quiet`、`npm run build:prod` 全绿
- `python3 scripts/e2e_flow_test.py`：13 步业务闭环（创建发票→防重→智能提交+预审→审批→复核→打款→统计/异常/问答→IDOR 负向），需 dev 服务运行
- 已通过 3 轮 Codex 复审（16 项 ISSUE 闭环）与独立盲审（7/7 PASS）

## 已知边界（Demo 级）

- 真实票据识别效果需线上实测；扫描件 PDF/OFD/数电票 XML 不在识别链路支持面（XML 直解析是更优路径，未实现）
- AI 插件调用消耗企业 AI 额度；额度耗尽时各链路有降级（人工填写/友好文案）
- 飞书通知需在管理-设置页配置 webhook 后才生效
- 跨表一致性采用补偿模式而非事务（平台限制），极端失败场景有可恢复的审计日志

## 目录

```
client/  server/  shared/  db/  docs/  scripts/  .agents/（平台编码规范指南）
```

安全说明：本仓库不含任何凭据；`.env.local` 等本地环境文件已 gitignore，发布前已对内部用户 ID 做占位符脱敏。
