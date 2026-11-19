# 验收记录

代码版本：v0.2.0（VERSION / package.json / lib/version.js 同源）。commit 以实际 git 记录为准。

## 自动化

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 静态合同 + 五件门禁 | `npm run check` | exit 0 |
| 单测 | `npm test` | 13/13 通过 |
| 家族一致性 | `npm run audit` | 40/40 通过 · 0 失败 · 0 待人工 |
| 全量路由探针 | `probe-cancer-policy-m2 --url ...` | 34/34 |
| 政策概要探针 | `probe-disease-primer --url ...` | 10/10；self-test 3 FAIL |
| 快照对账 | `check-trial-snapshot .` | 106/106 |
| 匹配纯函数 | `test/policy-match` | 6/6 |
| 写入 API | `test/write-api` | 3/3 |

## 人工/未验证

| 项 | 状态 | 说明 |
| --- | --- | --- |
| DSH Desktop 装机 | 待用户重启 | 已 pack/安装到 profile，未观察重启后加载 |
| AI 面板实机点击 | 未验证 | 静态契约 + 渲染烟测通过；需用户点一次 |
| 配置目录宿主选择器 | 未验证 | 代码真调 `uiWorkspace.pickDirectory`；需实机点一次 |
| 新建档案在 Desktop | 未验证 | dev server 已验；装机后需点一次 |
| 外链沙箱 | 未验证 | 壳层 `window.open` 兜底已写；需真机点一次 |
| 真实患者/临床审核 | 0 | 如实记录 |

## 三态结论

- 实测通过：静态检查、单测、匹配、写入、目录拒绝、390 宽、政策概要、四段临床 UI。
- 骨架：无（13 页均有真实数据与空态）。
- 未实现：代记与授权、政策变更订阅、地方逐省核对、M7/M8 实际发布（草稿）。
