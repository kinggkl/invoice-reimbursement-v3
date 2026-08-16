-- 发票报销系统 v3 Demo 种子数据（app_17c3k815n9w）
-- 注意：不含 BEGIN/COMMIT（平台对 --file 事务包装会回滚），逐条自动提交，全部幂等

INSERT INTO approval_rule (name, priority, is_active, is_fallback, approver_chain)
VALUES ('兜底审批规则', 100, true, true, '[{"type":"dept_leader"}]'::jsonb)
ON CONFLICT (priority) DO NOTHING;

INSERT INTO department_config (department_id, department_name, leader, parent_department_id, is_active)
VALUES ('dept-tech', '技术部', ROW('1871847800633368')::user_profile, NULL, true)
ON CONFLICT (department_id) DO NOTHING;

INSERT INTO department_config (department_id, department_name, leader, parent_department_id, is_active)
VALUES ('dept-ops', '综合部', ROW('1871847235677299')::user_profile, NULL, true)
ON CONFLICT (department_id) DO NOTHING;

INSERT INTO compliance_rule (name, rule_text, severity, strictness, is_enabled, sort_order, categories, min_amount, max_amount)
SELECT '发票号唯一使用', '同一发票号码只能登记一次，且不得用于多张报销单', 'error', 'strict', true, 1, NULL, NULL, NULL
WHERE NOT EXISTS (SELECT 1 FROM compliance_rule WHERE name = '发票号唯一使用');

INSERT INTO compliance_rule (name, rule_text, severity, strictness, is_enabled, sort_order, categories, min_amount, max_amount)
SELECT '单笔报销总额上限', '单笔报销总额不得超过 10000 元，超过需财务负责人特批', 'warn', 'normal', true, 2, NULL, NULL, 10000
WHERE NOT EXISTS (SELECT 1 FROM compliance_rule WHERE name = '单笔报销总额上限');

INSERT INTO compliance_rule (name, rule_text, severity, strictness, is_enabled, sort_order, categories, min_amount, max_amount)
SELECT '交通住宿需行程说明', '交通、住宿类报销需在事由中说明行程与业务目的', 'info', 'lenient', true, 3, '["transport","accommodation"]'::jsonb, NULL, NULL
WHERE NOT EXISTS (SELECT 1 FROM compliance_rule WHERE name = '交通住宿需行程说明');

INSERT INTO policy_doc (title, content, source_url, category, is_active)
SELECT '报销流程指南',
'报销流程共四步：1. 上传发票：支持图片或 PDF，系统 AI 自动识别发票信息，可人工修正。2. 智能提交：选择未使用的发票组建报销单，填写标题、事由和报销部门。3. 审批：系统按规则自动生成审批链，逐级审批，驳回后原发票自动释放可重新提交。4. 财务打款：财务复核通过后安排打款，完成后报销单归档。',
NULL, 'process', true
WHERE NOT EXISTS (SELECT 1 FROM policy_doc WHERE title = '报销流程指南');

INSERT INTO policy_doc (title, content, source_url, category, is_active)
SELECT '差旅住宿标准',
'出差住宿标准：一线城市（北上广深）单晚不超过 600 元，其他城市不超过 450 元；超标准部分需事前审批。交通：高铁二等座、飞机经济舱；市内交通实报实销，单次超过 200 元需说明。差旅补贴：按出差地每天 100 元标准发放，与住宿发票分开报销。',
NULL, 'travel', true
WHERE NOT EXISTS (SELECT 1 FROM policy_doc WHERE title = '差旅住宿标准');

INSERT INTO policy_doc (title, content, source_url, category, is_active)
SELECT '可报销发票类型',
'可报销发票类型：增值税专用发票、增值税普通发票、电子发票、出租车发票、火车票、飞机行程单。发票抬头必须为公司全称及税号。发票须真实有效，开具日期原则上在报销日期的 90 天内。餐饮发票需附用餐事由及人员说明。',
NULL, 'invoice', true
WHERE NOT EXISTS (SELECT 1 FROM policy_doc WHERE title = '可报销发票类型');

INSERT INTO policy_doc (title, content, source_url, category, is_active)
SELECT '常见驳回原因',
'报销单常见驳回原因：1. 发票重复登记或重复报销。2. 发票抬头错误或信息不完整。3. 超标准报销且无特批说明。4. 事由描述不清，无法判断业务真实性。5. 交通、住宿类缺少行程说明。驳回后请在原单基础上重新提交，无需重复上传发票。',
NULL, 'faq', true
WHERE NOT EXISTS (SELECT 1 FROM policy_doc WHERE title = '常见驳回原因');

INSERT INTO app_config (config_key, config_value)
VALUES ('notify_webhook_url', '')
ON CONFLICT (config_key) DO NOTHING;

INSERT INTO app_config (config_key, config_value)
VALUES ('notify_webhook_secret', '')
ON CONFLICT (config_key) DO NOTHING;

INSERT INTO app_config (config_key, config_value)
VALUES ('app_base_url', '')
ON CONFLICT (config_key) DO NOTHING;

INSERT INTO app_config (config_key, config_value)
VALUES ('large_amount_threshold', '10000')
ON CONFLICT (config_key) DO NOTHING;

INSERT INTO app_config (config_key, config_value)
VALUES ('reminder_days', '3')
ON CONFLICT (config_key) DO NOTHING;
