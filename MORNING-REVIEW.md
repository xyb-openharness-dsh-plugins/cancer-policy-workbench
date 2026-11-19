# MORNING-REVIEW（2026-11-19 夜班）

## 1. 一句话结论

M0–M5 完成并全绿；D2 独立体检发现 P0=1/P1=3，已在 D3 全部修复并复跑（首页私密出口、试验年龄假判据、条数口径、tgz 落后）；M6 已打包装入 DSH Desktop profile，**卡在“用户完全退出重开 Desktop”后的加载/三条点击验证**；M7/M8 只备草稿未执行。

## 2. 原型审查入口

- 原型：`prototypes/v0.2/index.html`（双击可开；或 `python3 -m http.server`）。
- 开发版：`npm start -- --root ~/Documents/小保宝资料` → `http://127.0.0.1:7799/`。
- 截图：`docs/screenshots/`（v0.2.0-home / match / policy-detail / primer / clinical / mobile-390 / settings）。
- 一键复核：
  ```bash
  node scripts/probe-cancer-policy-m2.mjs --url http://127.0.0.1:8765/index.html
  node scripts/probe-disease-primer.mjs --url http://127.0.0.1:8765/index.html
  node scripts/probe-disease-primer.mjs --url http://127.0.0.1:8765/index.html --self-test
  ```

## 3. 自动签认清单（全部待追认）

| 闸口 | 结论 | 证据 |
| --- | --- | --- |
| G1 需求方向 | 自动签认通过（待晨审） | SPEC/SCENARIOS/DIFF-MATRIX；0 访谈已标注 |
| G2 原型 | 自动签认通过（待晨审） | 34/34 路由；primer 10/10；390 无溢出 |
| G3 数据合同 | 自动签认通过（待晨审） | schema sha256；无判读列；13/13 单测 |
| V1 开发版 | 自动签认通过（待晨审） | check exit 0；audit 40/40 |
| V2 装机 | 自动签认通过（待晨审），加载未验证 | check-profile ✓✓；verify-desktop-load 需重启 |
| V3 业务 | **停闸（证据不足）** | AI/目录/新建档案/外链未实机点击 |

## 4. 待用户决策项（最多 3 条）

1. **品牌名**：现用“小保宝”（占位）。是否保留？
2. **政策范围**：当前 28 条国家/示例地区政策；是否要求逐省补全（工作量大，需指定优先省份）？
3. **临床研究线**：政策工作台保留跨癌种试验抽样（106 条/相关 61）；是否改为裁剪并以 manifest 证据展示？

## 5. 消耗

- 时长：约 2 小时（23:00–01:00 本地时段；以客户端可见为准）。
- token：客户端可见数据未取得；按会话统计为准。
- 外部通道：unified-trial-mcp 1 次采集成功；chinadrugtrials DENIED、ictrp FAILED、chictr_online/pacreatic archive NEEDS_SETUP 已如实入 manifest。

## 6. 未验证与异常

- M9 已完成：starter rc.60（L133–L135 + check-route-map + docs/41-DEMO-PUBLISHING），项目接入 check-route-map；详见 docs/MILESTONE-EVIDENCE.md「M9」与 docs/DEV-REQUIREMENTS-2026-11-19.md §七。

- 2026-11-19 用户改范围：临床研究一级页已下线，改为「新特药/赠药」；历史快照 106 条留档 trimmed，不展示。

- **Desktop 重启后加载**：未验证（`verify-desktop-load` 明示“本轮启动早于装机”）。
- **AI 面板实机点击**：未验证；静态契约 10 项 + 渲染烟测通过，不等于真机可用。
- **配置目录宿主选择器**：未验证；代码真调 `uiWorkspace.pickDirectory`，服务端拒绝口径已实测。
- **新建档案在 Desktop**：未验证；dev server 已验落库与刷新持久化。
- **外链沙箱**：未验证；壳层已实现 `window.open` → `postMessage` 兜底。
- **地方政策逐省**：未核对；金额/比例只写示例地区。
- **基金会当前项目**：未逐项抓取；以官网为准。
- **0 患者访谈 / 0 临床审核**：如实记录，不冒充。
- 异常：starter `templates/build-client.mjs` 包名未 JSON.stringify、`check-placeholder-free` 与注入面矛盾；已修并回流（L130–L132，rc.59）。
- D2/D3：独立体检报告 `docs/INSPECTOR-REPORT-2026-11-19.md`；P0 清零、P1 三条已修；最终 tgz sha256 `d080d4271ff2dcbc97f9072c24db0fee87496565fe0e2db6e2c5a7d7d8c1c3c7`。
- 说明：夜间 `/claim` 机器人未使用（政策工作台为新仓、非病种池；未向他人仓库写操作）。
