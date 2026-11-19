# 政策概要（原 36 号疾病概要的本台实例）

> 本台是政策工作台，四段内容换成语保体系，但结构、id 与验收不变：`definition / evidence / landscape / trend`。
> 数据源：`prototypes/v0.2/primer-data.js`（`window.DISEASE_PRIMER`）；渲染：`primer.js`；样式：`primer.css`。

## 四段

1. **定义**：肿瘤患者保障的四层结构（基本医保、大病保险、医疗救助、补充保障与慈善）+ 两条易混线。
2. **医学资料规范和指南情况**：不解释治疗，只列办政策要用的官方文件与材料规范（诊断/病理/病历/结算单/经济证明）。
3. **目前治疗全景概要**：确诊→住院/门诊→费用高→功能受损→长期/低收入→年度结算的保障动作表；固定出口含“不代表任何一项适合你”“需要问你的医生”，并按登记口径写“不是按病期与线序排列的治疗清单”。
4. **发展趋势**：只列已发生事实（2022 异地结算规程、2021 三重制度、2025 门慢特 10 病种、2025 长护险建制、2021 两项补贴完善、目录年度调整、2025 地方即申即享）。

## 来源与口径

- 每段至少 2 条来源，带 org/doc/version/url/kind；`kind` 只用 `fulltext / hub / registry / dataset / pdf`。
- 栏目页用 `entry:true` + note，不标 `original:true`。
- 未取得原件的不写“已取得”；地方金额只写“示例地区”。

## 验收

```bash
node scripts/probe-disease-primer.mjs --url http://127.0.0.1:8765/index.html
node scripts/probe-disease-primer.mjs --url http://127.0.0.1:8765/index.html --self-test
node scripts/check-primer-links.mjs
```

实测：P1–P9 10/10 通过；`--self-test` 3 条 FAIL（P3/P5/P8），证明闸门会红；链接结构 20/20。
