# 发票报销系统 v3 Demo 交付报告

日期：2026-08-14
构建方：Hermes 主 agent + Codex/OMX（11 模块编排 + 3 轮复审 + 3 批修复）

## 一、交付结论

**验收通过。** 独立盲审 7/7 PASS；业务闭环 13 步实测全绿；线上已发布可访问。

## 二、时间线

| 时间 | 事件 |
|---|---|
| ~16:00 | 飞书授权、群聊需求回源（26 条消息） |
| 17:30 | 工具链升级（lark-cli 1.0.87、OMX 0.20.5）+ 磁盘满修复（npm ci） |
| 18:00 | v1/v2 只读对比审查（3 并行 leaf） |
| 18:10-19:40 | 11 模块 OMX 编排构建（5 服务端 + 6 客户端） |
| 19:40-20:30 | 验证：类型/构建/启动/13 步 e2e/重启持久化 |
| 20:30-22:30 | 三轮 Codex 复审 → 16 项 ISSUE → 4 批修复 → 主 agent 复核 diff |
| 22:40 | commit 1f106c8 push → release finished |
| 23:30 | online 种子写入 + 独立盲审（7/7 PASS） |

## 三、资产清单

- 应用：`app_17c3k815n9w`「发票报销系统v3」（full_stack）
- 线上：https://alphacore.feishuapp.com/app/app_17c3k815n9w
- 代码：妙搭仓库 sprint/default，commit `1f106c8`
- 平台资源：4 角色（submitter/approver/finance/admin，潘济元全角色、张景三角色）；4 插件包；5 插件实例（invoice-ocr/invoice-doc-parser/invoice-text-to-json/policy-qa/compliance-judge）
- 数据库：dev/online 各 10 表 + 15 条种子（兜底规则/2部门/3合规规则/4政策/5配置）

## 四、验收证据（实测）

1. typecheck server+client 0 错；eslint 0 错；build:prod 成功
2. 业务闭环（直连 3100 + 构造四角色 webuser 头）：创建发票 201 → 重复号 409 → 智能提交 201（兜底规则命中、部门负责人解析、审批链快照）→ AI 预审 conclusion=pass → 审批通过 approved → 复核 processing → 打款 paid（payment_record×2）→ 统计/异常/导航计数 200 → 政策问答 AI 返回 600/450 元标准+3 来源 → 已占用发票再提交 409
3. IDOR 负向：用户 B 列表隔离为空、他人详情 404
4. 重启持久化：dev 完全重启后 3 张 paid 单与流水完好（DB 直查一致）
5. 线上：HTTP 200，92KB 应用页
6. 盲审（独立 leaf，只读）：7/7 PASS

## 五、已知风险与遗留项

| 级别 | 项 | 说明 |
|---|---|---|
| 遗留 | 真实发票 OCR 未在线上实测 | dev 无真实发票样本；线上需用户上传真实票据验证 ai-image-to-json 链路（PDF 链本地有平台上下文限制，线上才能真实验证） |
| 遗留 | 飞书通知未配置 | 管理-设置页可配 webhook URL/secret，未配则通知静默 |
| 遗留 | 角色鉴权云端效果 | 本地 roles 为空、靠构造头测试；云端登录态效果需在线上以真实身份走一遍 |
| low | HttpException 分支 details 含原始 message | 无 stack/cause 泄漏（盲审 low 项） |
| 接受风险 | business-ui 模板代码 #13 | 脚手架自带 Number(id) 行为，妙搭 ID 均为数字串，实际无影响 |
| 说明 | 端口 | 本地 3000 被未知外部进程占用，dev 用 SERVER_PORT=3100 规避，未动存量 |

## 六、踩坑实录（建议补入 skill）

1. 妙搭 `+db-execute --file` + BEGIN/COMMIT 的 DML 被平台回滚（虚报 rows_affected）；必须无事务逐条执行
2. 平台路由强制全局前缀 `/app/app_<id>`，直连 NestJS 端口也必须带
3. omx exec 同项目并行会撞 session pointer 冲突，必须串行；prompt 参数不能含单引号（zsh 解析断裂）
4. drizzle `alias()` 在平台渲染成裸别名表名（FROM "current_reimbursement"），EXISTS 子查询需内联真实表名
5. `sql` 模板直接绑定 Date 对象会被 toString()，必须 .toISOString()
6. uuid 批量条件不能用 `ANY(${ids}::uuid[])`（数组当单参数，22P02），需 sql.join 展开

## 七、测试与复验方法

- e2e：`cd /home/debian/invoice-reimbursement-v3-app && python3 scripts/e2e_flow_test.py`（需 dev 服务运行，端口 3100，见 scripts/ 内注释）
- 数据直查：`lark-cli apps +db-execute --app-id app_17c3k815n9w --environment dev|online --sql "SELECT ..." --yes`
- 线上体验：浏览器打开 https://alphacore.feishuapp.com/app/app_17c3k815n9w（以潘济元/张景身份登录）
