# 开发计划（M0–M9）

时间盒：23:00 开工 → 08:00 收尾；无人值守，不提问、不停等。额度/鉴权错误同一处最多重试 2 次；网络抖动换路径不计入。

| 里程碑 | 计划 | 交付 | 状态 |
| --- | --- | --- | --- |
| M0 骨架 | 建私有仓、init、config.root、文档九件、基线 check | 仓 + docs + `npm run check` | 完成（待晨审） |
| M1 调研/SPEC | 官方政策核对（医保/救助/残疾/基金会/商保/个税）；三路并行；DIFF-MATRIX | SPEC / USER-RESEARCH / INTERACTION-DESIGN / DIFF-MATRIX / SCENARIOS / PATIENT-FLOW | 完成（0 访谈/0 临床审核） |
| M2 原型 | v0.2 四件套 + 双档案 + primer + 整页视图 + 13 页 | `prototypes/v0.2/` | 完成 |
| M3 数据模型 | schema 0001 + freeze contract + 读模型 | `schema/` + `dsh/readmodels.js` | 完成 |
| M4 临床快照 | unified-trial-mcp 四通道；manifest/jsonl/sqlite | `research/cancer-policy/` | 待执行 |
| M5 开发版 | server/API/写入闭环/目录选择/AI 面板/public parity/tests | `dsh/`、`public/`、`src/client.js`、`test/` | 进行中 |
| M6 装机 | pack → profile → check-profile；用户自己重启 Desktop | `release/*.tgz` | 待执行 |
| M7 发布草稿 | tag/release 草稿，不实际发 | `docs/release-draft/` | 待执行 |
| M8 回填草稿 | BACKLOG 状态行草稿，不实际 PR | `docs/release-draft/BACKLOG.patch.md` | 待执行 |
| M9 回流 | LESSONS/检查器/CHANGELOG → starter；starter 自检 | starter commit | 待执行 |

## 关键路径

1. `schema/0001_initial.sql` → `dsh/demo.js` 播种 → `dsh/readmodels.js` 形状 → `prototypes/v0.2` 同形状；
2. `src/client.js` → `build-client` → `lib/client.js`；`prototypes/v0.2` → `migrate-public` → `public/`；
3. `scripts/check-*.mjs` 五件门禁 + `npm test`；
4. 装机：pack、profile、用户重启、三条点击（AI/配置目录/新建档案）。

## 风险与应对

| 风险 | 应对 |
| --- | --- |
| 政策事实出错 | 只写官方公开口径；金额标示例地区；每条带来源与核对日；不写“全国统一” |
| 临床快照通道失败 | manifest 逐通道终态；FAILED 不写零结果；四段界面标注快照日期 |
| 装机环境不可用 | 如实写“未验证”；不拿 dev server/SSH 顶替 Desktop |
| 夜间无人确认 | 自动签认 + MORNING-REVIEW 待追认清单 |
