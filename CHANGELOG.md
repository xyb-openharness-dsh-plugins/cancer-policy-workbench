# 变更记录

## 0.2.2 — 2026-11-20（装机修复）

- 修复激活失败：`INJECT` 补声明 `sessions`（Panel 渲染时 currentSession 回退路径会读 ctx.sessions，未声明触发 Cordis 守卫 → "1 entry did not activate"）。
- 修复装机链路：profile 的 file: 依赖钉着旧 tgz 时删除旧 tgz 会让 `pnpm add` ENOENT、node_modules 缺失；改为指向 0.2.2 tgz 后恢复。
- 宿主侧加载已验证：dshHomePath 数据目录已生成（cancer-policy-workbench.sqlite）；页面人眼确认待用户在 Desktop 内进行。

## 0.2.1 — 2026-11-20

- 新增「费用与报销」一级页：结构化费用记录（总额/医保/商保惠民保/慈善赠药/自付/医院/年度）、年度汇总卡、政策联动提醒（个税扣除/医疗救助/大病保险）、一键同步年度自付到档案参与匹配。
- `entry` 新增 `data_json`（migration 0004），费用记录结构化存储；私密费用不进汇总/导出/AI。
- 新增 `test/expenses.test.mjs`、探针费用断言；版本同源 0.2.1。

只增不删；每条写清“改了什么 + 为什么 + 用户可见结果”。版本号与 VERSION、package.json 三处必须一致。

## 0.2.0 — 2026-11-19

- 由社区脚手架 dsh-wb-cli 1.10.0-rc.58（eb21ace）初始化后实现政策工作台。
- 新增 28 条政策 + 12 个基金会通道 + 20 个药品示例 + 8 条地区细则；每条带来源、核对日与“以经办机构为准”。
- 新增政策匹配（分母/待确认按 0/四档/证据链）、政策检索、医保/救助/补贴/基金会/药品/商保/临床/台账/档案/设置 13 个一级页。
- 新增两套合成档案（刚确诊记录少 / 长期随访记录多）与“新建我的档案”写入 sqlite（is_demo=0）；8 类记录、私密切换、导出过滤。
- 新增 DSH 原生 AI 对话面板（customFrame 右侧 35%、25–45% 可拖、会话归属判定、草稿只填不发）与资料目录真选择器（前后端双重拒绝主目录/桌面/下载/tmp）。
- 新增临床研究四段（建档/检索/匹配/收藏）与 unified-trial-mcp 快照 106 条（相关 61 条，逐通道终态进 manifest）。
- 新增检查器：`probe-cancer-policy-m2.mjs`（13 路由/详情/概要/390）；五件家族门禁全部进 `npm run check`。
- 修复：starter 的 `check-placeholder-free` 把设计注入令牌当漏替换（LESSONS L839），本仓加家族白名单并回流 starter。
