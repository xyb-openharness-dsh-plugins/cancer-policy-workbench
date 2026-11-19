# 里程碑证据

> 每条结论可回指命令输出；没跑过的不写通过。证据文件：`/tmp/final-check.log`、`/tmp/final-test.log`、`/tmp/final-audit.log`、`/tmp/probe-dev.log`、`/tmp/probe-proto.log`、`/tmp/primer.log`（临时路径，关键数字已抄录）。

## M0 骨架

- 交付：私有仓 `xyb-openharness-dsh-plugins/cancer-policy-workbench`；init 257 文件；config.root 已接。
- 验证：`npm run check` exit 0。
- 未验证：无。

## M1 调研/SPEC

- 交付：SPEC、DIFF-MATRIX、DEV-PLAN、PATIENT-FLOW、SCENARIOS、USER-RESEARCH、INTERACTION-DESIGN、CLINICAL-DATA、DEV-REQUIREMENTS-2026-11-19。
- 证据：官方来源逐条带 URL/核对日；0 访谈、0 临床审核已标注。
- 未验证：地方逐省细则、基金会当前项目清单。

## M2 原型

- 交付：`prototypes/v0.2/` 七件；17 路由（含 regions / communities / psych / expenses）；双档案 A/B；政策概要四段；整页详情。
- 验证：
  - `probe-cancer-policy-m2 --url http://127.0.0.1:8765/index.html` → 44/44（含地区政策入口、病友社区、心理与安宁、费用与报销）。
  - `probe-disease-primer --url ...` → 10/10；`--self-test` → 3 FAIL（P3/P5/P8），闸门会红。
  - 390 宽：`scrollWidth=clientWidth=390`。
- 未验证：用户逐页确认；品牌名占位。

## M3 数据模型

- 交付：`schema/0001_initial.sql`（subjects/subject_fact/program/drug/insurance_rule/application/entry/saved/app_setting）；`freeze-contract.md`。
- 验证：`check-schema-words` 通过（sha256 65eb249…）；无判读列；`check-trial-snapshot` 106/106。
- 未验证：无。

## M4 临床快照

- 命令：`node scripts/fetch-cancer-policy-trials-2026.mjs`
- 结果：106 条（合并前 108）· 相关 61 条 · bySource `{chinadrugtrials:6, xyb_chinadrugtrials_archive:100}`。
- 通道终态：chinadrugtrials DENIED；xyb archive SUCCESS；chictr_online NEEDS_SETUP；chictr_pancreatic_archive NEEDS_SETUP；ctv NO_RESULTS；ictrp FAILED。
- 验证：`check-trial-snapshot` PASS（records=106/106，sourceStatuses=36）。
- 未验证：非全库；相关 0 不代表没有研究。

## M5 开发版

- 交付：`dsh/index.js/server.js/workbench.js/readmodels.js/demo.js/store.js/services.js/paths.js`；`src/client.js→lib/client.js`；`public/` 七件；`scripts/dev-server.mjs`；`test/` 3 文件。
- 验证：
  - `npm run check` exit 0（含五件门禁、AI 面板契约、public 令牌、占位符、文案红线）。
  - `npm test` 25/25（pack 4 + 匹配 6 + 写入 3）。
  - `npm run audit` 40/40 · 0 失败 · 0 待人工。
  - HTTP 实测：`POST /api/subjects` → profileKey；`entries/applications/privacy/saved` 同形回读；`/api/data-dir` 拒绝 home/Downloads/tmp、接受专用目录。
  - 浏览器实测：dev 新建档案 → reload 后 profileKey/记录仍在，`isDemo=false`。
- 未验证：宿主形态真实会话（需装进 Desktop）。

## M6 装机

- 命令：`npm pack`（182.2kB，36 files；sha256 426cdac3…）；`pnpm add -w <tgz>`；profile `dsh.profile.bundles` 追加本包。
- 验证：
  - `check-install.mjs` 判定目标 `/Users/.../dsh-desktop/harness/profiles/web`。
  - `check-profile.mjs`：`✓ @xyb-community/cancer-policy-workbench 0.2.0 1/3 public/ ✓ ✓`。
  - `smoke-activate` 对**已安装副本** PASS。
  - `verify-desktop-load`：本轮启动早于装机 → 需用户重开；`dshHomePath` 数据目录未生成。
- 未验证：重启后页面加载、AI 面板、配置目录、新建档案三条实机点击。

## M7/M8（2026-11-20 执行）

- M7：tag `v0.2.1` + Release https://github.com/xyb-openharness-dsh-plugins/cancer-policy-workbench/releases/tag/v0.2.1（附 tgz，sha256 426cdac3…）；push main 前 `npm run release:check` exit 0。
- M8：BACKLOG 回填 PR https://github.com/xyb-openharness-dsh-plugins/.github/pull/88（新增跨癌种政策工具一行），已 squash 合并（mergeCommit c0ab6982）。
- 市场投稿：未做（无授权）。

## M9 回流

- starter commit `96198f2`：`templates/build-client.mjs` quoted id；`templates/check-placeholder-free.mjs` 家族白名单；LESSONS L130–L132；rc.59。
- 验证：starter `npm run check` exit 0；`npm test` 67/67。

## M9 经验收敛（2026-11-20 完成）

- starter 回流 commit：`templates/check-route-map.mjs`（新检查器）、`docs/41-DEMO-PUBLISHING.md`、LESSONS L133–L135、VERSION 1.10.0-rc.60。
- 项目回流：`scripts/check-route-map.mjs` 接入 check 链；DEV-REQUIREMENTS §七 5 条新坑（CloudBase demo attachment、六处同步、测试计数、data_json、路由清理）。
- 验证：starter `npm run check` exit 0 / `npm test` 67/67；项目 `npm run check` exit 0（含 check-route-map）/ `npm test` 25/25 / audit 40/40。
- 下一轮直接受益项：新增一级页先跑 `check-route-map`；对外 demo 发布按 docs/41 走，先用无头浏览器断言渲染。
