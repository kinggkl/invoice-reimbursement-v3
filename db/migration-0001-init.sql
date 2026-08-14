-- 发票报销系统 v3 Demo 初始迁移（app_17c3k815n9w）
-- 全部裸表名；4 审计列 + RLS + 4 policy 与建表同次执行

BEGIN;

-- ============ invoice 发票 ============
CREATE TABLE IF NOT EXISTS invoice (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number varchar(100) NOT NULL,
  invoice_code varchar(100),
  invoice_date timestamp(3) with time zone,
  amount numeric NOT NULL,
  tax_amount numeric,
  seller_name varchar(255),
  buyer_name varchar(255),
  category varchar(50) NOT NULL DEFAULT 'other',
  file_url text NOT NULL,
  file_type varchar(10) NOT NULL DEFAULT 'image',
  ocr_raw_text text,
  reimbursement_id uuid,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON invoice TO service_role USING (true);
CREATE POLICY "修改全部数据" ON invoice AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON invoice AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON invoice AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_invoice_number ON invoice (invoice_number);
CREATE INDEX IF NOT EXISTS idx_invoice_reimbursement_id ON invoice (reimbursement_id);
CREATE INDEX IF NOT EXISTS idx_invoice_created_at ON invoice (_created_at DESC);

-- ============ reimbursement 报销单 ============
CREATE TABLE IF NOT EXISTS reimbursement (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(255) NOT NULL,
  reason text,
  total_amount numeric NOT NULL DEFAULT 0,
  status varchar(20) NOT NULL DEFAULT 'pending',
  current_step_order integer,
  submitted_at timestamp(3) with time zone,
  finished_at timestamp(3) with time zone,
  department_id varchar(64),
  department_name varchar(255),
  applied_rule_id uuid,
  applied_rule_name varchar(255),
  approved_at timestamp(3) with time zone,
  paid_at timestamp(3) with time zone,
  resubmitted_from_id uuid,
  precheck_result jsonb,
  precheck_conclusion varchar(40),
  precheck_risk_level varchar(20),
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE reimbursement ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON reimbursement TO service_role USING (true);
CREATE POLICY "修改全部数据" ON reimbursement AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON reimbursement AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON reimbursement AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
COMMENT ON COLUMN reimbursement.precheck_result IS '@type { conclusion: string; riskLevel: string; hitRules: { ruleId: string; ruleName: string; severity: string; matchReason: string }[]; risks: { code: string; title: string; severity: string; evidence: string; suggestion: string }[]; overallAnalysis: string }';
CREATE INDEX IF NOT EXISTS idx_reimbursement_status ON reimbursement (status);
CREATE INDEX IF NOT EXISTS idx_reimbursement_department_id ON reimbursement (department_id);
CREATE INDEX IF NOT EXISTS idx_reimbursement_created_at ON reimbursement (_created_at DESC);

-- ============ reimbursement_invoice 报销单-发票关联 ============
CREATE TABLE IF NOT EXISTS reimbursement_invoice (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reimbursement_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE reimbursement_invoice ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON reimbursement_invoice TO service_role USING (true);
CREATE POLICY "修改全部数据" ON reimbursement_invoice AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON reimbursement_invoice AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON reimbursement_invoice AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_reimbursement_invoice_pair ON reimbursement_invoice (reimbursement_id, invoice_id);
CREATE INDEX IF NOT EXISTS idx_ri_reimbursement_id ON reimbursement_invoice (reimbursement_id);
CREATE INDEX IF NOT EXISTS idx_ri_invoice_id ON reimbursement_invoice (invoice_id);

-- ============ approval_step 审批步骤 ============
CREATE TABLE IF NOT EXISTS approval_step (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reimbursement_id uuid NOT NULL,
  step_order integer NOT NULL,
  approver user_profile NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'pending',
  comment text,
  acted_at timestamp(3) with time zone,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE approval_step ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON approval_step TO service_role USING (true);
CREATE POLICY "修改全部数据" ON approval_step AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON approval_step AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON approval_step AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
CREATE INDEX IF NOT EXISTS idx_approval_step_reimbursement_id ON approval_step (reimbursement_id);
CREATE INDEX IF NOT EXISTS idx_approval_step_approver ON approval_step (((approver).user_id));

-- ============ payment_record 财务处理流水 ============
CREATE TABLE IF NOT EXISTS payment_record (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reimbursement_id uuid NOT NULL,
  action varchar(20) NOT NULL,
  operator user_profile NOT NULL,
  comment text,
  payment_method varchar(50),
  payment_ref varchar(100),
  acted_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE payment_record ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON payment_record TO service_role USING (true);
CREATE POLICY "修改全部数据" ON payment_record AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON payment_record AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON payment_record AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
CREATE INDEX IF NOT EXISTS idx_payment_record_reimbursement_id ON payment_record (reimbursement_id);

-- ============ approval_rule 审批规则 ============
CREATE TABLE IF NOT EXISTS approval_rule (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  priority integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  is_fallback boolean NOT NULL DEFAULT false,
  min_amount numeric,
  max_amount numeric,
  categories jsonb,
  department_ids jsonb,
  approver_chain jsonb NOT NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE approval_rule ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON approval_rule TO service_role USING (true);
CREATE POLICY "修改全部数据" ON approval_rule AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON approval_rule AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON approval_rule AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
COMMENT ON COLUMN approval_rule.categories IS '@type string[]';
COMMENT ON COLUMN approval_rule.department_ids IS '@type string[]';
COMMENT ON COLUMN approval_rule.approver_chain IS '@type { type: "dept_leader" | "user"; userId?: string; name?: string }[]';
CREATE UNIQUE INDEX IF NOT EXISTS uk_approval_rule_priority ON approval_rule (priority);
CREATE INDEX IF NOT EXISTS idx_approval_rule_active ON approval_rule (is_active);

-- ============ department_config 部门配置 ============
CREATE TABLE IF NOT EXISTS department_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id varchar(64) NOT NULL,
  open_department_id varchar(128),
  department_name varchar(255) NOT NULL,
  leader user_profile NOT NULL,
  parent_department_id varchar(64),
  is_active boolean NOT NULL DEFAULT true,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE department_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON department_config TO service_role USING (true);
CREATE POLICY "修改全部数据" ON department_config AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON department_config AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON department_config AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_department_config_department_id ON department_config (department_id);
CREATE INDEX IF NOT EXISTS idx_department_config_leader ON department_config (((leader).user_id));

-- ============ compliance_rule 合规规则 ============
CREATE TABLE IF NOT EXISTS compliance_rule (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  rule_text text NOT NULL,
  severity varchar(20) NOT NULL DEFAULT 'warn',
  strictness varchar(20) NOT NULL DEFAULT 'normal',
  is_enabled boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  categories jsonb,
  department_ids jsonb,
  min_amount numeric,
  max_amount numeric,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE compliance_rule ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON compliance_rule TO service_role USING (true);
CREATE POLICY "修改全部数据" ON compliance_rule AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON compliance_rule AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON compliance_rule AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
COMMENT ON COLUMN compliance_rule.categories IS '@type string[]';
COMMENT ON COLUMN compliance_rule.department_ids IS '@type string[]';
CREATE INDEX IF NOT EXISTS idx_compliance_rule_enabled_sort ON compliance_rule (is_enabled, sort_order);

-- ============ policy_doc 政策文档库 ============
CREATE TABLE IF NOT EXISTS policy_doc (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(255) NOT NULL,
  content text NOT NULL,
  source_url text,
  category varchar(50),
  is_active boolean NOT NULL DEFAULT true,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE policy_doc ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON policy_doc TO service_role USING (true);
CREATE POLICY "修改全部数据" ON policy_doc AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON policy_doc AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON policy_doc AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
CREATE INDEX IF NOT EXISTS idx_policy_doc_active ON policy_doc (is_active);

-- ============ app_config 应用配置 ============
CREATE TABLE IF NOT EXISTS app_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  config_key varchar(64) NOT NULL,
  config_value text NOT NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN current_setting('app.user_id', TRUE) = '' THEN NULL
      ELSE concat('(', current_setting('app.user_id', TRUE), ')')::user_profile
    END
  )
);
ALTER TABLE app_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY service_role_bypass_policy ON app_config TO service_role USING (true);
CREATE POLICY "修改全部数据" ON app_config AS PERMISSIVE FOR ALL TO authenticated USING (true);
CREATE POLICY "查看全部数据" ON app_config AS PERMISSIVE FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "修改本人数据" ON app_config AS PERMISSIVE FOR ALL TO authenticated USING (
  (current_setting('app.user_id'::text) = ANY (ARRAY[]::text[]))
  AND (current_setting('app.user_id'::text) = ((_created_by).user_id)::text)
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_app_config_key ON app_config (config_key);

COMMIT;
