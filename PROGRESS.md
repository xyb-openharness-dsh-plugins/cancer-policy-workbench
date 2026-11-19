# PROGRESS

## 当前

- 版本：v0.2.0（VERSION / package.json / lib/version.js 同源）
- 里程碑：M0–M5 完成；M6 已打包并装入 DSH Desktop profile，**待用户退出重开 Desktop 后验证**；M7/M8 草稿备好未发；M9 已回流 starter。
- 时间：夜间无人值守（2026-11-19），自动签认待晨审。

## 已完成

| 里程碑 | 交付 | 证据 |
| --- | --- | --- |
| M0 | 私有仓 `cancer-policy-workbench`；init；`config.root: dshHomePath('cancer-policy')`；文档九件 | `npm run check` exit 0；`cordis.patch.yml` |
| M1 | SPEC/DIFF-MATRIX/PATIENT-FLOW/SCENARIOS/USER-RESEARCH/INTERACTION-DESIGN/CLINICAL-DATA/DEV-REQUIREMENTS | `docs/`；0 访谈/0 临床审核如实记录 |
| M2 | `prototypes/v0.2` 七件；17 一级页（含地区政策入口、病友社区、心理与安宁、费用与报销；临床研究已改为新特药/赠药）；双档案；政策概要四段；整页视图 | 探针 34/34；primer 10/10 |
| M3 | `schema/0001_initial.sql` + freeze-contract | `check-schema-words` 通过；sha256 一致 |
| M4 | unified-trial-mcp 快照 106 条 / 相关 61 条（2026-11-19 用户要求临床线下线，快照留档 trimmed） | `check-trial-snapshot` 106/106；`check-trial-chain` trimmed 通过 |
| M5 | dsh/server/workbench/readmodels/demo/services；src/client.js→lib/client.js；public 定点移植；13 单测 | `npm run check`（含五件门禁）、`npm test` 20/20、`audit` 40/40 |
| M6 | tgz 182KB；装入 profile web；bundle 登记 | `check-profile` ✓；`verify-desktop-load` 等待重启 |
| M7/M8 | release/BACKLOG 草稿 | `docs/release-draft/`，未执行 |
| M9 | starter L130–L132 + 两个模板修复 + rc.59 | starter `npm run check` exit 0；`npm test` 67/67 |

## 2026-11-19 新增需求

- 匹配前置门槛：7 项档案（癌种/年龄/参保类型/参保地/就医地/当前治疗/治疗医院）未齐时，首页/匹配/临床匹配不给分数、不出卡；补齐后自动开放。验证：`node scripts/probe-profile-gate.mjs http://127.0.0.1:7799/`（dev 与原型均 exit 0）。

## 下一步

1. 用户完全退出并重开 DSH Desktop。
2. 点「AI 对话」「配置目录」「新建我的档案」三条；用 `node scripts/verify-desktop-load.mjs` 复核。
3. 实机截图替换 README 开发版截图。
4. 晨审追认 DEV-REQUIREMENTS §五 默认值与 0 访谈/0 临床审核边界。

## 阻塞

- 装机后加载与实机点击：v0.2.1 已入 profile；Desktop 本轮启动早于装机，待用户重开后验证三条点击（verify-desktop-load 已留证据）。
- 地方政策逐省核对、基金会当前项目清单、惠民保逐产品条款：需人工/后续研究与授权。
- M7 tag/Release、M8 PR：未授权，冻结为草稿。
