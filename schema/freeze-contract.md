# Schema 冻结合同

## 0001_initial.sql

- sha256：`65eb249286ef730a3854498e6a4f541c058a9f060484be4e793876355b07ff56`
- 冻结日期：2026-11-19
- 规则：0001 冻结后**只增不改**；任何结构变更走 `0002_*.sql` 及以后。
- 迁移 ledger：`schema_migrations` 记录编号、sha256、应用时间；重复执行幂等。
- 禁止列：`diagnosis`、`risk_level`、`activity_score`、`eligibility_score`、`match_pct` 一类派生判定列。
  匹配百分数、分层、到期天数均在读取时计算（`prototypes/v0.2/app.js` 与 `dsh/readmodels.js` 同一口径）。
- 未知值：NULL，不用空串冒充；私密：`is_private` 显式。
- 排序：裸 SELECT 必须 `ORDER BY rowid` 或显式 `sort_order`。

## 变更流程

1. 新增 `schema/0002_<name>.sql`；
2. 更新本文件的哈希表与 `docs/SCHEMA.md`；
3. 跑 `npm run check`（含 `check-schema-words`）与 `npm test`；
4. 装机前跑 `node scripts/check-trial-snapshot.mjs .`（有快照时必须对账）。

## 0002_program_handling.sql

- sha256：`efbc8e068b6a2d3324a64d8bcd00b51546a5c4ad29b8e93e6f5348172fb2c4b9`
- 冻结日期：2026-11-19
- 变更：`program` 新增 `handling_json TEXT`（办理对象/线上线下入口的 UI 元数据，不参与匹配判定）。

## 0003_drug_pap.sql

- sha256：`0950004ecb85fa8c28e5a226ee191af381b87c89caf8d82e2802c5c6c926ea7e`
- 冻结日期：2026-11-19
- 变更：`drug` 新增 `pap_text TEXT`（赠药/援助项目说明，不参与匹配判定）。

## 0004_entry_expense.sql

- sha256：`5c73a205f106dc81245a8ec6c95ca83cbcc06035413c12bd1c7d84490ed03419`
- 冻结日期：2026-11-20
- 变更：`entry` 新增 `data_json TEXT`；仅 expense 类存结构化费用拆分（总额/医保/商保/慈善/自付/医院/票据号/年度），不存匹配判定列。
