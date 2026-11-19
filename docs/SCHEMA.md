# 数据主体—关系—表

稳定 ID 与约束以 `schema/0001_initial.sql` 为准（sha256 见 `schema/freeze-contract.md`）。派生值不落库。

| 实体 | 稳定 ID | 主体/外键 | 核心字段 | 约束/索引 | 来源 | 生命周期 |
| --- | --- | --- | --- | --- | --- | --- |
| subjects | profile_key | — | name/tag/headline/meta/action_plan/is_demo/created_on | is_demo ∈ {0,1} | 用户新建或演示 | 不删；demo 不可覆盖 |
| subject_fact | (profile_key,fact_key) | subjects.profile_key | fact_value/source_note/confirmed | UNIQUE；空值跳过 | 用户填写 | 修改覆盖，保留来源 |
| program | program_key | — | target_type(policy/aid)/title/category/level/authority/funder/aid_kind/region_scope/cancer_scope/summary/why/eligibility_json/materials_json/steps_json/amount_text/deadline_text/source_*/tags/handling_json | target_type CHECK | 公开文件整理 | 可随政策更新重播 |
| drug | drug_key | — | generic_name/brand_name/catalog/cancer_scope/indication/pay_note/pap_text/source_url | — | 国家目录/说明书/基金会 | 年度更新 |
| insurance_rule | rule_key | — | region/category/title/summary/detail/source_url | — | 地方公开指南 | 随地方文件更新 |
| application | id | subjects.profile_key | target_key/target_type/title/status/started_on/due_on/note/is_private | status 7 种；target_type CHECK | 用户台账 | 可更新状态；不物理删 |
| entry | id | subjects.profile_key | kind/entry_date/title/text/source_note/is_private | kind 8 类 CHECK | 用户记录 | 可私密切换 |
| saved | (profile_key,kind,saved_key) | subjects.profile_key | state/saved_on | PK 三元组 | 用户收藏 | 可取消 |
| app_setting | setting_key | — | setting_value(JSON) | PK | 播种/设置 | 覆盖写 |
| schema_migrations | migration | — | sha256/applied_at | PK | 迁移器 | 只增 |

## 关系

```
subjects 1—N subject_fact
subjects 1—N application
subjects 1—N entry
subjects 1—N saved
program (policy/aid) 被 application.target_key 引用（逻辑引用，不设 FK，便于政策库重播）
```

## 读模型

`dsh/readmodels.js:readBootstrap` 把行还原成 `prototypes/v0.2/demo-data.js` 同形状：
`{meta,factDefs,categories,policies,aidPrograms,drugs,insuranceRules,trials,profiles,order,currentProfile,settings}`。
匹配 pct/分层/到期天数在 `prototypes/v0.2/app.js` 与测试中计算，不落库。

## 禁止列

`diagnosis`、`risk_level`、`activity_score`、`eligibility_score`、`match_pct` 等派生判定列。`check-schema-words` 断言。
