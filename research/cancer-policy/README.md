# 临床研究快照（待 M4 采集）

本目录由 `scripts/fetch-cancer-policy-trials-2026.mjs` 生成，唯一入口 unified-trial-mcp（MCP stdio）。
采集后应包含：

- `manifest.json`：snapshotDate、recordCount、relevant、逐通道终态（SUCCESS / NO_RESULTS / FAILED / TIMEOUT / NEEDS_SETUP）、sha256；
- `trials-2026.jsonl`；
- `cancer-policy_trials_2026.sqlite`（表 `trials`）。

未采集前，界面使用 `prototypes/v0.2/demo-data.js` 中 2 条明示虚构 + 4 条真实快照抽样，并在卡头标注“原型示例”。
FAILED/TIMEOUT 不算“查过”、不计覆盖率；相关 0 ≠ 没有研究。
