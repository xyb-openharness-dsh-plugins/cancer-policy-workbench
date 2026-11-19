# 开发硬约束与可回退默认值（2026-11-19）

> 夜间无人值守模式：以下默认值由开发 Agent 采用，晨审时逐条追认或回退。每条都给出验证命令或 file:line。
> 状态词只用：通过 / 失败 / 跳过（原因）/ 待人工（缺什么）。

## 一、三条不可让步

| # | 约束 | 实现 | 验证 |
| --- | --- | --- | --- |
| 1 | 配置目录是真入口 | 顶栏「配置目录」→ `uiWorkspace.pickDirectory()`；客户端 `isForbiddenDir` + 服务端 `validateDataDir` 双重拒绝主目录/桌面/下载根/tmp/源码目录；切换写 `data-root.json`，重开仍在 | `node scripts/check-data-dir.mjs .`（通过）；`src/client.js:pickDataDir`；`dsh/workbench.js:validateDataDir` |
| 2 | 临床研究四段（2026-11-19 已按用户要求下线） | 临床页/检索/匹配/收藏与 `trialMatch` 后端已移除；历史快照 106 条留档，manifest `trimmed:true` | `node scripts/check-trial-chain.mjs .`（trimmed 分支通过）；`docs/CLINICAL-DATA.md` §4 |
| 3 | 新建患者落 sqlite | 顶栏/档案页「新建我的档案」→ `POST /api/subjects` → `INSERT INTO subjects(..., is_demo=0)`；8 类记录走 API；刷新仍在 | `node scripts/check-patient-create.mjs .`（通过）；`test/write-api.test.mjs` |

## 二、默认值与回退

> 2026-11-19 用户补充：匹配结果必须分组并标办理对象；`program.handling_json` 存 target/mode/community/online/offline；上海可社区办条目单独标记。

> 2026-11-19 用户补充：匹配必须晚于档案维护。`REQUIRED_FACTS = cancerType/age/insurance/region/residence/treatment/hospital`；未齐时 `policyCard`/`trialCard` 走 browse 模式，`renderMatch`/`renderHome` 直接显示门槛，不给分数。验证：`node scripts/probe-profile-gate.mjs <url>`（不齐=锁、补齐=开放）。

| 项 | 采用默认 | 依据 | 回退方式 |
| --- | --- | --- | --- |
| 品牌名 | 小保宝（占位） | 家族命名习惯；非正式品牌 | 改 `demo-data.js:meta.title`、`src/client.js:META`、`package.json:description` 三处 |
| 服务对象 | 肿瘤患者本人 + 家属照护者 | BRIEF 配置 | 改 `docs/SPEC.md` 用户段 |
| 病程覆盖 | 跨癌种，示例聚焦胰腺癌/肺癌/乳腺癌/儿童肿瘤/罕见肿瘤 | 政策差异按癌种/地区表达 | 增加 `cancerScope` 条目与地区细则 |
| 数据形态 | 本机 sqlite；无云、无 MinerU | 政策条目无需解析病历 | 后续可加文档导入，但不进本期 |
| 临床研究 | 2026-11-19 用户要求下线，改为新特药/赠药 | 用户明确改范围；历史快照 106 条留档 | 恢复时按 35 号四段重建；当前 manifest `trimmed:true` |
| AI | 只接原生会话，草稿不自动发送 | 家族九条契约 | 无宿主时显示演示面板 |
| 布局 | customFrame，业务左/会话右 35%（25–45%） | 家族基线 | `lib/layout.js` 单点修改 |
| 数据目录初始 | `dshHomePath('cancer-policy')` | `cordis.patch.yml` | 顶栏配置目录切换 |
| 医疗/政策口径 | 公开文件整理，非官方认定；0 访谈、0 临床审核 | 夜间无人值守 | 晨审补访谈/审核后再改文案 |

## 三、数据层

- 迁移只增不改：`schema/0001_initial.sql` 冻结后只加 `0002+`；`schema/freeze-contract.md` 记 sha256。
- 裸 SELECT 必须 `ORDER BY rowid` 或显式 `sort_order`；未知用 NULL，不用空串。
- 不落派生判定：匹配 pct、分层、到期天数读时算。
- 演示唯一源：`prototypes/v0.2/demo-data.js`；sqlite 由 `dsh/demo.js` 用 vm 读取同一文件播种。
- 私密：`is_private` 显式；导出、AI 上下文、摘要预览三出口共用过滤。

## 四、前端

- 字号 12.5–15px，行高 1.6–1.7；页脚贴底；三档断点 1180/900/600；390 宽 `scrollWidth === 390`。
- 令牌只在 `:root`；组件不写死十六进制（`check-public-tokens` / 人工核对）。
- 无判读列、无“疗效/预后/适合你”话术；政策页固定“不是资格认定”。
- 外部链接走 `data-external` → `openExternal` → `postMessage` 兜底。

## 五、工程

- 改包必升版：`VERSION` 唯一手写，`package.json` / `lib/version.js` / 页面占位派生。
- `npm run check` 必须 exit 0；`npm test` 必须全过；`npm run audit` 记录 fail/warn 并逐条回应。
- `public/` 只能由 `scripts/migrate-public.mjs` 生成；`lib/client.js` 只能由 `build-client.mjs` 生成。
- 装机只认本机 DSH Desktop profile；未观察到的状态写“未验证”。

## 六、已知偏离与原因

| 偏离 | 原因 | 追认 |
| --- | --- | --- |
| `check-placeholder-free.mjs` 增加家族注入面白名单（`__API_BASE__` 等 6 个） | starter 下发的脚本把设计注入令牌当漏替换，与 `check-public-tokens` 自相矛盾（LESSONS L839 已记录但模板未落地）；白名单外 `__NAME__` 仍报红，`--self-test` 仍红 | 待晨审；已回流 starter |
| 政策条目金额/比例多为“示例地区” | 全国不统一，无法给单一数值；写死会误导 | 待晨审；后续按用户参保地补 |
| 临床线下线、快照留档 | 用户要求改为新特药/赠药；快照保留为 trimmed 证据，不展示 | 待晨审；见 docs/CLINICAL-DATA.md §4 |

## 七、M9 回流（2026-11-20，错误来源均已实测）

| # | 新坑 | 来源 | 规则/检查 |
| --- | --- | --- | --- |
| 1 | CloudBase 默认域名强制 attachment / 首访中间页；对象元数据改 inline 无效 | demo 发布实测：curl 200 但浏览器下载/中间页（`*.webapps.tcloudbase.com`、`*.tcloudbaseapp.com`） | 对外 demo 走 `tcb app deploy` + 首访中间页，或自定义域名 + 有效证书；发布前用无头浏览器断言 h1（starter docs/41-DEMO-PUBLISHING.md） |
| 2 | 新增一级页六处不同步 → render map 漏键，逐路由探针假绿 | 「费用与报销」页 render map 漏 `expenses`，`check-probe-coverage` 与 h1 断言全绿 | `scripts/check-route-map.mjs .` 断言 NAV/ROUTES/VIEW_META/render map 同键 + probe 覆盖；逐路由探针补页面专属 selector 断言 |
| 3 | 集合类测试写死精确总数，数据增补即连环红 | `test/handling` `>=40`、`test/psych-support` `>=13` 先后失效 | 集合断言用 `>= N` + 必须存在的关键项；精确计数仅用于防多/防漏 |
| 4 | 结构化记录不要另建表/另存判定列 | 费用记录用 `entry.data_json`（migration 0004），匹配派生值仍读时算 | `schema/freeze-contract.md` 0004；私密费用不进汇总/导出/AI |
| 5 | 临时验证用的自定义域名路由要清理 | `yyj.xiaoyibao.com.cn/cancer-policy-demo` 验证后已 `tcb routes delete --yes` | 演示发布后检查 `tcb routes list`，不留死路由 |
| 6 | profile 的 file: 依赖钉旧 tgz；删旧 tgz → `pnpm add` ENOENT、node_modules 缺失 | 0.2.2 重装实测：工作台从 Desktop 消失（用户报告"没有安装成功"） | 重装顺序：打新 tgz → 改 dep → `pnpm install`；判据落到 `node_modules/<pkg>/package.json` version（starter docs/41） |
| 7 | 客户端 INJECT 缺 `sessions` → 激活失败（无归属行，只有恢复循环反复 loading） | 0.2.2 修复实测：INJECT 补 sessions 后宿主侧加载成功（sqlite 已生成） | `scripts/check-inject.mjs .` 断言"读 ctx.sessions 必须声明"；家族基线 `['desktopWorkbenches','sessions']`（L137） |
