#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""发票报销系统 v3 Demo — Codex/OMX 多模块构建编排器
逐模块调用 omx exec，每模块后跑类型检查并记录错误数，最后输出汇总。
用法: python3 build_orchestrator.py [start_task_index]
"""
import json
import os
import subprocess
import sys
import time
from datetime import datetime

PROJECT = "/home/debian/invoice-reimbursement/source"
LOG_FILE = os.path.join(PROJECT, "logs", f"build-orchestrator-{datetime.now():%Y%m%d-%H%M%S}.log")

COMMON = """你是妙搭（Miaoda）full_stack 应用开发工程师。项目根：/home/debian/invoice-reimbursement/source（发票报销系统 v3 Demo，app_id=app_17c3k815n9w，NestJS10 + React19 + Drizzle/Postgres + shadcn/ui + Tailwind + @lark-apaas 全家桶）。

【开工前必须按顺序读取】
1. .agents/skills/coding-guide/SKILL.md（项目编码规范，强制）
2. shared/api.interface.ts（前后端唯一契约，接口类型以此为准，禁止臆造字段名）
3. server/database/schema.ts（刚重新生成，字段以此为准）
4. 涉及角色鉴权时读 .agents/skills/authz-guide/SKILL.md
5. 涉及 AI 插件调用时读 .agents/skills/plugin-guide/SKILL.md 及其 references/plugin-coding-guide.md

【铁律】
- 禁止编辑聚合文件：server/app.module.ts、client/src/app.tsx、client/src/api/index.ts（已预填）；禁止改 server/database/schema.ts、main.ts、scripts/、vite/rspack 配置、package.json（禁止安装新依赖，用已有依赖）
- 服务端：注入 DRIZZLE_DATABASE（PostgresJsDatabase，@lark-apaas/fullstack-nestjs-core），禁止自建连接；禁止 db.transaction；并发安全用条件 UPDATE（WHERE status='期望值'，0 行→抛 ConflictException）
- numeric 列（amount/totalAmount）读出是 string，映射 number 显式 Number()；用户 ID（妙搭 userId）一律 string 透传，严禁 Number()/parseInt
- 写接口加 @NeedLogin()；角色 @CanRole([...])，角色字符串必须来自 @shared/api.interface 的 APP_ROLES；路由前缀 api/
- Logger（@nestjs/common）替代 console；service 抛业务异常（ConflictException/NotFoundException/BadRequestException），controller 不处理异常
- 前端：axiosForBackend({url,method,data}) 函数调用方式；logger from '@lark-apaas/client-toolkit/logger'；禁止 fetch/console/alert；禁止 mock 数据与硬编码 userId；显式类型，禁止 any
- 前后端 method/path 与 shared 类型严格一致；响应结构严格匹配 shared 定义
- 中文代码注释，UI 中文文案；遵循 coding-guide 的文件命名与目录规范
- 完成后自测并修复至 0 错误；最后报告：创建/修改文件清单 + 自测命令与结果

【AI 插件调用依据（仅插件相关任务）】
实例已配置在 server/capabilities/：invoice-ocr(ai-image-to-json)、invoice-doc-parser(ai-doc-parser)、invoice-text-to-json(ai-text-to-json)、policy-qa(ai-text-generate)、compliance-judge(ai-text-to-json)。写调用代码前必须先获取依据：node .agents/skills/plugin-guide/scripts/plugin-hydrate.js <pluginKey> <instanceId>（失败则 npx @lark-apaas/miaoda-cli plugin list --id <instanceId>），按其 actions[].key/inputSchema/outputSchema/outputMode 编码，禁止凭记忆猜。Server 侧注入 CapabilityService（@lark-apaas/fullstack-nestjs-core）。流式 action 用 callStream 聚合。插件结果需持久化时 Server 侧调用并落库。
"""

TASKS = [
    # ============ 服务端 ============
    {
        "name": "S1-invoices",
        "check": "server",
        "prompt": COMMON + """
【任务】实现 server/modules/invoices/ 发票模块（含 AI OCR）。
创建：invoices.module.ts、invoices.controller.ts、invoices.service.ts、invoices.mapper.ts、dto/create-invoice.dto.ts、dto/update-invoice.dto.ts、dto/invoice-list-query.dto.ts、dto/invoice-ocr-request.dto.ts、dto/check-duplicate-query.dto.ts
- @Controller('api/invoices')，基础准入 @CanRole(ALL_APP_ROLES)（import from @shared/api.interface）
- GET / 列表：query usage('unused'→reimbursement_id IS NULL|'used'→NOT NULL)/category/keyword(发票号或销方名称 ILIKE)/page(1起)/pageSize(@Max 50)，响应 InvoiceListResponse（items/total/page/pageSize）；默认按 _created_at 降序
- GET /:id 单张；404→NotFoundException
- POST / @NeedLogin()：CreateInvoiceDto；invoice_number 唯一冲突→ConflictException('该发票号已登记');category 必须属于 INVOICE_CATEGORIES
- PATCH /:id @NeedLogin()：UpdateInvoiceDto，仅本人(createdBy=userId)可改
- POST /ocr @NeedLogin()：InvoiceOcrRequestDto{fileUrl,fileType}；image→CapabilityService load('invoice-ocr') 调用（input: {images:[fileUrl]}）；pdf→load('invoice-doc-parser') 调 parseDocToMarkdown(input:{fileUrl:[fileUrl]}) → 取文本 → load('invoice-text-to-json') 调 textToJson(input:{invoiceText})。actionKey 以 hydrate 结果为准。结果 normalize 为 InvoiceOcrResult（金额 Number 化、category 不在枚举内回退 'other'）。插件失败：抛出可读业务错误，提示改用人工填写（识别类错误信息不得暴露原始堆栈）
- GET /duplicate-check?keyword=<发票号>：精确匹配 invoice_number 返回 InvoiceDuplicateResponse{duplicates}
- mapper：行→Invoice（createdBy 取 _created_by 解引用值，日期 ISO 字符串）
服务端自测：npx tsc --noEmit --project tsconfig.node.json 至本模块无新错（聚合文件悬空错误除外，不得引入新错）。
""",
    },
    {
        "name": "S2-compliance",
        "check": "server",
        "prompt": COMMON + """
【任务】实现 server/modules/compliance/ 合规预审模块。
创建：compliance.module.ts（exports ComplianceService）、compliance.service.ts、cross-check.service.ts、compliance-judge.client.ts、compliance-judge.normalizer.ts
公开 API（供 reimbursements 调用）：
- ComplianceService.runPrecheck(params: { title: string; reason: string | null; totalAmount: number; departmentId: string; departmentName: string; invoices: { id: string; invoiceNumber: string; category: string; amount: number; invoiceDate: string | null }[] }): Promise<PrecheckResult>（类型 from @shared/api.interface）
流程：
1) cross-check.service.ts 确定性交叉验证，返回 items:{code,severity('error'|'warn'|'info'),message,expected?,actual?}[]：
   - 发票号重复登记：查询 invoice 表 invoice_number IN (...) 且 reimbursement_id IS NOT NULL → error
   - 同一报销单内重复发票号 → error
   - 金额一致性：SUM(invoice.amount) 与 totalAmount 差 >0.01 → error
   - 大额预警：读 app_config key 'large_amount_threshold'（缺省 10000），totalAmount>=阈值 → warn
   - 发票数量为 0 → error
2) compliance-judge.client.ts：查询 compliance_rule(is_enabled=true) 组装规则全文 JSON + 报销单/发票摘要 + crossCheck 结果 → CapabilityService load('compliance-judge')（ai-text-to-json，input:{auditContext}，actionKey 以 hydrate 为准）
3) compliance-judge.normalizer.ts：插件返回规范化→PrecheckResult；枚举非法值回退（conclusion 缺失→'need_human_review'，riskLevel 缺失→'medium'）；crossCheck 有 error 级 → conclusion 强制 'need_human_review'；hitRules/risks 数组缺失→[]
4) 插件调用失败（含 422 额度耗尽）：降级返回 {conclusion:'need_human_review',riskLevel:'medium',overallAnalysis:'AI 预审暂不可用，请人工复核',confidence:0,hitRules:[],risks:[],crossCheckSummary:'确定性校验结果已附上'}，不阻断提交，Logger.warn 记录
服务端自测：npx tsc --noEmit --project tsconfig.node.json。
""",
    },
    {
        "name": "S3-reimbursements",
        "check": "server",
        "prompt": COMMON + """
【任务】实现 server/modules/reimbursements/ 报销单模块（智能组单+审批链状态机）。依赖已存在：compliance(ComplianceService)、invoices 模块。
创建：reimbursements.module.ts（imports ComplianceModule；providers 含 RuleEngineService）、reimbursements.controller.ts、reimbursements.service.ts、rule-engine.service.ts、approvers.controller.ts、approvers.service.ts、reimbursements.mapper.ts、dto/smart-submit.dto.ts、dto/approval-action.dto.ts、dto/preview-chain.dto.ts、dto/reimbursement-list-query.dto.ts
- @Controller('api/reimbursements')，基础准入 @CanRole(ALL_APP_ROLES)
- GET /：scope='mine'|'toApprove'；mine=createdBy=当前用户；toApprove=EXISTS(approval_step.approver=我 AND status='pending' AND step_order=reimbursement.current_step_order) 且单状态 pending；支持 statuses 多状态过滤（逗号分隔数组）；分页 ReimbursementListResponse
- POST /preview-chain：PreviewChainDto{totalAmount,categoryAmounts,departmentId} → PreviewChainResponse{ruleId,ruleName,steps[]}（只匹配规则并解析链，不落库；dept_leader 解析失败→步骤 name='部门负责人'、source='dept_leader'，不阻塞）
- GET /approvers：ApproverListResponse；用 AuthorizationSDK（读 .agents/skills/authz-guide 的 references 获取正确用法）拉 approver 角色直接用户成员（部门/群组成员不展开）；SDK 不可用时报可读错误
- GET /:id：行级权限（owner ∨ 链上审批人 ∨ 角色 finance/admin ∨ department_config.leader=userId 且 department_id 匹配），无权限→ForbiddenException；返回 ReimbursementDetail（含 invoices/approvalSteps/paymentRecords/precheck）
- POST /smart-submit @NeedLogin()：SmartSubmitDto；校验：invoice ids 全部存在、createdBy=当前用户、reimbursement_id IS NULL（被占用→409）；departmentId 在 department_config 且 is_active；执行 compliance.runPrecheck；rule-engine 匹配审批规则生成 approval_step 快照（无命中走 is_fallback 规则；无兜底→BadRequestException('未配置兜底审批规则')）；写 reimbursement(status='pending',submitted_at=now,precheck 落库,applied_rule 快照)+reimbursement_invoice+更新 invoice.reimbursement_id；支持 resubmittedFromId（校验原单属于本人且状态∈RESUBMITTABLE_STATUSES）
- POST /:id/approve、POST /:id/reject @CanRole([APP_ROLES.approver])：仅当前步（approval_step.approver=userId AND step_order=current_step_order AND status='pending'）审批人可操作；更新 step(status/comment/acted_at)；approve：非末步→current_step_order+1；末步→单 status='approved',approved_at=now；reject→status='rejected',finished_at=now,释放发票（invoice.reimbursement_id=NULL）。条件 UPDATE 防并发（0 行→409）
- POST /:id/withdraw @NeedLogin()：owner 且 status='pending' 且 current_step_order 为第一步未处理→withdrawn,finished_at,释放发票
- 状态机与发票占用语义严格按 @shared/api.interface 的 REIMBURSEMENT_STATUSES/RESUBMITTABLE_STATUSES
- rule-engine.service.ts：priority 升序匹配 approval_rule(is_active=true)：min_amount 含下界/max_amount 不含上界（左闭右开）、主类别=金额最大类、departmentIds 含当前部门；approver_chain 节点 dept_leader→查 department_config.leader（department_id 匹配，沿 parent_department_id 上溯），user→直接用 userId；解析结果固化为 approval_step 快照（approver 存妙搭 userId 字符串）
- mapper：数字 Number()；createdBy 取 _created_by
服务端自测：npx tsc --noEmit --project tsconfig.node.json。
""",
    },
    {
        "name": "S4-finance-dashboard",
        "check": "server",
        "prompt": COMMON + """
【任务】实现两个服务端模块：server/modules/finance/ 与 server/modules/dashboard/。
--- finance ---
创建 finance.module.ts、finance.controller.ts、finance.service.ts、dto/finance-queue-query.dto.ts、dto/finance-action.dto.ts
- @Controller('api/finance')，@CanRole([APP_ROLES.finance, APP_ROLES.admin])
- GET /queue：status∈approved|processing|paid|finance_returned（必填）；precheckConclusion/precheckRiskLevel 过滤；sortByRisk 默认 true（approved 队列按 precheck_risk_level 排序 high>medium>low>null，其余按 _created_at 降序）；分页
- GET /counts：FinanceQueueCountsResponse（四状态计数）
- POST /:id/review-pass：status='approved'→'processing'；写 payment_record(action='review_pass',operator=当前用户)；条件 UPDATE 0 行→409
- POST /:id/return：approved→finance_returned,finished_at=now；释放发票；写 payment_record(action='return',comment 必填)
- POST /:id/mark-paid：processing→paid,paid_at=now,finished_at=now；paymentMethod 必填/paymentRef 可选；写 payment_record(action='paid')
--- dashboard ---
创建 dashboard.module.ts、dashboard.controller.ts、dashboard.service.ts
- @Controller('api/dashboard')，@CanRole(ALL_APP_ROLES)
- GET /stats：DashboardStatsResponse——totalAmountThisMonth（status∈approved/processing/paid 且 approved_at 或 submitted_at 在本月）、pendingCount/approvedCount/rejectedCount（当前用户维度：mine）、toApproveCount（当前用户待审批数）、invoiceCount（本人发票）、categoryBreakdown（本人未终态单+未占用发票按类别金额/数量）、monthlyTrend 近6月；finance/admin 额外 financePendingReviewCount(status='approved')/financePendingPaymentCount(status='processing')
- GET /anomalies：AnomalyListResponse——a) 重复发票：同 invoice_number 且 count>1 或已占用(reimbursement_id NOT NULL) 又出现在其他 pending 单 b) 大额：total_amount>=阈值(读 app_config，缺省10000) 且状态未终态 → warn c) 滞留审批：status='pending' 且 submitted_at <= now - N 天（app_config reminder_days 缺省 3）→ warn d) 高风险预审：precheck_risk_level='high' 且未终态 → warn；每项 {code,severity,title,detail,reimbursementId,invoiceId}；角色维度：finance/admin 全公司，其余本人相关
- GET /nav-counts：NavCountsResponse（toApproveCount、financeQueueCount：finance/admin 返回 approved+processing 数，其余 0）
服务端自测：npx tsc --noEmit --project tsconfig.node.json。
""",
    },
    {
        "name": "S5-admin-policy-notify",
        "check": "server",
        "prompt": COMMON + """
【任务】实现三个服务端模块：server/modules/admin/、server/modules/policy/、server/modules/notifications/。
--- admin ---
创建 admin.module.ts、approval-rules.controller.ts、approval-rules.service.ts、department-configs.controller.ts、department-configs.service.ts、compliance-rules.controller.ts、compliance-rules.service.ts、policy-docs.controller.ts、policy-docs.service.ts、settings.controller.ts、settings.service.ts、admin.mapper.ts、dto/*（对应 @shared 的 Create/Update/Reorder DTO）
- 全部 @CanRole([APP_ROLES.admin])，写操作 @NeedLogin()
- api/admin/approval-rules：GET /、POST /（priority 自动取 max+1）、PATCH /:id、POST /reorder{orderedIds}（按数组顺序 priority=index+1；is_fallback 规则必须恒末位——reorder 请求把 fallback 放非末位→400；PATCH 禁止修改 fallback 的 isActive/isFallback）
- api/admin/departments：GET /、POST /、PATCH /:id、DELETE /:id（守卫：存在非终态报销单引用或启用规则引用→409）；GET /active（isActive 的 {departmentId,departmentName}，供提交页选择；该端点基础 @CanRole(ALL_APP_ROLES)）
- api/admin/compliance-rules：GET /、POST /、PATCH /:id、DELETE /:id、POST /reorder（sortOrder）
- api/admin/policy-docs：GET /（含禁用，管理员视角）、POST /、PATCH /:id、DELETE /:id
- api/admin/settings：GET /（AppSettings，缺省 notifyWebhookUrl='' notifyWebhookSecret='' appBaseUrl='' largeAmountThreshold=10000 reminderDays=3）、PATCH /（app_config 按 config_key upsert，config_key 枚举：notify_webhook_url/notify_webhook_secret/app_base_url/large_amount_threshold/reminder_days）；secret 字段只存不回显明文（GET 返回 notifyWebhookSecret 用 '***' 掩码，PATCH 传 '***' 表示不修改）
--- policy ---
创建 policy.module.ts、policy.controller.ts、policy.service.ts、dto/policy-ask.dto.ts
- @Controller('api/policy')，@CanRole(ALL_APP_ROLES)
- GET /docs：仅 is_active=true，分页 PolicyDocListResponse，按 _created_at 降序
- POST /ask @NeedLogin()：PolicyAskDto{question}；检索：policy_doc(is_active=true) 的 title/content ILIKE 匹配问题关键词（按空格切词，任一命中；无命中取最近 3 篇），每篇截断 1200 字，合计≤4000 字拼 policyContext；CapabilityService load('policy-qa')（ai-text-generate，input:{question,policyContext}，actionKey=textGenerate，outputMode=stream → callStream 聚合 content）；返回 PolicyAskResponse{answer,sources:[{id,title}]}；插件失败→answer='AI 服务暂不可用，请稍后重试或咨询财务部'（Logger.warn），sources 照常
--- notifications ---
创建 notifications.module.ts（exports NotificationsService）、notifications.service.ts
- NotificationsService.notify(title: string, content: string)：读 app_config notify_webhook_url；空→静默返回；非空→HttpService(@nestjs/axios) POST 飞书群机器人 webhook，body={msg_type:'text',content:{text:`${title}\\n${content}`}}；notify_webhook_secret 非空时加签（timestamp+secret+''+timestamp HMAC-SHA256 base64，body 加 timestamp/sign）；失败仅 Logger.warn，不抛
- 供 reimbursements(提交/驳回/通过)与 finance(退回/打款) 调用
服务端自测：npx tsc --noEmit --project tsconfig.node.json。
""",
    },
    # ============ 客户端 ============
    {
        "name": "C1-client-api",
        "check": "client",
        "prompt": COMMON + """
【任务】创建客户端 API 层 7 个文件：client/src/api/{invoices,reimbursements,finance,policy,dashboard,admin,compliance}/index.ts。
- 逐个读取对应服务端 Controller（server/modules/<name>/*.controller.ts）确认真实 method 与 path（含前缀 api/）
- 每个文件导出命名函数（非默认导出），函数签名与 shared/api.interface.ts 对应 DTO/响应类型严格一致
- 全部用 axiosForBackend({url,method,data,params}) 函数调用方式
- 错误处理：读取当前工程 axiosForBackend 请求器合同；403 统一识别并抛 Error('无操作权限，请联系管理员分配角色')；其余错误抛 Error(提取后端 message 的可读文案)；logger.error 记录，禁止静默吞异常
- 不做 mock；不封装过度（一个接口一个函数）
- 响应类型：axiosForBackend 返回 response.data，函数返回类型用 shared 中定义的 Response 类型标注
自测：npm run type:check:client（聚合文件悬空错误不计，本任务不得新增错误）。
""",
    },
    {
        "name": "C2-dashboard-policy",
        "check": "client",
        "prompt": COMMON + """
【任务】实现三个前端页面（配合已存在的 client/src/api/）：pages/Dashboard/Dashboard.tsx、pages/Policy/Policy.tsx、pages/Unauthorized/Unauthorized.tsx。
- Dashboard：读 dashboard api 的 stats/anomalies；顶部 4 指标卡（本月通过金额/待我审批/我的发票数/待审批单数）；类别分布（金额+张数列表，进度条展示占比）；近6月趋势（简单柱状（div 高度按值比例），不引入新图表库）；异常预警面板（anomalies 列表：severity 徽章 error红/warn黄/info灰、标题、详情、可跳转 reimbursement/:id）；finance/admin 额外显示财务队列计数卡片；loading/error 态齐全
- Policy：左侧常见问题快捷列表（4个固定问题按钮：'差旅住宿标准是什么？' '报销流程需要哪些步骤？' '哪些发票可以报销？' '报销单被驳回怎么办？'）；输入框+发送按钮→policy api ask；答案渲染（预格式化文本，保留换行）；来源文档列表（点击无跳转则只展示标题）；政策库文档只读浏览（docs 列表分页）；空态与加载态
- Unauthorized：无权限提示页（图标+文案+返回首页 Link）
- 全部：shadcn/ui 组件（Card/Button/Input/Badge 等，ui 组件目录见 client/src/components/ui）、lucide-react 图标、Tailwind 语义 token；禁止原生 input；Sonner toast（项目已有）；响应式；条件渲染 loading/error/empty；箭头函数+React.FC；页面顶层取数据 props 下传；类型显式禁止 any
自测：npm run type:check:client 至本任务文件零新增错误。
""",
    },
    {
        "name": "C3-invoices-smartsubmit",
        "check": "client",
        "prompt": COMMON + """
【任务】实现前端页面：pages/Invoices/Invoices.tsx 与 pages/SmartSubmit/SmartSubmit.tsx。
--- Invoices ---
- 顶部上传区（react-dropzone，项目已装；接受图片/PDF）→ dataloom 上传拿 fileUrl（读 .agents/skills/coding-guide 关于 dataloom 的用法；或 client-toolkit dataloom getDataloom）→ 调 invoices api ocr → 弹出识别结果预览表单（8 字段可改）→ 登记（create）；OCR 失败提示可人工填写（提供手动录入按钮打开同表单）
- 列表：usage 过滤（未使用/已使用/全部）、category 过滤、关键词搜索、分页；行：发票号/类别徽章/金额/日期/销方/状态（已占用显示所属报销单链接）；重复登记时 toast 展示后端 409 文案
--- SmartSubmit ---
- 三步向导（步骤条）：
  1) 选发票：调 invoices list(usage=unused) 勾选，合计金额实时显示
  2) 信息：标题/事由/部门（admin api active departments 下拉）
  3) 确认：调 reimbursements preview-chain 展示审批链（人员名/来源徽章）；调 compliance（如无独立 api 则复用 reimbursements 提交前预审接口——若后端未暴露独立预审端点，此步只展示链预览）；提交按钮→smart-submit→成功 toast+跳转 /reimbursements/:id
- 校验：未选发票禁下一步；空标题禁提交
- 全部 UI 规范同项目标准（shadcn/ui、lucide、sonner、loading/error/empty、中文）
自测：npm run type:check:client 至本任务文件零新增错误。
""",
    },
    {
        "name": "C4-reimbursements-approval",
        "check": "client",
        "prompt": COMMON + """
【任务】实现前端页面：pages/Reimbursements/Reimbursements.tsx、pages/Reimbursements/ReimbursementDetail.tsx、pages/Approval/Approval.tsx。
--- Reimbursements（我的报销单列表）---
- 顶部分页列表：scope=待我审批/我的单据 切换（我的=reimbursements api mine；待我审批=toApprove）；状态筛选（REIMBURSEMENT_STATUS_LABELS 下拉，多选）；行：标题/金额/状态徽章/提交时间/预审风险徽章（precheck_risk_level）；点击进详情
--- ReimbursementDetail ---
- 头部：标题+状态徽章+金额+提交人/部门
- 进度条：状态机 7 态可视化（当前状态高亮；终态特殊色）
- 发票明细卡片组（类别/金额/日期/销方，fileUrl 可点击新窗口）
- 审批链时间线（步骤顺序+审批人+状态+comment+actedAt）
- 预审面板：conclusion 徽章（PRECHECK_CONCLUSION_LABELS）+riskLevel+overallAnalysis+hitRules 表+risks 列表（severity 颜色）；无预审显示占位
- 财务流水（paymentRecords 时间线：action 标签+operator+comment+paymentRef）
- 操作区按角色与状态显隐（CanRole 组件 from '@lark-apaas/client-toolkit/auth'）：当前审批人→通过/驳回对话框；owner 且 pending 且首步未处理→撤回；finance/admin 在 approved/processing→财务动作（复用 finance api）对话框（复核通过/退回/确认打款）
- 403 显示无权限 toast
--- Approval（审批工作台）---
- toApprove 队列列表（复用 reimbursements api）：标题/金额/提交人/预审结论徽章；行内通过/驳回对话框（comment 可选）；操作后列表刷新
- 全部 UI 规范同项目标准
自测：npm run type:check:client 至本任务文件零新增错误。
""",
    },
    {
        "name": "C5-finance-nav",
        "check": "client",
        "prompt": COMMON + """
【任务】实现 pages/Finance/Finance.tsx 并更新全局导航 client/src/components/Layout.tsx（本任务独占 Layout 编辑权）。
--- Finance（财务工作台）---
- Tabs：待复核(approved)/待打款(processing)/已打款(paid)/已退回(finance_returned)，每 tab 显示 counts 徽章
- 队列列表：标题/金额/提交人/预审结论与风险徽章（approved tab 默认按风险排序，支持 precheckConclusion/precheckRiskLevel 过滤）；行内操作：复核通过对话框（comment 可选）、退回对话框（comment 必填）、确认打款对话框（paymentMethod 必填/paymentRef 可选）；操作后刷新+toast
- 点击行跳 /reimbursements/:id
--- Layout 导航 ---
- 读现有 Layout.tsx 结构，保留布局与用户信息展示（useAppInfo/useCurrentUserProfile）
- 导航菜单（NavLink，active 高亮，路径与 app.tsx 路由精确对应）：仪表盘 /、发票库 /invoices、智能提交 /smart-submit、报销单 /reimbursements、审批 /approval、财务 /finance、政策问答 /policy、管理（/admin/rules 等子项或下拉）
- 按角色显隐：审批仅 approver；财务仅 finance/admin；管理仅 admin；其余四角色可见（CanRole 组件 fallback 用 null/占位，禁止 Navigate）
- 导航徽章：dashboard nav-counts 的 toApproveCount/financeQueueCount（CanRole 内展示）
自测：npm run type:check:client 至本任务文件零新增错误。
""",
    },
    {
        "name": "C6-admin-pages",
        "check": "client",
        "prompt": COMMON + """
【任务】实现管理端 5 个页面：pages/Admin/Rules.tsx、Departments.tsx、ComplianceRules.tsx、PolicyDocs.tsx、Settings.tsx（均走 client/src/api/admin/）。
- Rules（审批规则）：列表（名称/金额区间/类别/部门/审批链摘要/isActive）；新建/编辑对话框：名称、min/max 金额、类别多选、部门多选、审批链节点编辑（节点类型 dept_leader 或 user——user 用 business-ui UserSelect 选人，dept_leader 展示'部门负责人'；支持增删节点）；启用开关；上移/下移排序（reorder api）；fallback 行标记'兜底'且禁排序禁停用（对应后端守卫，前端同样禁用按钮）
- Departments：列表（名称/负责人 UserDisplay/父部门/isActive）；新建/编辑对话框（负责人 UserSelect）；删除二次确认；激活状态开关
- ComplianceRules：列表（名称/规则文本截断/severity 徽章/strictness/启用）；新建/编辑对话框；上移/下移（reorder）；删除确认
- PolicyDocs：列表（标题/分类/来源链接/启用）；新建/编辑对话框（title/content 多行/来源 URL/分类/启用开关）；删除确认
- Settings：表单（notifyWebhookUrl/notifyWebhookSecret(密码框，值为***时提交忽略)/appBaseUrl/largeAmountThreshold/reminderDays）；读取时展示掩码；保存 PATCH+toast
- 全部 UI 规范同项目标准（shadcn/ui、lucide、sonner、中文、loading/error/empty、UserSelect/UserDisplay 来自 business-ui 见 coding-guide）
自测：npm run type:check:client 至本任务文件零新增错误。
""",
    },
]


def log(msg: str) -> None:
    line = f"[{datetime.now():%H:%M:%S}] {msg}"
    print(line, flush=True)
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def run_typecheck(kind: str) -> tuple[int, str, int]:
    if kind == "server":
        cmd = ["npx", "tsc", "--noEmit", "--project", "tsconfig.node.json"]
    else:
        cmd = ["npm", "run", "type:check:client"]
    proc = subprocess.run(cmd, cwd=PROJECT, capture_output=True, text=True, timeout=600)
    errs = proc.stdout.count("error TS") + proc.stderr.count("error TS")
    return proc.returncode, (proc.stdout + proc.stderr)[-3000:], errs


def run_task(idx: int, task: dict) -> bool:
    log(f"=== START {task['name']} ===")
    start = time.time()
    env = dict(os.environ)
    env["PATH"] = os.path.expanduser("~/.hermes/node/bin") + ":" + env.get("PATH", "")
    try:
        proc = subprocess.run(
            ["omx", "exec", "--skip-git-repo-check", task["prompt"]],
            cwd=PROJECT, env=env, capture_output=True, text=True, timeout=3600,
        )
    except subprocess.TimeoutExpired:
        log(f"TASK {task['name']} TIMEOUT(3600s)")
        return False
    ok = proc.returncode == 0
    tail = (proc.stdout + proc.stderr)[-1500:]
    log(f"omx exit={proc.returncode} duration={int(time.time()-start)}s output_tail:\n{tail}")
    if not ok:
        log(f"TASK {task['name']} FAILED(omx exit!=0)")
        return False
    rc, tcout, errs = run_typecheck(task["check"])
    log(f"typecheck rc={rc} error_count={errs} tail:\n{tcout[-800:]}")
    if errs > 0:
        log(f"TASK {task['name']} TYPE_ERRORS={errs} (aggregate dangling errors may persist until later tasks)")
        return False
    log(f"=== DONE {task['name']} ===")
    return True


def main() -> None:
    os.makedirs(os.path.dirname(LOG_FILE), exist_ok=True)
    start_idx = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    log(f"orchestrator start from index {start_idx}, {len(TASKS)} tasks total")
    results = {}
    for i in range(start_idx, len(TASKS)):
        t = TASKS[i]
        results[t["name"]] = run_task(i, t)
    log("========== SUMMARY ==========")
    for name, ok in results.items():
        log(f"{name}: {'PASS' if ok else 'FAIL'}")
    failed = [n for n, ok in results.items() if not ok]
    log(f"FAILED={json.dumps(failed, ensure_ascii=False)}")
    print(f"ORCHESTRATOR_DONE failed={failed}", flush=True)


if __name__ == "__main__":
    main()
