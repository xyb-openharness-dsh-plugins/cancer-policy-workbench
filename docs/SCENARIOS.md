# 场景清单与双向映射

> 状态：设计假设 + 公开患者叙述整理；**0 访谈**。每条场景映射到页面、数据、验收；孤儿页 = 0（17 个一级页均被 P1–P13 覆盖）。

| ID | 场景（触发 → 产物） | 页面 | 数据 | 验收 |
| --- | --- | --- | --- | --- |
| S1 | 刚确诊，不知道怎么跑医保 → 先补 7 项档案；胰腺癌第 1 件先加入小胰宝社区，再按场景/办理对象看清单 | home / match | subjects + program + handling + psychSupport | 7 项未齐显示门槛；胰腺癌“先办三件”第 1 件为社区；后两件分组；卡片标办理对象与线上/线下 |
| S2 | 去外省治疗 → 备案材料与步骤 | insurance | yidi-longterm/temporary/referral | 三步顺序；地区细则 |
| S3 | 门诊放化疗 → 门慢特认定 | insurance / match | slow-malignant | 材料 5 项；认定后跨省结算 |
| S4 | 住院自付高 → 大病保险/医疗救助 | critical | critical-illness-insurance / medical-assistance-* | 三重顺序；因病致贫材料 |
| S5 | 术后功能受限 → 评残与两项补贴 | disability | disability-cert/living/nursing/assistive | 评残前置；两项可同时 |
| S6 | 长期卧床 → 长护险/护理补贴 | disability | longterm-care | 试点限定；失能 6 个月 |
| S7 | 靶向药贵 → 赠药/慈善 | funds | aid-cfchina-pap / aid-ccf-drug | 经济标准；医保与赠药不重复 |
| S8 | 儿童白血病/实体瘤 → 专项基金 | funds | aid-crcf-leukemia / aid-ay-child / aid-isun | 年龄/户籍/定点医院 |
| S9 | 罕见肿瘤 → 肿瘤相关基金会/专项 | funds | 肿瘤相关 aidPrograms | 本台只做肿瘤；非肿瘤罕见病用单独工作台 |
| S10 | 药在不在医保 → 目录/双通道 | drugs | drug-catalog / drug-dual-channel | 目录与配备分开 |
| S11 | 惠民保/医疗险二次理赔 → 材料与顺序 | commercial | commercial-huiminbao / medical-claim / critical-illness | 先医保结算；不重复报 |
| S12 | 年度汇算 → 大病医疗扣除 | commercial? / search | tax-medical-deduction | 1.5 万/8 万；本人/配偶/子女 |
| S13 | 治疗期工作保障 → 医疗期/病退 | search | employment-sick-leave / labor-capacity | 医疗期 3–24 月；病退条件 |
| S14 | 医生开了新特药/靶向药 → 查目录、双通道、赠药项目 | newdrugs | drugs + aidPrograms | 目录/项目带来源；不承诺能申请到 |
| S15 | 已在办多项 → 台账/截止日/私密 | applications | application/entry | 状态 7 种；私密过滤 |
| S16 | 换城市/回老家 → 医保关系转移 | insurance | insurance-transfer | 先参保后转移；年限累计 |
| S17 | 家庭账户余额 → 家庭共济 | insurance | insurance-family | 绑定与支付范围 |
| S18 | 照护压力/情绪 → 心理支持与病友组织 | funds / profile | aid-mental + mind 记录 | 私密；转介不诊断 |
| S19 | 不知道自己参保地该去哪个官网 → 城市入口与关键词 | regions | regionHubs + insuranceRules | 9 hub；点开官方入口；设为参保地才改档案 |
| S20 | 确诊后想找同病种病友 → 小胰宝/熊猫/086/四叶草/肺腾/妍康 | communities | patientCommunities | 6 个社区；按癌种筛选；小胰宝优先 |
| S21 | 焦虑/失眠或家属面对临终与丧亲 → 小馨宝心理社区/热线/安宁/哀伤 | psych | psychSupport | 6 类 14 条；小馨宝（小胰宝姊妹）；危机提示 12356/120/110 |
| S22 | 出院结算后想知道“到底自付多少、还能申请什么” → 结构化费用汇总与政策联动 | expenses | entry.data_json | 年度汇总卡；≥1.5 万提示个税；≥2 万提示救助；可同步 annualSelfPay |

## 覆盖检查

- 14 个一级页均至少被一条场景经过：home(S1)、match(S1/S3)、search(S12/S13)、regions(S19)、insurance(S2/S3/S16/S17)、critical(S4)、disability(S5/S6)、funds(S7/S8/S9/S18)、communities(S20)、psych(S21)、drugs(S10)、expenses(S22)、commercial(S11)、newdrugs(S14)、applications(S15)、profile(S18)、settings(全局)。
- 暂缓/未实现：代记与授权（P0 未做）、跨省通办线上办理直连（只给入口）、政策变更订阅（未做）、多语言（未做）。
- 空壳页：0；每个一级页有真实数据与空态。
