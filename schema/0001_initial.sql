-- 小保宝 · 肿瘤患者政策工作台 — 初始 schema（0001 冻结后只增不改）
-- 设计边界：
--   1. 事实层只存“用户记录/公开政策整理”，不存 diagnosis、risk_level、eligibility_score 一类派生判定列；
--      匹配百分数在读取时算（见 dsh/readmodels.js 与 prototypes/v0.2/app.js 同一口径）。
--   2. 所有裸 SELECT 必须 ORDER BY rowid（或显式 ord），见 dsh/readmodels.js。
--   3. 未知值用 NULL，不用空串冒充；私密用 is_private 显式标记。
--   4. 演示档案 is_demo=1；新建档案必须写 is_demo=0。

CREATE TABLE IF NOT EXISTS subjects (
  profile_key TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  tag         TEXT,
  headline    TEXT,
  meta        TEXT,
  action_plan TEXT,
  is_demo     INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  created_on  TEXT NOT NULL DEFAULT (date('now')),
  updated_on  TEXT
);

CREATE TABLE IF NOT EXISTS subject_fact (
  id          INTEGER PRIMARY KEY,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  fact_key    TEXT NOT NULL,
  fact_value  TEXT,
  source_note TEXT,
  confirmed   INTEGER NOT NULL DEFAULT 1 CHECK (confirmed IN (0,1)),
  UNIQUE (profile_key, fact_key)
);

-- 政策与基金会援助共用一张表：target_type 区分 policy / aid；字段按患者要看的维度组织。
CREATE TABLE IF NOT EXISTS program (
  program_key     TEXT PRIMARY KEY,
  target_type     TEXT NOT NULL DEFAULT 'policy' CHECK (target_type IN ('policy','aid')),
  title           TEXT NOT NULL,
  category        TEXT,
  level           TEXT,
  authority       TEXT,
  funder          TEXT,
  aid_kind        TEXT,
  region_scope    TEXT,          -- JSON 数组
  cancer_scope    TEXT,          -- JSON 数组
  summary         TEXT,
  why             TEXT,
  eligibility_json TEXT,         -- JSON 数组：{fact,op,value,hard,label}
  materials_json  TEXT,          -- JSON 数组：{name,note,required}
  steps_json      TEXT,          -- JSON 数组：{title,detail}
  amount_text     TEXT,
  deadline_text   TEXT,
  source_title    TEXT,
  source_url      TEXT,
  source_kind     TEXT,
  source_verified TEXT,
  source_note     TEXT,
  tags            TEXT,          -- JSON 数组
  sort_order      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS drug (
  drug_key     TEXT PRIMARY KEY,
  generic_name TEXT NOT NULL,
  brand_name   TEXT,
  catalog      TEXT,
  cancer_scope TEXT,             -- JSON 数组
  indication   TEXT,
  pay_note     TEXT,
  source_url   TEXT,
  sort_order   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS insurance_rule (
  rule_key   TEXT PRIMARY KEY,
  region     TEXT NOT NULL,
  category   TEXT,
  title      TEXT NOT NULL,
  summary    TEXT,
  detail     TEXT,
  source_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS application (
  id          TEXT PRIMARY KEY,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  target_key  TEXT,
  target_type TEXT NOT NULL DEFAULT 'policy' CHECK (target_type IN ('policy','aid')),
  title       TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT '准备材料',
  started_on  TEXT,
  due_on      TEXT,
  note        TEXT,
  is_private  INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0,1)),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT
);

-- 患者自己的记录：8 类（申请 / 材料 / 待问 / 备注 / 费用 / 联系方式 / 时间点 / 心情）
CREATE TABLE IF NOT EXISTS entry (
  id          TEXT PRIMARY KEY,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('application','document','question','note','expense','contact','timeline','mind')),
  entry_date  TEXT,
  title       TEXT NOT NULL,
  text        TEXT,
  source_note TEXT,
  is_private  INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0,1)),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS saved (
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('policy','trial')),
  saved_key   TEXT NOT NULL,
  state       TEXT NOT NULL DEFAULT '收藏',
  saved_on    TEXT NOT NULL DEFAULT (date('now')),
  PRIMARY KEY (profile_key, kind, saved_key)
);

CREATE TABLE IF NOT EXISTS app_setting (
  setting_key   TEXT PRIMARY KEY,
  setting_value TEXT
);

CREATE INDEX IF NOT EXISTS idx_program_target ON program(target_type, category, sort_order);
CREATE INDEX IF NOT EXISTS idx_application_profile ON application(profile_key, created_at);
CREATE INDEX IF NOT EXISTS idx_entry_profile ON entry(profile_key, entry_date);
CREATE INDEX IF NOT EXISTS idx_saved_profile ON saved(profile_key, kind);
