/* 小保宝 · 肿瘤患者政策工作台 — 演示与种子数据（唯一源）
 *
 * 口径（三条）：
 *   1. 政策条目是公开信息的结构化整理，不是官方认定；每条带 authority / source / verified。
 *   2. 金额、比例、时限只写国家或示例地区的公开口径；具体以参保地/经办机构最新答复为准。
 *   3. 两套合成档案（A 刚确诊记录少 / B 长期随访记录多）只用于演示，不冒充真实病历；
 *      新建档案写入 is_demo=0，与本文件的 demo 数据分开。
 *
 * 这个文件同时被三种形态读取：
 *   - prototypes/v0.2/index.html 与 public/index.html：<script> 直接挂 window.DEMO_DATA；
 *   - dsh/demo.js：用 vm 在沙箱里执行，取 globalThis.DEMO_DATA 播种 sqlite；
 *   - 测试：require/import 时挂 globalThis.DEMO_DATA。
 */
(function () {
  'use strict'

  const FACT_DEFS = [
    { key: 'cancerType', label: '癌种', type: 'select', options: ['胰腺癌', '肺癌', '乳腺癌', '结直肠癌', '胃癌', '肝癌', '食管癌', '淋巴瘤', '白血病', '儿童肿瘤', '罕见肿瘤', '其他'] },
    { key: 'region', label: '参保地', type: 'select', options: ['北京', '上海', '广东', '浙江', '江苏', '山东', '河南', '四川', '湖北', '湖南', '河北', '福建', '安徽', '辽宁', '陕西', '山西', '其他'] },
    { key: 'hospital', label: '治疗医院', type: 'text' },
    { key: 'insurance', label: '参保类型', type: 'select', options: ['职工医保', '城乡居民医保', '未参保', '不清楚'] },
    { key: 'age', label: '年龄', type: 'number' },
    { key: 'disability', label: '残疾等级', type: 'select', options: ['无', '一级', '二级', '三级', '四级', '未评定'] },
    { key: 'income', label: '家庭经济状况', type: 'select', options: ['低保', '特困', '低保边缘', '低收入', '一般', '不愿透露'] },
    { key: 'hukou', label: '户籍', type: 'select', options: ['本地户籍', '外地户籍', '不清楚'] },
    { key: 'treatment', label: '当前治疗', type: 'select', options: ['住院治疗', '门诊放化疗', '靶向/免疫治疗', '康复随访', '安宁疗护'] },
    { key: 'residence', label: '就医地', type: 'select', options: ['本地', '异地长期居住', '异地转诊', '异地临时就医'] },
    { key: 'commercial', label: '商业医疗险', type: 'select', options: ['有', '无', '不清楚'] },
    { key: 'huiminbao', label: '城市惠民保', type: 'select', options: ['有', '无', '不清楚'] },
    { key: 'employment', label: '工作状态', type: 'select', options: ['在职', '病假中', '离职', '病退/退休', '学生'] },
    { key: 'functionLimitation', label: '肿瘤相关功能障碍', type: 'select', options: ['有', '无', '不清楚'] },
    { key: 'pensionYears', label: '养老保险缴费年限', type: 'number' },
    { key: 'annualSelfPay', label: '年度政策内自付（万元）', type: 'number' },
  ]

  const CATEGORIES = [
    { key: 'insurance', label: '医保与异地就医', short: '医保', tone: 'action', desc: '备案、直接结算、门诊慢特病、医保关系' },
    { key: 'critical', label: '大病保险与医疗救助', short: '救助', tone: 'danger', desc: '大病保险、医疗救助、三重保障衔接' },
    { key: 'disability', label: '残疾与护理补贴', short: '补贴', tone: 'warn', desc: '残疾人证、两项补贴、辅具、长护险' },
    { key: 'fund', label: '基金会与慈善援助', short: '援助', tone: 'ok', desc: '赠药、治疗费、儿童专项、罕见病专项' },
    { key: 'drug', label: '医保目录与药品', short: '药品', tone: 'action', desc: '目录查询、国谈药、双通道、单行支付' },
    { key: 'commercial', label: '商保与惠民保', short: '商保', tone: 'soft', desc: '惠民保、医疗险二次理赔、重疾险' },
    { key: 'tax', label: '个税与就业', short: '税/就业', tone: 'soft', desc: '大病医疗扣除、医疗期、病退' },
  ]

  /* ---------------- 政府政策（国家口径 + 示例地区细则） ---------------- */
  const POLICIES = [
    {
      key: 'yidi-longterm', title: '跨省异地长期居住人员备案', category: 'insurance', level: '国家',
      authority: '国家医保局、财政部', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '长期在参保省以外居住、安置或工作的人员，先备案，再在就医地联网定点机构持医保码/社保卡直接结算。备案后通常按参保地本地就医标准报销，不因异地而降低。',
      why: '异地治疗最怕“先垫全款再回参保地报”。长期居住备案是让住院和门诊直接结算的前置动作。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医疗保险' },
        { fact: 'residence', op: 'in', value: ['异地长期居住', '异地转诊', '异地临时就医'], hard: true, label: '有跨省就医情形' },
      ],
      materials: [
        { name: '医保电子凭证 / 社保卡 / 身份证件', note: '本人办理，线上一般免提交实体材料', required: true },
        { name: '居住证或个人承诺书', note: '异地长期居住人员；部分地区支持承诺制', required: true },
        { name: '户口簿（首页 + 本人页）', note: '异地安置退休人员', required: false },
        { name: '单位派出凭证或异地劳动合同', note: '常驻异地工作人员', required: false },
      ],
      steps: [
        { title: '选备案类型', detail: '国家医保服务平台 APP / 异地就医备案小程序 → 跨省异地就医备案 → 选择“异地长期居住人员”。' },
        { title: '提交材料', detail: '按提示上传居住证或签署个人承诺书；部分地区人工审核 2 个工作日内办结。' },
        { title: '选定点', detail: '在“异地联网定点医药机构”查询就医地医院/药店，确认已开通需要的病种。' },
        { title: '持码就医', detail: '挂号、住院登记、结算时出示医保电子凭证或社保卡，按“就医地目录、参保地政策”直接结算。' },
      ],
      amount: '报销比例按参保地本地就医标准执行；起付线、封顶线、目录按参保地政策。',
      deadline: '备案长期有效；参保地可设变更/取消时限，原则上不超过 6 个月。',
      source: { title: '国家医保局：跨省异地就医直接结算经办规程', url: 'https://www.nhsa.gov.cn/art/2022/7/26/art_104_8629.html', kind: 'document', verified: '2026-11-19', note: '国家层面口径；具体材料与时限以参保地为准。' },
      tags: ['异地就医', '备案', '直接结算'],
    },
    {
      key: 'yidi-temporary', title: '跨省临时外出就医人员备案', category: 'insurance', level: '国家',
      authority: '国家医保局、财政部', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '因转诊、急诊抢救或其他临时原因跨省就医，可办临时外出备案。多数地区实行承诺制、线上即时办结；报销比例通常比本地就医降低，降幅按参保地规定。',
      why: '突发加重、临时去外省医院时，没有备案可能无法直接结算，回参保地手工报销比例还可能更低。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医疗保险' },
        { fact: 'residence', op: 'in', value: ['异地临时就医', '异地转诊'], hard: true, label: '临时跨省就医' },
      ],
      materials: [
        { name: '医保电子凭证 / 社保卡', note: '线上承诺制备案通常无需其他材料', required: true },
        { name: '转诊转院证明', note: '转诊人员；急诊抢救视同转诊备案', required: false },
      ],
      steps: [
        { title: '线上备案', detail: '国家医保服务平台 APP → 异地备案 → 跨省临时外出就医人员；阅读承诺书后提交。' },
        { title: '确认生效', detail: '多数地区即时生效；未生效前先联系参保地经办机构。' },
        { title: '就医结算', detail: '在联网定点机构持码结算；不能直接结算的保留发票、费用清单、出院小结回参保地手工报销。' },
      ],
      amount: '报销比例按参保地规定降低：转诊/急诊常见降 10 个百分点，其他临时外出常见降 20 个百分点（各地不同）。',
      deadline: '备案有效期原则上不少于 6 个月，有效期内可在就医地多次就诊。',
      source: { title: '国家医保局：进一步做好跨省异地就医直接结算工作', url: 'https://www.nhsa.gov.cn/art/2022/7/26/art_104_8629.html', kind: 'document', verified: '2026-11-19', note: '降幅为多地公开口径的区间，非全国统一数值。' },
      tags: ['异地就医', '临时外出', '承诺制'],
    },
    {
      key: 'yidi-referral', title: '跨省异地转诊备案', category: 'insurance', level: '国家',
      authority: '国家医保局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '经参保地具备转诊资格的医院开具转诊转院证明后办理。转诊备案的报销降幅通常小于自行外出，急诊抢救视同转诊备案。',
      why: '同样去外省治疗，有没有转诊证明，报销比例可能差 10 个百分点。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医疗保险' },
        { fact: 'residence', op: 'eq', value: '异地转诊', hard: true, label: '已办理转诊' },
      ],
      materials: [
        { name: '转诊转院证明', note: '由参保地具备资格的定点医院开具', required: true },
        { name: '医保电子凭证 / 社保卡', note: '', required: true },
      ],
      steps: [
        { title: '开转诊证明', detail: '在参保地具备转诊资格的医院办理；保留原件或电子版。' },
        { title: '办备案', detail: '线上选择“异地转诊人员”，上传转诊证明；急诊可先就医后补备案。' },
        { title: '就医结算', detail: '在就医地联网定点机构持码结算。' },
      ],
      amount: '住院支付比例常见降低 10 个百分点；具体以参保地规定为准。',
      deadline: '按参保地规定；急诊抢救应在规定时限内补办。',
      source: { title: '国家医保局异地就医备案类型说明', url: 'https://www.nhsa.gov.cn/art/2022/7/26/art_104_8629.html', kind: 'document', verified: '2026-11-19', note: '' },
      tags: ['异地就医', '转诊'],
    },
    {
      key: 'settlement-inpatient', title: '住院费用跨省直接结算', category: 'insurance', level: '国家',
      authority: '国家医保局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '完成备案并在联网定点医院住院，出院时只需支付个人自付部分，医保基金支付部分由医院与医保经办机构结算。执行“就医地目录、参保地政策”。',
      why: '避免先垫几万元再回参保地报销；出院结算单是后续商保、医疗救助、基金会申请的核心材料。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医疗保险' },
        { fact: 'residence', op: 'in', value: ['异地长期居住', '异地转诊', '异地临时就医', '本地'], hard: true, label: '在联网定点医院住院' },
      ],
      materials: [
        { name: '医保电子凭证 / 社保卡', note: '住院登记与结算都要用', required: true },
        { name: '住院押金', note: '按医院要求；结算时多退少补', required: false },
      ],
      steps: [
        { title: '入院登记', detail: '出示医保凭证，说明已备案；确认医院为跨省联网定点。' },
        { title: '治疗', detail: '使用目录内药品/耗材可报销；自费项目医院应提前告知并签字。' },
        { title: '出院结算', detail: '拿到医保结算单、发票、费用总清单、出院小结——四样都保留。' },
      ],
      amount: '基金支付比例按参保地政策；目录按就医地。',
      deadline: '出院时即时结算；未能直接结算的，按参保地规定时限手工报销。',
      source: { title: '国家医保局：跨省异地就医直接结算', url: 'https://www.nhsa.gov.cn/col/col104/index.html', kind: 'hub', verified: '2026-11-19', note: '栏目入口。' },
      tags: ['住院', '直接结算', '结算单'],
    },
    {
      key: 'settlement-outpatient-slow', title: '门诊慢特病跨省直接结算（10 个病种）', category: 'insurance', level: '国家',
      authority: '国家医保局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '恶性肿瘤门诊放化疗已纳入全国跨省直接结算病种范围（共 10 种）。需要先取得参保地门诊慢特病待遇资格，再办异地备案，并选择已开通该病种的定点机构。',
      why: '门诊放化疗、靶向药长期开药，如果不走门慢特，按普通门诊报销会少很多。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医疗保险' },
        { fact: 'treatment', op: 'in', value: ['门诊放化疗', '靶向/免疫治疗'], hard: false, label: '门诊抗肿瘤治疗' },
        { fact: 'residence', op: 'in', value: ['异地长期居住', '异地转诊', '异地临时就医'], hard: true, label: '跨省就医' },
      ],
      materials: [
        { name: '门诊慢特病待遇认定结果', note: '参保地认定通过后才有资格', required: true },
        { name: '异地就医备案', note: '长期居住或临时外出备案', required: true },
        { name: '医保电子凭证 / 社保卡', note: '', required: true },
      ],
      steps: [
        { title: '先认定', detail: '按参保地要求申请恶性肿瘤门诊慢特病待遇认定（见下一条）。' },
        { title: '再备案', detail: '办理跨省异地就医备案。' },
        { title: '查定点', detail: '国家医保服务平台 APP → 异地联网定点医药机构 → 筛选“门诊慢特病”，确认医院开通“恶性肿瘤门诊放化疗”。' },
        { title: '持码结算', detail: '挂号时说明门慢特病种，按病种结算。' },
      ],
      amount: '按参保地门诊慢特病待遇执行；就医地目录。',
      deadline: '认定与备案均有效期内。',
      source: { title: '国家医保局：10 种门诊慢特病可跨省直接结算', url: 'https://www.nhsa.gov.cn/art/2025/7/19/art_14_17329.html', kind: 'document', verified: '2026-11-19', note: '病种范围以国家医保局最新公布为准。' },
      tags: ['门诊慢特病', '跨省', '放化疗'],
    },
    {
      key: 'slow-malignant', title: '恶性肿瘤门诊慢特病待遇认定', category: 'insurance', level: '国家（地方经办）',
      authority: '各统筹地区医保局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '把恶性肿瘤门诊治疗/放化疗认定为门诊慢特病，之后的门诊费用按门慢特政策报销，通常比普通门诊起付线低、比例高。材料以诊断证明、病历、检查化验和放化疗/靶向方案为主。',
      why: '这是门诊治疗费用能不能按高比例报销的分水岭；很多患者不知道要单独申请。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医疗保险' },
        { fact: 'cancerType', op: 'notIn', value: ['其他'], hard: false, label: '有恶性肿瘤诊断' },
      ],
      materials: [
        { name: '门诊慢特病病种待遇认定申请表', note: '参保地模板；部分医院医保办可代收', required: true },
        { name: '二级及以上医院诊断证明', note: '加盖医院公章/诊断证明专用章', required: true },
        { name: '门诊或住院病历', note: '出院小结、病案首页或门诊病历', required: true },
        { name: '病理/影像/化验报告', note: '与申报病种相关', required: true },
        { name: '放化疗、内分泌或靶向治疗方案', note: '申请“恶性肿瘤门诊放化疗”时提供', required: false },
      ],
      steps: [
        { title: '备材料', detail: '按参保地清单准备；病理报告和方案是关键。' },
        { title: '提交认定', detail: '医保经办窗口、医院医保办或国家医保服务平台 APP/地方政务 APP。' },
        { title: '等待认定', detail: '多地 20 个工作日内；恶性肿瘤常“即申即享”或随时申报。' },
        { title: '开始享受', detail: '认定通过后按门慢特结算；住院期间认定的，多地从出院之日起享受。' },
      ],
      amount: '起付线与比例按参保地：示例地区居民 70%–75%、职工 80%–90%，部分地区不设起付线；以参保地文件为准。',
      deadline: '长期有效，按参保地规定复审。',
      source: { title: '国家医保局：慢特病患者就医提示', url: 'https://www.nhsa.gov.cn/art/2025/7/19/art_14_17329.html', kind: 'document', verified: '2026-11-19', note: '材料清单为多地共性口径，具体以参保地为准。' },
      tags: ['门诊慢特病', '认定', '材料'],
    },
    {
      key: 'critical-illness-insurance', title: '城乡居民大病保险', category: 'critical', level: '国家',
      authority: '国家医保局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '参加城乡居民基本医保即自动享有大病保险，不需要单独申请。一个年度内个人负担的合规医疗费用超过起付线后，由大病保险分段报销，并与基本医保“一站式”结算。',
      why: '很多家庭只知道基本医保，不知道大病保险还能再报一层；它通常不需要额外跑手续。',
      eligibility: [
        { fact: 'insurance', op: 'eq', value: '城乡居民医保', hard: true, label: '参加城乡居民基本医保' },
      ],
      materials: [
        { name: '医保电子凭证 / 社保卡', note: '一站式结算时自动识别', required: true },
        { name: '医保结算单', note: '手工报销或核对时使用', required: false },
      ],
      steps: [
        { title: '正常参保', detail: '城乡居民医保按年度缴费，断缴会影响待遇。' },
        { title: '就医结算', detail: '基本医保结算后，达到大病保险起付线的部分自动进入大病保险。' },
        { title: '核对', detail: '看结算单上的“大病保险支付”一栏；有疑问打参保地 12393。' },
      ],
      amount: '起付线与分段比例由各统筹地区确定；困难人群常见倾斜政策。',
      deadline: '按医保年度结算；手工报销按参保地时限。',
      source: { title: '国家医保局：大病保险政策', url: 'https://www.nhsa.gov.cn/col/col104/index.html', kind: 'hub', verified: '2026-11-19', note: '栏目入口；具体起付线与比例以参保地为准。' },
      tags: ['大病保险', '居民医保', '一站式'],
    },
    {
      key: 'medical-assistance-illness', title: '因病致贫重病患者医疗救助', category: 'critical', level: '国家（地方经办）',
      authority: '民政部门、医保部门', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '不属于低保/特困，但因高额医疗费用导致家庭基本生活困难的患者，可申请因病致贫重病患者认定和医疗救助。一般要求个人自付达到当地规定门槛，家庭收入、财产符合条件。',
      why: '这是“医保报完仍然付不起”的家庭最后一道制度性兜底，很多人以为只有低保才能申请。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医疗保险' },
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入', '一般'], hard: true, label: '家庭经济困难（含因病致贫）' },
        { fact: 'annualSelfPay', op: 'gte', value: 2, hard: true, label: '年度政策内自付达到当地起付线（示例 ≥2 万元）' },
        { fact: 'cancerType', op: 'notIn', value: ['其他'], hard: false, label: '高额医疗费用' },
      ],
      materials: [
        { name: '身份证 / 社保卡 / 医保电子凭证', note: '', required: true },
        { name: '基本医保、大病保险报销后的结算单', note: '证明个人自付金额', required: true },
        { name: '医疗费用发票、费用总清单', note: '原件或加盖报销机构公章的复印件', required: true },
        { name: '定点医疗机构处方底方', note: '门诊费用', required: false },
        { name: '医疗救助申请审批表', note: '村（社区）/街道领取', required: true },
        { name: '家庭经济状况核对授权书', note: '民政部门收入财产核对', required: true },
      ],
      steps: [
        { title: '向村（社区）申请', detail: '填写审批表，提交材料；可委托家属代办。' },
        { title: '乡镇（街道）初审公示', detail: '核对家庭收入、财产、医疗支出。' },
        { title: '部门认定', detail: '民政/医保/乡村振兴部门按职责认定。' },
        { title: '救助发放', detail: '常见 25 个工作日内办结；已标识人员可“一站式”结算。' },
      ],
      amount: '起付线、救助比例、年度限额由各地确定；示例地区为起付 7000 元以上部分按 70% 救助、年限额 10 万元。',
      deadline: '一般按年度申请；具体受理时间以当地公告为准。',
      source: { title: '国务院办公厅：健全重特大疾病医疗保险和救助制度', url: 'https://www.gov.cn/zhengce/content/2021-11/19/content_5651636.htm', kind: 'document', verified: '2026-11-19', note: '国家框架；示例金额来自地方公开指南，非全国统一。' },
      tags: ['医疗救助', '因病致贫', '兜底'],
    },
    {
      key: 'medical-assistance-lowincome', title: '低保/特困/低保边缘人员医疗救助', category: 'critical', level: '国家（地方经办）',
      authority: '民政部门、医保部门', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '已纳入低保、特困、低保边缘家庭或防返贫监测对象的人员，参保缴费和就医结算可享受资助与救助，多数地区已实现基本医保、大病保险、医疗救助“一站式”结算。',
      why: '如果家庭已经是低保/特困，很多救助不需要再单独跑，但需要确认身份标识已生效。',
      eligibility: [
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘'], hard: true, label: '已纳入低保/特困/低保边缘' },
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: false, label: '已参保或可获参保资助' },
      ],
      materials: [
        { name: '身份证 / 社保卡', note: '', required: true },
        { name: '低保证/特困证/低保边缘认定材料', note: '民政部门出具', required: true },
        { name: '医保结算单、发票', note: '手工救助时使用', required: false },
      ],
      steps: [
        { title: '确认身份标识', detail: '民政认定后，医保系统应有特殊人员标识；没有就联系街道/医保局补录。' },
        { title: '就医结算', detail: '在定点机构直接享受“一站式”救助。' },
        { title: '查漏补缺', detail: '未一站式结算的，按当地流程手工申请。' },
      ],
      amount: '资助参保、起付线减免、救助比例按当地政策。',
      deadline: '按年度/即时。',
      source: { title: '国务院办公厅：重特大疾病医疗保险和救助制度', url: 'https://www.gov.cn/zhengce/content/2021-11/19/content_5651636.htm', kind: 'document', verified: '2026-11-19', note: '' },
      tags: ['医疗救助', '低保', '一站式'],
    },
    {
      key: 'insurance-family', title: '职工医保个人账户家庭共济', category: 'insurance', level: '国家',
      authority: '国家医保局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '职工医保个人账户余额可授权给配偶、父母、子女使用，用于支付定点医药机构个人负担费用、居民医保个人缴费等。需要在国家医保服务平台或地方医保 APP 绑定共济关系。',
      why: '家里一人有职工医保余额，可以帮没有余额的家属付门诊自付部分。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '家庭成员参加基本医保' },
      ],
      materials: [
        { name: '本人及家庭成员医保电子凭证', note: '', required: true },
        { name: '亲属关系证明', note: '部分地区线上承诺即可', required: false },
      ],
      steps: [
        { title: '绑定', detail: '国家医保服务平台 APP → 亲情账户/家庭共济 → 添加家庭成员。' },
        { title: '使用', detail: '就医购药时选择家庭共济支付。' },
      ],
      amount: '以个人账户余额为限；具体支付范围按参保地。',
      deadline: '长期有效，可随时解绑。',
      source: { title: '国家医保局：职工医保个人账户家庭共济', url: 'https://www.nhsa.gov.cn/col/col104/index.html', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['个人账户', '家庭共济'],
    },
    {
      key: 'insurance-transfer', title: '基本医保关系转移接续', category: 'insurance', level: '国家',
      authority: '国家医保局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '跨统筹地区就业或居住，可办理医保关系转移接续，缴费年限按规定累计。正在治疗的患者转保前要先确认待遇衔接，避免断保。',
      why: '换城市工作/回老家治疗时，医保关系不转可能影响缴费年限和待遇。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医保' },
      ],
      materials: [
        { name: '身份证 / 社保卡', note: '', required: true },
        { name: '参保凭证', note: '线上可下载', required: false },
      ],
      steps: [
        { title: '确认新参保地', detail: '先在新就业地参保。' },
        { title: '申请转移', detail: '国家医保服务平台 APP 或新参保地经办机构申请。' },
        { title: '核对年限', detail: '转移完成后核对缴费年限与个人账户。' },
      ],
      amount: '缴费年限按规定累计；个人账户余额按规则转移。',
      deadline: '一般 15–45 个工作日，按经办机构。',
      source: { title: '国家医保局：医保关系转移接续', url: 'https://www.nhsa.gov.cn/col/col104/index.html', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['转移接续', '缴费年限'],
    },
    {
      key: 'disability-cert', title: '残疾人证评定与办理', category: 'disability', level: '国家（地方经办）',
      authority: '中国残联、地方残联', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '肿瘤导致肢体、视力、听力、言语、智力或精神功能障碍，达到残疾标准的，可向户籍地（或居住地，按当地规定）残联申请残疾评定，领取残疾人证。残疾人证是两项补贴、辅具补贴、康复救助的前置。',
      why: '很多患者不知道肿瘤后遗症/术后功能障碍也可以评残；没有残疾人证，后续补贴都申请不了。',
      eligibility: [
        { fact: 'functionLimitation', op: 'eq', value: '有', hard: true, label: '存在与肿瘤相关的功能障碍' },
        { fact: 'hukou', op: 'in', value: ['本地户籍', '外地户籍'], hard: true, label: '符合当地户籍/居住证规定' },
      ],
      materials: [
        { name: '身份证、户口簿', note: '', required: true },
        { name: '近期免冠照片', note: '按当地规格', required: true },
        { name: '病历、诊断证明、检查报告', note: '证明功能障碍与治疗经过', required: true },
        { name: '残疾评定表', note: '残联领取或线上下载', required: true },
      ],
      steps: [
        { title: '申请', detail: '户籍地/居住地乡镇（街道）残联或政务服务平台提交。' },
        { title: '评定', detail: '到指定医院/评定机构做残疾类别与等级评定。' },
        { title: '公示与发证', detail: '审核公示后制证；异地办理按当地“跨省通办”规定。' },
      ],
      amount: '评定本身通常不收费或按当地规定；残疾人证工本费多数地区免收。',
      deadline: '一般 20–30 个工作日，按当地。',
      source: { title: '中国残联：残疾人证管理办法', url: 'https://www.cdpf.org.cn/', kind: 'hub', verified: '2026-11-19', note: '入口页；评定标准与流程以当地残联为准。' },
      tags: ['残疾人证', '评残', '前置'],
    },
    {
      key: 'disability-living', title: '困难残疾人生活补贴', category: 'disability', level: '国家（地方标准）',
      authority: '民政部、财政部、中国残联', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '持有残疾人证、纳入城乡低保或低保边缘家庭的残疾人，可申请困难残疾人生活补贴，按月发放。标准由省级政府确定，各地差异较大。',
      why: '这是现金补贴，不影响低保收入认定；符合条件可同时领护理补贴。',
      eligibility: [
        { fact: 'disability', op: 'in', value: ['一级', '二级', '三级', '四级'], hard: true, label: '持有残疾人证' },
        { fact: 'income', op: 'in', value: ['低保', '低保边缘'], hard: true, label: '低保或低保边缘家庭' },
        { fact: 'hukou', op: 'eq', value: '本地户籍', hard: true, label: '当地户籍（部分地方放宽）' },
      ],
      materials: [
        { name: '残疾人两项补贴申请审批表', note: '', required: true },
        { name: '身份证、户口簿', note: '原件及复印件', required: true },
        { name: '残疾人证', note: '原件及复印件', required: true },
        { name: '低保证/低保边缘证明', note: '', required: true },
        { name: '银行卡/一卡通账户', note: '按当地要求', required: true },
      ],
      steps: [
        { title: '向街道/乡镇申请', detail: '“一门受理、协同办理”窗口；可委托监护人/村居代办。' },
        { title: '逐级审核', detail: '乡镇初审 → 县残联审核 → 民政审定。' },
        { title: '按月发放', detail: '通过银行账户发放；不计入低保家庭收入。' },
      ],
      amount: '省级统筹，示例：110–214 元/人/月不等；以户籍地最新标准为准。',
      deadline: '长期；资格变化需及时报告。',
      source: { title: '国务院：全面建立困难残疾人生活补贴和重度残疾人护理补贴制度', url: 'https://www.mca.gov.cn/n155/n182/n636/n697/c3381/content.html', kind: 'document', verified: '2026-11-19', note: '国家标准框架；金额为示例地区公开口径。' },
      tags: ['两项补贴', '生活补贴', '低保'],
    },
    {
      key: 'disability-nursing', title: '重度残疾人护理补贴', category: 'disability', level: '国家（地方标准）',
      authority: '民政部、财政部、中国残联', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '残疾等级一级、二级且需要长期照护的残疾人，可申请重度残疾人护理补贴。部分地区已扩大到三、四级智力/精神残疾人。与生活补贴可同时申领。',
      why: '护理补贴补的是照护成本，不需要低保身份；很多家庭只申请了生活补贴。',
      eligibility: [
        { fact: 'disability', op: 'in', value: ['一级', '二级'], hard: true, label: '残疾等级一级或二级' },
        { fact: 'hukou', op: 'eq', value: '本地户籍', hard: true, label: '当地户籍（部分地方放宽）' },
      ],
      materials: [
        { name: '两项补贴申请审批表', note: '', required: true },
        { name: '身份证、户口簿', note: '', required: true },
        { name: '残疾人证', note: '证明等级与类别', required: true },
        { name: '银行卡账户', note: '', required: true },
        { name: '长期照护证明', note: '部分地区要求村居/医院证明', required: false },
      ],
      steps: [
        { title: '申请', detail: '户籍地街道/乡镇窗口或国家政务服务平台“跨省通办”。' },
        { title: '审核', detail: '残联审核残疾等级，民政审定。' },
        { title: '发放', detail: '按月发放；可与生活补贴同时享受。' },
      ],
      amount: '省级统筹，示例：65–193 元/人/月；以户籍地最新标准为准。',
      deadline: '长期；残疾等级变化需重新评定。',
      source: { title: '国务院：两项补贴制度意见', url: 'https://www.mca.gov.cn/n155/n182/n636/n697/c3381/content.html', kind: 'document', verified: '2026-11-19', note: '' },
      tags: ['两项补贴', '护理补贴', '重度残疾'],
    },
    {
      key: 'assistive-device', title: '残疾人辅助器具适配补贴', category: 'disability', level: '国家（地方经办）',
      authority: '中国残联、地方残联', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '因肿瘤手术或后遗症需要假肢、矫形器、轮椅、助行器、护理床等辅助器具的，可向户籍地残联申请适配补贴或免费适配。补贴目录、比例和年限各地不同。',
      why: '术后康复辅具往往自费且不便宜；残联的辅具补贴比商业购买便宜很多。',
      eligibility: [
        { fact: 'disability', op: 'in', value: ['一级', '二级', '三级', '四级'], hard: true, label: '持有残疾人证（部分地区放宽）' },
        { fact: 'hukou', op: 'eq', value: '本地户籍', hard: true, label: '当地户籍' },
      ],
      materials: [
        { name: '残疾人证、身份证', note: '', required: true },
        { name: '辅助器具适配评估', note: '残联指定机构出具', required: true },
        { name: '申请表', note: '当地残联模板', required: true },
      ],
      steps: [
        { title: '申请评估', detail: '向户籍地残联提出辅具需求，安排适配评估。' },
        { title: '选目录内产品', detail: '在补贴目录内选择；超目录部分自付。' },
        { title: '结算', detail: '按当地比例补贴或直接配发。' },
      ],
      amount: '按当地目录与比例；多数地区有年限间隔。',
      deadline: '按当地受理周期。',
      source: { title: '中国残联：辅助器具服务', url: 'https://www.cdpf.org.cn/', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['辅具', '康复', '残联'],
    },
    {
      key: 'longterm-care', title: '长期护理保险（试点城市）', category: 'disability', level: '国家（试点）',
      authority: '国家医保局、试点城市', regionScope: ['试点城市'], cancerScope: ['全部'],
      summary: '失能状态持续 6 个月以上、经评估认定的参保人员，可享受长期护理保险待遇，覆盖居家、社区或机构护理。目前为试点/逐步建制，是否可申请取决于参保地是否已实施。',
      why: '晚期肿瘤、术后长期卧床的家庭，照护费用是隐性大支出；长护险可报销一部分护理服务。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '参保地已实施长护险' },
        { fact: 'disability', op: 'in', value: ['一级', '二级'], hard: false, label: '失能评估达到规定等级' },
      ],
      materials: [
        { name: '长期护理保险待遇申请表', note: '', required: true },
        { name: '身份证、社保卡', note: '', required: true },
        { name: '病历、诊断证明', note: '证明失能状态与持续时间', required: true },
        { name: '失能评估表', note: '经办机构安排评估', required: true },
      ],
      steps: [
        { title: '确认试点', detail: '先问参保地医保局是否已实施长护险及覆盖人群。' },
        { title: '申请评估', detail: '提交申请，安排失能等级评估。' },
        { title: '选择服务', detail: '居家/社区/机构护理，按当地目录与比例结算。' },
      ],
      amount: '按试点城市政策；多为按服务项目或定额支付。',
      deadline: '失能状态一般需持续 6 个月以上。',
      source: { title: '中国政府网：加快建立长期护理保险制度', url: 'https://www.gov.cn/zhengce/202603/content_7064009.htm', kind: 'document', verified: '2026-11-19', note: '试点范围与待遇以参保地为准。' },
      tags: ['长护险', '失能', '照护'],
    },
    {
      key: 'disability-child-rehab', title: '残疾儿童康复救助', category: 'disability', level: '国家（地方经办）',
      authority: '中国残联、地方残联', regionScope: ['全国'], cancerScope: ['儿童肿瘤'],
      summary: '0–6 岁（部分地区扩大到 17 岁）视力、听力、言语、肢体、智力残疾和孤独症儿童，可申请康复训练、辅具适配等救助。儿童肿瘤术后功能障碍符合条件也可申请。',
      why: '儿童肿瘤生存率提高后，康复需求常被忽略；康复救助能减轻长期训练费用。',
      eligibility: [
        { fact: 'age', op: 'lte', value: 17, hard: true, label: '儿童/青少年（按当地年龄上限）' },
        { fact: 'disability', op: 'in', value: ['一级', '二级', '三级', '四级'], hard: false, label: '有残疾/功能障碍（部分地区可先康复后评残）' },
      ],
      materials: [
        { name: '康复救助申请表', note: '', required: true },
        { name: '户口簿、监护人身份证', note: '', required: true },
        { name: '诊断证明/残疾评定', note: '', required: true },
        { name: '定点康复机构接收证明', note: '部分地区要求', required: false },
      ],
      steps: [
        { title: '申请', detail: '户籍地残联/政务服务平台。' },
        { title: '审核', detail: '残联审核年龄、残疾类别与家庭情况。' },
        { title: '康复', detail: '在定点机构接受训练，按当地标准补助。' },
      ],
      amount: '按当地标准，常见按年/按月补助训练费。',
      deadline: '按当地年度申报周期。',
      source: { title: '国务院：建立残疾儿童康复救助制度', url: 'https://www.gov.cn/zhengce/content/2018-07/10/content_5305377.htm', kind: 'document', verified: '2026-11-19', note: '' },
      tags: ['儿童', '康复', '残联'],
    },
    {
      key: 'drug-catalog', title: '国家医保药品目录查询', category: 'drug', level: '国家',
      authority: '国家医保局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '查一个药是否在医保目录、是甲类还是乙类、有没有适应症限制、医保支付标准是多少。国家医保服务平台 APP/小程序可查；目录每年调整，以最新版为准。',
      why: '医生开了药，先确认在不在目录、有没有“限适应症”，能避免结算时才发现全自费。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: false, label: '有基本医保' },
      ],
      materials: [
        { name: '药品通用名', note: '包装盒或处方上的通用名，不是商品名', required: true },
      ],
      steps: [
        { title: '查目录', detail: '国家医保服务平台 APP → 药品目录查询；或国家医保局微信公众号。' },
        { title: '看限制', detail: '注意“限××适应症”“限二线治疗”等支付限制。' },
        { title: '问医院', detail: '确认医院是否配备；未配备可问双通道药店。' },
      ],
      amount: '甲类全额纳入；乙类先自付一定比例再按医保比例报销。',
      deadline: '目录按年度更新。',
      source: { title: '国家医保局：医保药品目录查询', url: 'https://www.nhsa.gov.cn/col/col104/index.html', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['医保目录', '甲类', '乙类'],
    },
    {
      key: 'drug-dual-channel', title: '国谈药“双通道”购药与报销', category: 'drug', level: '国家（地方执行）',
      authority: '国家医保局、地方医保局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '协议期内国家医保谈判药品（国谈药）可通过定点医院和定点零售药店两个渠道购买，凭外配处方在双通道药店购药享受与医院同等的医保报销待遇。',
      why: '医院没药不等于要全自费；双通道药店可以按医保价买到国谈药。',
      eligibility: [
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医保' },
        { fact: 'treatment', op: 'in', value: ['门诊放化疗', '靶向/免疫治疗', '住院治疗', '康复随访'], hard: false, label: '有国谈药处方' },
      ],
      materials: [
        { name: '定点医院外配处方', note: '纸质或电子处方，需符合当地要求', required: true },
        { name: '医保电子凭证 / 社保卡', note: '', required: true },
        { name: '病历/诊断证明', note: '证明符合药品适应症', required: false },
      ],
      steps: [
        { title: '确认药品', detail: '查是否为国谈药、是否在本地双通道目录。' },
        { title: '开外配处方', detail: '由定点医院医生开具；确认处方流转到药店。' },
        { title: '到双通道药店购药', detail: '出示医保凭证，按医保政策结算。' },
      ],
      amount: '与医院同等报销；乙类先自付比例按当地。',
      deadline: '协议期内；目录调整后以最新为准。',
      source: { title: '国家医保局：国谈药配备机构查询', url: 'https://www.nhsa.gov.cn/art/2025/3/14/art_14_15975.html', kind: 'document', verified: '2026-11-19', note: '' },
      tags: ['国谈药', '双通道', '外配处方'],
    },
    {
      key: 'drug-separate-payment', title: '部分省份单行支付/门诊特殊用药', category: 'drug', level: '地方',
      authority: '省级医保局', regionScope: ['四川', '浙江', '广东', '江苏', '山东', '河南'], cancerScope: ['全部'],
      summary: '部分省份对价格较高的抗肿瘤药实行单行支付或门诊特殊用药保障，不占普通门诊/住院额度，按固定比例报销。是否适用取决于参保地和药品是否在名单内。',
      why: '同样的药，在不同省份的报销路径可能完全不同；单行支付常能显著降低自付。',
      eligibility: [
        { fact: 'region', op: 'in', value: ['四川', '浙江', '广东', '江苏', '山东', '河南'], hard: true, label: '参保地已实施单行支付' },
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: true, label: '已参加基本医保' },
      ],
      materials: [
        { name: '特药申请表', note: '参保地模板', required: true },
        { name: '诊断证明、病理报告', note: '', required: true },
        { name: '责任医师处方', note: '部分地区要求定点责任医师', required: true },
      ],
      steps: [
        { title: '查名单', detail: '查参保地单行支付药品名单与定点医院/药店。' },
        { title: '申请', detail: '由责任医师填写申请，医院医保办/经办机构审核。' },
        { title: '购药结算', detail: '在定点机构按单行支付政策结算。' },
      ],
      amount: '按参保地固定比例；各地差异大。',
      deadline: '按参保地年度/协议期。',
      source: { title: '国家医保局：地方医保创新实践', url: 'https://www.nhsa.gov.cn/col/col104/index.html', kind: 'hub', verified: '2026-11-19', note: '仅列已公开实施单行支付的示例省份，具体名单以当地为准。' },
      tags: ['单行支付', '特药', '地方'],
    },
    {
      key: 'commercial-huiminbao', title: '城市定制型商业医疗保险（惠民保）', category: 'commercial', level: '地方',
      authority: '地方医保局指导、商业保险公司承保', regionScope: ['北京', '上海', '广东', '浙江', '江苏', '山东', '河南', '四川'], cancerScope: ['全部'],
      summary: '城市定制型商业补充医疗保险，保费低、投保门槛宽松，部分产品对既往症可赔但比例更低或免赔额更高。先经基本医保结算，再按合同申请理赔。',
      why: '已经确诊肿瘤的人往往买不了普通医疗险，惠民保是少数还能投保的补充保障。',
      eligibility: [
        { fact: 'huiminbao', op: 'eq', value: '有', hard: true, label: '已投保当地惠民保' },
        { fact: 'region', op: 'in', value: ['北京', '上海', '广东', '浙江', '江苏', '山东', '河南', '四川'], hard: true, label: '参保地有对应产品' },
      ],
      materials: [
        { name: '身份证、银行卡', note: '', required: true },
        { name: '医保结算单', note: '需先经基本医保结算', required: true },
        { name: '医疗费用发票、费用总清单', note: '', required: true },
        { name: '出院小结/病历', note: '', required: true },
        { name: '既往症相关病历', note: '投保前已确诊的疾病', required: false },
      ],
      steps: [
        { title: '确认保单', detail: '查保单责任、免赔额、既往症约定、理赔入口。' },
        { title: '医保结算', detail: '先完成基本医保/大病保险结算。' },
        { title: '报案', detail: '保险公司公众号/APP/客服报案，上传材料。' },
        { title: '审核赔付', detail: '复杂案件可能要求纸质材料；注意目录内外免赔额是否分开计算。' },
      ],
      amount: '按合同；既往症人群常见更高免赔额、更低赔付比例。',
      deadline: '一般保险期间内；出院后尽快报案，避免超时效。',
      source: { title: '国家金融监督管理总局：城市定制型商业医疗保险消费提示', url: 'https://www.nfra.gov.cn/', kind: 'hub', verified: '2026-11-19', note: '产品责任差异大，以保单为准。' },
      tags: ['惠民保', '既往症', '补充医疗'],
    },
    {
      key: 'commercial-medical-claim', title: '商业医疗险二次理赔', category: 'commercial', level: '商业合同',
      authority: '保险公司', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '费用补偿型医疗险按“实际支出 - 已报销 - 免赔额”赔付，同一笔费用不能重复报销超过实际支出。已从医保/其他商保报销的，要提供结算凭证。',
      why: '很多人以为“医保报完还能全报”，实际要扣免赔额和已补偿金额；材料不齐是最常见的拒赔原因。',
      eligibility: [
        { fact: 'commercial', op: 'eq', value: '有', hard: true, label: '持有商业医疗险保单' },
      ],
      materials: [
        { name: '理赔申请书', note: '保险公司模板', required: true },
        { name: '身份证、银行卡', note: '', required: true },
        { name: '医保结算单', note: '含大病保险支付', required: true },
        { name: '发票原件、费用总清单', note: '', required: true },
        { name: '出院小结、诊断证明、病理报告', note: '', required: true },
        { name: '其他保险已赔付证明', note: '如有', required: false },
      ],
      steps: [
        { title: '报案', detail: '出院后尽快联系保险公司，确认材料清单与时效。' },
        { title: '备齐材料', detail: '发票原件、结算单、费用清单、病历四件套。' },
        { title: '提交', detail: '线上上传或柜面提交；保留回执。' },
        { title: '核对赔付', detail: '核对免赔额、赔付比例、是否扣减已报销金额。' },
      ],
      amount: '（实际医疗支出 - 已补偿 - 免赔额）× 合同比例，且不超过实际支出。',
      deadline: '按合同，通常出院后 10 日–2 年内报案，越快越好。',
      source: { title: '国家金融监督管理总局：保险理赔提示', url: 'https://www.nfra.gov.cn/', kind: 'hub', verified: '2026-11-19', note: '以具体保单条款为准。' },
      tags: ['商保', '二次理赔', '材料'],
    },
    {
      key: 'commercial-critical-illness', title: '重疾险确诊给付', category: 'commercial', level: '商业合同',
      authority: '保险公司', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '重疾险按合同约定的疾病定义和等待期，确诊后一次性给付保额，不与医疗费用挂钩，也不影响医保报销。恶性肿瘤通常属于重大疾病，但要看病理分型、分期和条款除外责任。',
      why: '重疾险是收入损失补偿，不是报销；确诊后应尽快报案，别等治疗结束。',
      eligibility: [
        { fact: 'commercial', op: 'eq', value: '有', hard: true, label: '持有重疾险保单' },
      ],
      materials: [
        { name: '理赔申请书', note: '', required: true },
        { name: '身份证、银行卡', note: '', required: true },
        { name: '病理报告、诊断证明', note: '确诊核心材料', required: true },
        { name: '病历、影像/化验报告', note: '按条款', required: false },
      ],
      steps: [
        { title: '查条款', detail: '确认疾病定义、等待期、除外责任、是否需要特定治疗。' },
        { title: '报案', detail: '保险公司客服/APP。' },
        { title: '提交病理', detail: '病理报告是最关键材料；必要时补充免疫组化。' },
        { title: '等待核赔', detail: '按合同给付；有争议可申请复议或投诉。' },
      ],
      amount: '按保额给付；多份重疾险可分别赔付（符合条款）。',
      deadline: '按合同；确诊后尽快。',
      source: { title: '国家金融监督管理总局：重疾险消费提示', url: 'https://www.nfra.gov.cn/', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['重疾险', '确诊给付', '病理'],
    },
    {
      key: 'tax-medical-deduction', title: '个税大病医疗专项附加扣除', category: 'tax', level: '国家',
      authority: '国家税务总局', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '一个纳税年度内，本人/配偶/未成年子女医保目录内个人自付累计超过 1.5 万元的部分，可在 8 万元限额内据实扣除，在年度汇算清缴时申报。',
      why: '这是直接少缴个税，不是报销；很多患者家庭不知道可以申报。',
      eligibility: [
        { fact: 'employment', op: 'in', value: ['在职', '病假中', '病退/退休', '学生'], hard: false, label: '有综合所得或由配偶扣除' },
        { fact: 'annualSelfPay', op: 'gte', value: 1.5, hard: true, label: '年度医保目录内自付超过 1.5 万元' },
      ],
      materials: [
        { name: '医保结算单/年度费用汇总', note: '国家医保服务平台可查', required: true },
        { name: '个税 APP 填报', note: '无需上传全部票据，留存备查', required: true },
      ],
      steps: [
        { title: '查年度自付', detail: '国家医保服务平台 APP → 年度费用汇总查询。' },
        { title: '汇算填报', detail: '个税 APP → 专项附加扣除 → 大病医疗；填写自付金额。' },
        { title: '留存票据', detail: '收费票据、医保报销单据留存 5 年备查。' },
      ],
      amount: '自付超过 15000 元的部分，在 80000 元限额内据实扣除。',
      deadline: '次年 3 月 1 日–6 月 30 日年度汇算。',
      source: { title: '国务院：个人所得税专项附加扣除暂行办法', url: 'https://www.gov.cn/zhengce/content/2018-12/22/content_5351181.htm', kind: 'document', verified: '2026-11-19', note: '' },
      tags: ['个税', '大病医疗', '汇算'],
    },
    {
      key: 'employment-sick-leave', title: '医疗期与病假工资', category: 'tax', level: '国家（地方执行）',
      authority: '人力资源社会保障部', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '企业职工患病或非因工负伤，按工作年限享受 3–24 个月医疗期；医疗期内不得随意解除劳动合同，病假工资按当地规定发放（常见不低于最低工资的 80%）。',
      why: '治疗期间的工作保障和收入保障，和医保报销同样重要。',
      eligibility: [
        { fact: 'employment', op: 'in', value: ['在职', '病假中'], hard: true, label: '与企业存在劳动关系' },
      ],
      materials: [
        { name: '医院诊断证明、病假条', note: '', required: true },
        { name: '劳动合同、社保缴费记录', note: '', required: false },
      ],
      steps: [
        { title: '提交病假材料', detail: '按单位制度办理病假手续，保留诊断证明与病假条。' },
        { title: '确认医疗期', detail: '按实际工作年限和本单位工作年限计算。' },
        { title: '核对工资', detail: '对照当地病假工资下限；被少发可向劳动监察投诉。' },
      ],
      amount: '病假工资按当地规定，常见不低于最低工资的 80%。',
      deadline: '医疗期内；劳动争议仲裁时效一般为 1 年。',
      source: { title: '劳动部：企业职工患病或非因工负伤医疗期规定', url: 'https://www.mohrss.gov.cn/', kind: 'hub', verified: '2026-11-19', note: '地方病假工资标准差异大。' },
      tags: ['医疗期', '病假工资', '劳动'],
    },
    {
      key: 'employment-labor-capacity', title: '劳动能力鉴定与病退', category: 'tax', level: '国家（地方经办）',
      authority: '人社部门、劳动能力鉴定委员会', regionScope: ['全国'], cancerScope: ['全部'],
      summary: '因病完全丧失劳动能力、养老保险缴费满规定年限的职工，可申请劳动能力鉴定，符合条件的办理病退/退职。鉴定结论也是部分补贴和护理依赖认定的依据。',
      why: '无法继续工作的患者，病退比辞职更能保住养老和医保待遇。',
      eligibility: [
        { fact: 'employment', op: 'in', value: ['在职', '病假中'], hard: true, label: '职工身份' },
        { fact: 'insurance', op: 'in', value: ['职工医保'], hard: false, label: '职工医保在保' },
        { fact: 'pensionYears', op: 'gte', value: 15, hard: false, label: '养老保险缴费满 15 年' },
      ],
      materials: [
        { name: '劳动能力鉴定申请表', note: '', required: true },
        { name: '病历、诊断证明、检查报告', note: '完整治疗资料', required: true },
        { name: '身份证、社保卡', note: '', required: true },
      ],
      steps: [
        { title: '申请鉴定', detail: '向参保地劳动能力鉴定委员会提交。' },
        { title: '医学检查', detail: '按通知到指定医院检查。' },
        { title: '结论', detail: '达到完全丧失劳动能力可按当地办理病退/退职。' },
      ],
      amount: '病退养老金按当地办法计发；退职另有规定。',
      deadline: '按当地受理周期。',
      source: { title: '人社部：劳动能力鉴定', url: 'https://www.mohrss.gov.cn/', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['病退', '劳动能力', '养老'],
    },
  ]

  /* ---------------- 基金会与慈善援助 ---------------- */
  const AID_PROGRAMS = [
    {
      key: 'aid-cfchina-pap', title: '中国癌症基金会患者援助项目（赠药）', funder: '中国癌症基金会', kind: '赠药', level: '全国',
      cancerScope: ['肺癌', '胃癌', '胃肠间质瘤', '肾癌', '胰腺神经内分泌瘤', '白血病', '淋巴瘤'], regionScope: ['全国'],
      summary: '针对部分靶向药开展患者援助，符合医学标准和经济标准的患者，自费若干周期后可获得赠药。项目随药品和适应症调整，需按当前项目手册申请。',
      eligibility: [
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入'], hard: true, label: '低收入/贫困患者（需证明）' },
        { fact: 'cancerType', op: 'in', value: ['肺癌', '胃癌', '淋巴瘤', '白血病', '罕见肿瘤'], hard: true, label: '癌种符合当前项目适应症' },
        { fact: 'insurance', op: 'in', value: ['职工医保', '城乡居民医保'], hard: false, label: '中国大陆户籍/自费购药' },
      ],
      materials: [
        { name: '身份证（中国大陆户籍）', note: '', required: true },
        { name: '病理诊断报告', note: '', required: true },
        { name: '近期影像/检查资料', note: '', required: true },
        { name: '既往治疗记录', note: '', required: true },
        { name: '低保证/街道低收入证明/特困证明', note: '经济标准核心材料', required: true },
        { name: '自费购药发票原件', note: '医保结算发票通常不可重复用于赠药', required: true },
        { name: '指定医生医学评估表', note: '', required: true },
      ],
      steps: [
        { title: '核对项目', detail: '官网/公众号查当前在运行项目与适应症，确认药品和癌种匹配。' },
        { title: '准备材料', detail: '医学材料 + 经济证明 + 自费发票；缺一项会被退回。' },
        { title: '提交申请', detail: '官网“慈善援助”或项目公众号患者申请通道。' },
        { title: '入组与随访', detail: '入组后按项目要求定期提交生存证明/疗效评估。' },
      ],
      amount: '按项目：常见“自费 N 周期后赠 M 周期”，低保/特困可获更高比例；以项目手册为准。',
      deadline: '项目滚动/按批次；药品适应症或项目状态会变。',
      source: { title: '中国癌症基金会：慈善援助', url: 'https://www.cfchina.org.cn/', kind: 'hub', verified: '2026-11-19', note: '具体项目与赠药规则以官网当前手册为准。' },
      tags: ['赠药', 'PAP', '低收入'],
    },
    {
      key: 'aid-ccf-drug', title: '中华慈善总会药品援助项目', funder: '中华慈善总会', kind: '赠药', level: '全国',
      cancerScope: ['白血病', '肺癌', '肾癌', '肝癌'], regionScope: ['全国'],
      summary: '中华慈善总会与药企合作开展多个药品援助项目，面向低保/低收入患者提供赠药或部分费用支持。项目名单和申请条件随协议更新。',
      eligibility: [
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入'], hard: true, label: '低收入/困难患者' },
        { fact: 'cancerType', op: 'in', value: ['白血病', '肺癌', '肝癌', '罕见肿瘤'], hard: true, label: '癌种符合项目' },
      ],
      materials: [
        { name: '身份证、户口簿', note: '', required: true },
        { name: '诊断证明、病理报告', note: '', required: true },
        { name: '经济困难证明', note: '', required: true },
        { name: '自费购药发票', note: '', required: true },
      ],
      steps: [
        { title: '查项目', detail: '中华慈善总会官网/项目办查当前药品援助项目。' },
        { title: '提交', detail: '按项目要求向指定医院/慈善会提交。' },
        { title: '审核与领药', detail: '审核通过后按周期领药并随访。' },
      ],
      amount: '按项目；以总会最新公告为准。',
      deadline: '滚动/按批次。',
      source: { title: '中华慈善总会', url: 'https://www.ccf.org.cn/', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['赠药', '慈善总会'],
    },
    {
      key: 'aid-crcf-leukemia', title: '中国红十字基金会：小天使基金 / 大病儿童救助', funder: '中国红十字基金会', kind: '专项基金', level: '全国',
      cancerScope: ['白血病', '儿童肿瘤'], regionScope: ['全国'],
      summary: '小天使基金救助 0–18 岁白血病儿童（移植 5 万、未移植 3 万、先 3 万后移植追加 2 万）；中央专项彩票公益金大病儿童救助项目覆盖白血病等大病儿童。实体肿瘤是否有专项以红会当前公告为准；须通过户籍地红十字会逐级申报。',
      eligibility: [
        { fact: 'age', op: 'lte', value: 18, hard: true, label: '0–18 周岁' },
        { fact: 'cancerType', op: 'in', value: ['白血病', '儿童肿瘤'], hard: true, label: '白血病' },
        { fact: 'hukou', op: 'in', value: ['本地户籍', '外地户籍'], hard: true, label: '中国籍，户籍地申请' },
      ],
      materials: [
        { name: '白血病儿童资助申请表（监护人签字）', note: '', required: true },
        { name: '患儿及父母户口簿、身份证', note: '监护关系不明需出生证明', required: true },
        { name: '最新诊断证明原件', note: '医院公章/医务处章/诊断证明专用章', required: true },
        { name: '住院病案首页', note: '病案复印专用章', required: true },
        { name: '骨髓检查报告', note: '', required: true },
        { name: '千元以上治疗发票', note: '', required: true },
      ],
      steps: [
        { title: '线上/线下申请', detail: '“红救助”小程序，或户籍地县级及以上红十字会提交。' },
        { title: '逐级审核', detail: '县→市→省红会审核上报。' },
        { title: '评审公示', detail: '红基会评审公示后发资助告知书。' },
        { title: '拨款', detail: '补充回执材料后拨至监护人账户。' },
      ],
      amount: '移植 5 万元；未移植 3 万元；先 3 万后移植追加 2 万元。',
      deadline: '按批次；已获资助不可重复申请。',
      source: { title: '中国红十字基金会', url: 'https://www.crcf.org.cn/', kind: 'hub', verified: '2026-11-19', note: '户籍地红会逐级申报，红基会不直接受理个人申请。' },
      tags: ['儿童', '白血病', '专项基金', '5万'],
    },
    {
      key: 'aid-ay-child', title: '爱佑天使（儿童血液病/实体瘤）', funder: '爱佑慈善基金会', kind: '治疗费', level: '全国',
      cancerScope: ['白血病', '淋巴瘤', '儿童肿瘤', '罕见肿瘤'], regionScope: ['全国'],
      summary: '面向 0–18 岁家庭困难、在项目定点医院治疗的血液病及实体肿瘤患儿，资助上限一般约 3 万元，救助款直接拨付医院。',
      eligibility: [
        { fact: 'age', op: 'lte', value: 18, hard: true, label: '18 周岁以下' },
        { fact: 'cancerType', op: 'in', value: ['白血病', '淋巴瘤', '儿童肿瘤', '罕见肿瘤'], hard: true, label: '血液病/实体瘤' },
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入'], hard: true, label: '孤儿或政府认定的困难家庭' },
      ],
      materials: [
        { name: '项目申请书（含家庭情况、病情信息）', note: '定点医院领取', required: true },
        { name: '患儿照片、全家合照', note: '', required: true },
        { name: '诊断证明、骨穿/检查报告', note: '移植需配型报告', required: true },
        { name: '父母身份证、户口簿、患儿出生证明', note: '离异需离婚证/判决书', required: true },
        { name: '低保证/残疾证明', note: '如有', required: false },
      ],
      steps: [
        { title: '确认定点医院', detail: '先确认治疗医院是否在爱佑合作定点名单。' },
        { title: '科室申请', detail: '向定点医院科室/慈善窗口领取申请书。' },
        { title: '线上上传', detail: '审核合格后开通账号，上传资料。' },
        { title: '拨款', detail: '审核通过后救助款直拨医院；出院前交原件。' },
      ],
      amount: '一般上限约 3 万元，按项目与医院协议。',
      deadline: '按项目；申请不收费。',
      source: { title: '爱佑慈善基金会', url: 'https://www.ayfoundation.org/', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['儿童', '实体瘤', '定点医院'],
    },
    {
      key: 'aid-isun', title: '新阳光慈善基金会（白血病/血液肿瘤/实体瘤）', funder: '北京新阳光慈善基金会', kind: '治疗费', level: '全国',
      cancerScope: ['白血病', '淋巴瘤', '儿童肿瘤', '罕见肿瘤'], regionScope: ['全国'],
      summary: '为白血病、血液肿瘤及部分儿童实体瘤患者提供救助与社工服务，设有联爱工程、香柏树专项、神母关爱等专项。先电话/公众号登记，再由社工评估匹配项目。',
      eligibility: [
        { fact: 'cancerType', op: 'in', value: ['白血病', '淋巴瘤', '儿童肿瘤', '罕见肿瘤'], hard: true, label: '白血病/血液肿瘤/指定实体瘤' },
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入', '一般'], hard: false, label: '家庭经济困难（社工评估）' },
      ],
      materials: [
        { name: '近 6 个月诊断证明', note: '', required: true },
        { name: '专家诊断意见/治疗方案', note: '', required: true },
        { name: '家庭经济状况证明', note: '', required: true },
        { name: '用药发票及处方', note: '', required: false },
      ],
      steps: [
        { title: '登记', detail: '热线 010-88121028 转 1，或公众号“患者登记”。' },
        { title: '社工评估', detail: '电话了解病情、医保、家庭情况，匹配项目。' },
        { title: '提交材料', detail: '按项目清单提交。' },
        { title: '救助', detail: '进入救助序列后按项目拨付。' },
      ],
      amount: '按专项；不同项目差异大。',
      deadline: '滚动。',
      source: { title: '北京新阳光慈善基金会', url: 'https://www.isun.org/', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['血液肿瘤', '社工', '专项'],
    },
    {
      key: 'aid-sunflower', title: '向日葵儿童（儿童肿瘤科普与救助转介）', funder: '深圳市拾玉儿童公益基金会', kind: '信息/转介', level: '全国',
      cancerScope: ['儿童肿瘤', '罕见肿瘤'], regionScope: ['全国'],
      summary: '提供儿童肿瘤科普、就诊导航、临床试验信息与救助资源转介，帮助家庭少走弯路；不直接发放大额现金，但能对接基金会、社工和病友组织。',
      eligibility: [
        { fact: 'age', op: 'lte', value: 18, hard: true, label: '儿童肿瘤家庭' },
      ],
      materials: [
        { name: '诊断证明/病历摘要', note: '咨询时使用', required: false },
      ],
      steps: [
        { title: '查科普/导航', detail: '公众号/网站按癌种查就诊与护理信息。' },
        { title: '提交求助', detail: '按平台入口留言，说明癌种、年龄、地区、已申请资源。' },
        { title: '转介', detail: '对接相应基金会/医务社工。' },
      ],
      amount: '以信息与转介为主，不承诺现金金额。',
      deadline: '滚动。',
      source: { title: '向日葵儿童', url: 'https://www.curekids.cn/', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['儿童', '科普', '转介'],
    },
    {
      key: 'aid-bqejjh', title: '白求恩公益基金会：肿瘤患者援助项目', funder: '白求恩公益基金会', kind: '治疗费', level: '全国',
      cancerScope: ['全部'], regionScope: ['全国'],
      summary: '白求恩·生命之光专项基金曾开展肿瘤患者援助（手术/放疗、筛查、患者教育）。官网项目页标注“已终止/已完成”；是否还有在运行项目，以基金会官网当前公告为准。',
      eligibility: [
        { fact: 'cancerType', op: 'notIn', value: ['其他'], hard: false, label: '肿瘤诊断' },
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入'], hard: false, label: '经济困难（历史项目口径）' },
      ],
      materials: [
        { name: '身份证、诊断证明、病理报告', note: '', required: true },
        { name: '治疗记录、费用票据', note: '', required: true },
        { name: '经济困难证明', note: '', required: true },
      ],
      steps: [
        { title: '先确认项目状态', detail: '官网/电话确认是否还有在运行的肿瘤援助项目；历史项目已终止。' },
        { title: '准备材料', detail: '医学材料 + 经济证明 + 费用票据。' },
        { title: '提交/转介', detail: '按项目要求提交；无在运行项目时转医院社工或其他基金会。' },
      ],
      amount: '历史项目，不再承诺金额；以官网当前公告为准。',
      deadline: '项目页标注已终止/已完成；先确认替代项目。',
      source: { title: '白求恩公益基金会', url: 'https://bqejjh.org.cn/', kind: 'hub', verified: '2026-11-19', note: '肿瘤患者援助项目页标注已终止；北京白求恩公益基金会为另一法人（bjbqejjh.org.cn）。' },
      tags: ['基金会', '肿瘤援助', '历史项目'],
    },
    {
      key: 'aid-rong', title: '荣基金：安宁疗护 / 生命教育 / 贫困患者就医资助', funder: '北京荣德利生慈善基金会（荣基金）', kind: '治疗费', level: '全国',
      cancerScope: ['全部'], regionScope: ['全国'],
      summary: '综合慈善基金会；肿瘤相关主要通过“圆满人生”安宁疗护、生命教育、贫困患者就医资助开展。不是专门赠药项目，具体助医条件需电话/公众号咨询。',
      eligibility: [
        { fact: 'cancerType', op: 'notIn', value: ['其他'], hard: false, label: '肿瘤患者或照护者' },
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入', '一般'], hard: false, label: '经济困难优先' },
      ],
      materials: [
        { name: '诊断证明、治疗记录', note: '', required: true },
        { name: '家庭经济情况说明', note: '', required: true },
        { name: '身份证/联系方式', note: '', required: true },
      ],
      steps: [
        { title: '咨询', detail: '官网/公众号“荣基金会”或电话 010-64281952 咨询当前助医/安宁项目。' },
        { title: '评估', detail: '按项目要求提交材料，基金会评估。' },
        { title: '资助/转介', detail: '按项目提供资助或转介安宁疗护/社工资源。' },
      ],
      amount: '按项目/个案；以基金会答复为准。',
      deadline: '滚动；以官网/公众号为准。',
      source: { title: '北京荣德利生慈善基金会（荣基金）', url: 'https://rongfoundation.com/', kind: 'hub', verified: '2026-11-19', note: '综合基金会；肿瘤相关以安宁疗护/生命教育/助医为主。' },
      tags: ['基金会', '安宁疗护', '助医'],
    },
    {
      key: 'aid-cswef-919', title: '中国社会福利基金会 919 大病救助工程', funder: '中国社会福利基金会', kind: '治疗费', level: '全国',
      cancerScope: ['全部'], regionScope: ['全国'],
      summary: '919 大病救助工程提供就医咨询、公募平台等救助服务，病种范围含多种肿瘤（乳腺癌、宫颈癌、肺癌、胃癌、结直肠癌、白血病等）。具体病种与材料以官网/热线当前规则为准。', // leftover-allow：919 公开病种范围含宫颈癌，不是底本残留
      eligibility: [
        { fact: 'cancerType', op: 'notIn', value: ['其他'], hard: false, label: '肿瘤诊断' },
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入'], hard: false, label: '经济困难优先' },
      ],
      materials: [
        { name: '诊断证明、病历、费用票据', note: '', required: true },
        { name: '家庭经济情况证明', note: '', required: true },
        { name: '身份证、银行卡', note: '', required: true },
      ],
      steps: [
        { title: '咨询/登记', detail: '官网 919 专栏、微信公众号或热线 400-0917-919（以官网为准）。' },
        { title: '提交材料', detail: '按项目要求提交医学与经济材料。' },
        { title: '审核/救助', detail: '审核通过后按项目规则救助或转介公募平台。' },
      ],
      amount: '按项目/个案；以基金会当前规则为准。',
      deadline: '滚动；以官网为准。',
      source: { title: '中国社会福利基金会', url: 'https://www.cswef.org/', kind: 'hub', verified: '2026-11-19', note: '919 大病救助工程专栏；病种范围含多种肿瘤。' },
      tags: ['基金会', '大病救助', '919'],
    },
    {
      key: 'aid-cphcf-pap', title: '中国初级卫生保健基金会：肿瘤患者援助项目', funder: '中国初级卫生保健基金会', kind: '赠药', level: '全国',
      cancerScope: ['肺癌', '淋巴瘤', '肝癌', '前列腺癌', '胃肠间质瘤', '乳腺癌', '结直肠癌'], regionScope: ['全国'],
      summary: '初基会设有多个肿瘤患者援助项目（肺癌、淋巴瘤、肝癌、前列腺癌、胃肠间质瘤等），项目随药品/协议调整。以官网“患者援助”栏目当前项目为准，不承诺仍在运行。',
      eligibility: [
        { fact: 'cancerType', op: 'in', value: ['肺癌', '淋巴瘤', '肝癌', '前列腺癌', '胃肠间质瘤', '乳腺癌', '结直肠癌'], hard: true, label: '癌种符合当前项目' },
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入'], hard: false, label: '经济困难（按项目）' },
      ],
      materials: [
        { name: '诊断证明、病理报告、治疗记录', note: '', required: true },
        { name: '经济困难证明', note: '', required: true },
        { name: '自费购药发票/处方', note: '医保结算发票通常不可重复用于赠药', required: true },
      ],
      steps: [
        { title: '查当前项目', detail: '官网“患者援助”栏目看药品/癌种/项目状态。' },
        { title: '按项目申请', detail: '项目官网/公众号/项目办提交材料。' },
        { title: '随访', detail: '入组后按项目要求提交生存/疗效材料。' },
      ],
      amount: '按项目：常见“自费 N 周期后赠 M 周期”；以项目手册为准。',
      deadline: '项目滚动/按协议；随时可能调整。',
      source: { title: '中国初级卫生保健基金会：患者援助', url: 'http://www.cphcf.org.cn/zgcb/channels/679_2.html', kind: 'hub', verified: '2026-11-19', note: '项目列表随协议调整；以官网当前项目为准。' },
      tags: ['基金会', '赠药', 'PAP'],
    },
    {
      key: 'aid-9958', title: '中华少年儿童慈善救助基金会 9958 儿童紧急救助', funder: '中华少年儿童慈善救助基金会', kind: '治疗费', level: '全国',
      cancerScope: ['儿童肿瘤', '白血病', '淋巴瘤'], regionScope: ['全国'],
      summary: '9958 儿童紧急救助中心为大病儿童提供救助/转介，肿瘤患儿可咨询。具体病种、年龄与材料以官网/热线当前规则为准。',
      eligibility: [
        { fact: 'age', op: 'lte', value: 18, hard: true, label: '0–18 岁儿童' },
        { fact: 'cancerType', op: 'in', value: ['儿童肿瘤', '白血病', '淋巴瘤'], hard: true, label: '儿童肿瘤/血液肿瘤' },
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入'], hard: false, label: '经济困难优先' },
      ],
      materials: [
        { name: '患儿诊断证明、病历、费用票据', note: '', required: true },
        { name: '监护人身份证、户口簿/出生证明', note: '', required: true },
        { name: '家庭经济情况证明', note: '', required: true },
      ],
      steps: [
        { title: '咨询/登记', detail: '官网/公众号/热线咨询 9958 当前救助规则。' },
        { title: '提交材料', detail: '按项目要求提交医学、监护关系与经济材料。' },
        { title: '审核/救助', detail: '审核通过后按项目拨付或转介。' },
      ],
      amount: '按项目/个案；以基金会答复为准。',
      deadline: '滚动；以官网为准。',
      source: { title: '中华少年儿童慈善救助基金会', url: 'https://www.ccafc.org.cn/', kind: 'hub', verified: '2026-11-19', note: '9958 儿童紧急救助；病种与材料以当前公告为准。' },
      tags: ['基金会', '儿童肿瘤', '9958'],
    },
    {
      key: 'aid-public-fundraising', title: '互联网公开募捐平台（水滴/轻松/腾讯公益）', funder: '民政部指定互联网募捐平台', kind: '公众筹款', level: '全国',
      cancerScope: ['全部'], regionScope: ['全国'],
      summary: '通过具备公开募捐资格的慈善组织在指定平台发起个人求助/公益项目。平台不直接给钱，需要真实材料、善款用途披露和医院证明；提现通常直接进入医院账户或监管账户。',
      eligibility: [
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入', '一般'], hard: false, label: '家庭确有医疗费用缺口' },
      ],
      materials: [
        { name: '身份证、户口簿', note: '', required: true },
        { name: '诊断证明、住院病历、费用清单', note: '', required: true },
        { name: '医院对公账户/收费证明', note: '提现用', required: true },
        { name: '家庭经济情况说明', note: '', required: true },
      ],
      steps: [
        { title: '选平台与慈善组织', detail: '确认平台具备公开募捐资格，项目有备案编号。' },
        { title: '提交材料', detail: '病情、费用、家庭情况；平台审核。' },
        { title: '发起与传播', detail: '如实披露；及时更新治疗与费用。' },
        { title: '提现与公示', detail: '善款通常直付医院；保留票据并公示。' },
      ],
      amount: '以实际筹款与平台规则为准；不得夸大、不得伪造。',
      deadline: '按平台。',
      source: { title: '民政部：互联网公开募捐信息平台', url: 'https://www.mca.gov.cn/', kind: 'hub', verified: '2026-11-19', note: '仅列具备资质的平台，不等于推荐具体项目。' },
      tags: ['众筹', '公开募捐', '材料'],
    },
    {
      key: 'aid-hospital-socialwork', title: '医院医务社工与慈善窗口', funder: '各医院/医务社工机构', kind: '信息/转介', level: '全国',
      cancerScope: ['全部'], regionScope: ['全国'],
      summary: '很多三甲医院设有医务社工部/慈善救助窗口，能帮患者对接基金会、准备材料、申请院内救助、链接交通住宿资源。先问主治医生或护士站。',
      eligibility: [
        { fact: 'treatment', op: 'in', value: ['住院治疗', '门诊放化疗', '靶向/免疫治疗', '康复随访', '安宁疗护'], hard: false, label: '正在该院治疗' },
      ],
      materials: [
        { name: '诊断证明、住院信息', note: '', required: false },
        { name: '家庭经济情况说明', note: '', required: false },
      ],
      steps: [
        { title: '问窗口', detail: '护士站/医务科/社工部询问慈善救助流程。' },
        { title: '登记需求', detail: '说明癌种、费用缺口、已申请资源。' },
        { title: '对接', detail: '由社工协助匹配基金会/院内救助。' },
      ],
      amount: '视资源；不承诺金额。',
      deadline: '住院期间尽早。',
      source: { title: '中国医院协会医务社会工作', url: 'https://www.cha.org.cn/', kind: 'hub', verified: '2026-11-19', note: '各医院设置不同，以就诊医院为准。' },
      tags: ['医务社工', '院内救助', '转介'],
    },
    {
      key: 'aid-travel', title: '异地就医交通住宿补助（部分基金会/医院）', funder: '部分基金会、医院、慈善组织', kind: '交通住宿', level: '全国',
      cancerScope: ['全部'], regionScope: ['全国'],
      summary: '部分基金会和医院对异地治疗的低收入患者提供交通、住宿或陪护补助，通常金额有限、需提前申请并有票据要求。不是全国统一政策。',
      eligibility: [
        { fact: 'income', op: 'in', value: ['低保', '特困', '低保边缘', '低收入'], hard: true, label: '低收入/困难家庭' },
        { fact: 'residence', op: 'in', value: ['异地长期居住', '异地转诊', '异地临时就医'], hard: false, label: '异地就医' },
      ],
      materials: [
        { name: '身份证、诊断证明', note: '', required: true },
        { name: '交通/住宿票据', note: '按项目要求', required: true },
        { name: '经济困难证明', note: '', required: true },
      ],
      steps: [
        { title: '问医院社工/基金会', detail: '确认是否有交通住宿补助项目。' },
        { title: '按要求保留票据', detail: '实名票、住宿发票。' },
        { title: '提交申请', detail: '按项目时限。' },
      ],
      amount: '按项目；常见几百到几千元。',
      deadline: '按项目。',
      source: { title: '中国癌症基金会等基金会公告', url: 'https://www.cfchina.org.cn/', kind: 'hub', verified: '2026-11-19', note: '非全国统一政策。' },
      tags: ['交通', '住宿', '异地'],
    },
    {
      key: 'aid-nutrition', title: '肿瘤患儿营养关爱/营养支持', funder: '北京新阳光慈善基金会等', kind: '营养', level: '全国',
      cancerScope: ['儿童肿瘤', '白血病', '淋巴瘤'], regionScope: ['全国'],
      summary: '部分基金为治疗期肿瘤患儿提供营养餐、营养制剂或营养指导，改善治疗耐受。通常与合作医院/科室对接。',
      eligibility: [
        { fact: 'age', op: 'lte', value: 18, hard: true, label: '儿童/青少年' },
        { fact: 'cancerType', op: 'in', value: ['儿童肿瘤', '白血病', '淋巴瘤'], hard: true, label: '肿瘤治疗期' },
      ],
      materials: [
        { name: '诊断证明、治疗方案', note: '', required: true },
        { name: '营养评估', note: '医院营养科', required: false },
      ],
      steps: [
        { title: '问营养科/社工', detail: '确认是否有合作项目。' },
        { title: '评估', detail: '营养风险筛查。' },
        { title: '领取/配送', detail: '按项目。' },
      ],
      amount: '按项目；以实物/餐食为主。',
      deadline: '滚动。',
      source: { title: '北京新阳光慈善基金会', url: 'https://www.isun.org/', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['儿童', '营养', '支持'],
    },
    {
      key: 'aid-mental', title: '心理支持与病友组织', funder: '各地癌症康复会、心理援助热线', kind: '心理', level: '全国',
      cancerScope: ['全部'], regionScope: ['全国'],
      summary: '癌症康复会、医院心理科、公益热线提供个体/团体心理支持、病友经验分享与照护者支持。不是现金援助，但对治疗依从和家庭照护很重要。',
      eligibility: [
        { fact: 'cancerType', op: 'notIn', value: ['其他'], hard: false, label: '患者或家属' },
      ],
      materials: [
        { name: '无需材料', note: '按热线/组织要求', required: false },
      ],
      steps: [
        { title: '找本地康复会', detail: '问医院社工/护士站，或搜索当地癌症康复会。' },
        { title: '参加活动', detail: '团体活动、病友探访、照护者课堂。' },
        { title: '需要时转介', detail: '严重焦虑抑郁转医院心理科。' },
      ],
      amount: '多为免费/低收费。',
      deadline: '长期。',
      source: { title: '中国抗癌协会康复分会', url: 'https://www.caca.org.cn/', kind: 'hub', verified: '2026-11-19', note: '' },
      tags: ['心理', '病友', '照护者'],
    },
  ]

  /* ---------------- 药品目录示例（只列常见抗肿瘤药，详情以国家目录为准） ---------------- */
  const DRUGS = [
    { key: 'drug-gemcitabine', generic: '吉西他滨', brand: '健择等', catalog: '医保乙类', cancerScope: ['胰腺癌', '肺癌', '乳腺癌'], indication: '胰腺癌一线、非小细胞肺癌、乳腺癌等（以说明书为准）', note: '乙类先自付比例按参保地；住院/门诊慢特病均可按政策结算。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-nab-paclitaxel', generic: '白蛋白紫杉醇', brand: 'Abraxane 等', catalog: '医保乙类', cancerScope: ['胰腺癌', '乳腺癌', '肺癌'], indication: '转移性胰腺癌、乳腺癌、非小细胞肺癌等', note: '部分适应症有支付限制；核对病理与既往治疗线。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-osimertinib', generic: '奥希替尼', brand: '泰瑞沙', catalog: '国谈药/乙类', cancerScope: ['肺癌'], indication: 'EGFR 突变阳性非小细胞肺癌', note: '需基因检测；双通道可及；适应症限制以目录为准。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-alectinib', generic: '阿来替尼', brand: '安圣莎', catalog: '国谈药/乙类', cancerScope: ['肺癌'], indication: 'ALK 阳性非小细胞肺癌', note: '需 ALK 检测；一线/后线适应症按目录。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-pembrolizumab', generic: '帕博利珠单抗', brand: '可瑞达', catalog: '国谈药/乙类', cancerScope: ['肺癌', '黑色素瘤', '食管癌', '结直肠癌'], indication: '多种实体瘤（按获批适应症）', note: '适应症限制严格；部分需 PD-L1 检测。', pap: '帕博利珠单抗患者援助项目（以项目官网当前公告为准）', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-nivolumab', generic: '纳武利尤单抗', brand: '欧狄沃', catalog: '国谈药/乙类', cancerScope: ['肺癌', '胃癌', '食管癌', '头颈部肿瘤'], indication: '多种实体瘤（按获批适应症）', note: '有患者援助项目，医保与赠药不可重复。', pap: '欧狄沃患者援助项目（中国癌症基金会）', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-trastuzumab', generic: '曲妥珠单抗', brand: '赫赛汀', catalog: '医保乙类', cancerScope: ['乳腺癌', '胃癌'], indication: 'HER2 阳性乳腺癌/胃癌', note: '需 HER2 检测；皮下/静脉剂型支付标准不同。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-pertuzumab', generic: '帕妥珠单抗', brand: '帕捷特', catalog: '国谈药/乙类', cancerScope: ['乳腺癌'], indication: 'HER2 阳性乳腺癌', note: '与曲妥珠单抗联用；按目录限制。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-capecitabine', generic: '卡培他滨', brand: '希罗达等', catalog: '医保甲类/乙类', cancerScope: ['结直肠癌', '乳腺癌', '胃癌'], indication: '结直肠癌、乳腺癌、胃癌等', note: '口服药；门诊开药可按门慢特/门诊统筹。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-oxaliplatin', generic: '奥沙利铂', brand: '乐沙定等', catalog: '医保甲类/乙类', cancerScope: ['结直肠癌', '胃癌', '胰腺癌'], indication: '结直肠癌、胃癌等', note: '注射剂；住院/日间化疗结算。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-sorafenib', generic: '索拉非尼', brand: '多吉美', catalog: '医保乙类', cancerScope: ['肝癌', '肾癌', '甲状腺癌'], indication: '肝癌、肾细胞癌、甲状腺癌等', note: '有赠药项目历史；现以医保和项目最新公告为准。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-lenvatinib', generic: '仑伐替尼', brand: '乐卫玛', catalog: '国谈药/乙类', cancerScope: ['肝癌', '甲状腺癌', '肾癌'], indication: '肝癌、甲状腺癌、肾细胞癌等', note: '按适应症与治疗线限制。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-imatinib', generic: '伊马替尼', brand: '格列卫等', catalog: '医保甲类/乙类', cancerScope: ['白血病', '胃肠间质瘤'], indication: '慢性髓性白血病、胃肠间质瘤', note: '长期口服；部分地区有慈善赠药衔接。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-rituximab', generic: '利妥昔单抗', brand: '美罗华等', catalog: '医保乙类', cancerScope: ['淋巴瘤', '白血病'], indication: 'CD20 阳性 B 细胞淋巴瘤、白血病', note: '需 CD20 检测；生物类似药支付标准不同。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-bortezomib', generic: '硼替佐米', brand: '万珂等', catalog: '医保乙类', cancerScope: ['骨髓瘤', '淋巴瘤'], indication: '多发性骨髓瘤、套细胞淋巴瘤', note: '注射；按适应症。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-azacitidine', generic: '阿扎胞苷', brand: '维达莎等', catalog: '医保乙类', cancerScope: ['白血病', '骨髓增生异常综合征'], indication: 'MDS、AML 等', note: '按适应症与疗程。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-etoposide', generic: '依托泊苷', brand: 'VP-16 等', catalog: '医保甲类', cancerScope: ['肺癌', '淋巴瘤', '儿童肿瘤'], indication: '小细胞肺癌、淋巴瘤、生殖细胞肿瘤等', note: '基础化疗药；价格低但需注意供应。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-cisplatin', generic: '顺铂', brand: '多种', catalog: '医保甲类', cancerScope: ['肺癌', '胃癌', '食管癌', '儿童肿瘤'], indication: '多种实体瘤', note: '基础化疗药；住院/日间化疗。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-temozolomide', generic: '替莫唑胺', brand: '泰道等', catalog: '医保乙类', cancerScope: ['脑肿瘤', '胶质瘤'], indication: '胶质母细胞瘤、间变性星形细胞瘤', note: '口服；按适应症。', source: 'https://www.nhsa.gov.cn/' },
    { key: 'drug-anlotinib', generic: '安罗替尼', brand: '福可维', catalog: '国谈药/乙类', cancerScope: ['肺癌', '软组织肉瘤', '甲状腺癌'], indication: '非小细胞肺癌、软组织肉瘤、甲状腺癌等', note: '有患者援助项目；医保与赠药不可重复。', pap: '安罗替尼患者援助项目（中国癌症基金会）', source: 'https://www.nhsa.gov.cn/' },
  ]

  /* ---------------- 地区细则示例（只列公开口径，便于展示地区差异） ---------------- */
  const INSURANCE_RULES = [
    { key: 'rule-shanghai-referral', region: '上海', category: '异地就医', title: '上海：异地转诊/备案与报销', summary: '通过“随申办”/国家医保服务平台办理异地备案；长期居住备案按本市标准，临时外出/转诊按本市规定降低比例。', detail: '门诊慢特病需先做病种认定；异地联网定点医院可在平台查询。', source: 'https://ybj.sh.gov.cn/' },
    { key: 'rule-beijing-slow', region: '北京', category: '门诊慢特病', title: '北京：门诊特殊病备案', summary: '恶性肿瘤门诊治疗可申请门诊特殊病备案，选定定点医院后按特殊病政策结算。', detail: '材料以诊断证明、病理、治疗方案为主；具体以北京市医保局为准。', source: 'https://ybj.beijing.gov.cn/' },
    { key: 'rule-guangdong-dual', region: '广东', category: '药品', title: '广东：双通道与单独支付', summary: '执行省“双通道”和单独支付药品范围，定点医院/药店双通道供药。', detail: '需外配处方与定点资格；名单按年度更新。', source: 'https://hsa.gd.gov.cn/' },
    { key: 'rule-zhejiang-slow', region: '浙江', category: '门诊慢特病', title: '浙江：门诊慢特病全省统一目录', summary: '省内门诊慢特病病种与待遇逐步统一，恶性肿瘤门诊治疗按当地规定认定。', detail: '“浙里办”可线上申请；待遇资格省内互认按最新文件。', source: 'https://ybj.zj.gov.cn/' },
    { key: 'rule-sichuan-separate', region: '四川', category: '药品', title: '四川：单行支付药品', summary: '对部分高值抗肿瘤药实行单行支付，不占住院/门诊额度。', detail: '需责任医师申请、定点机构认定；名单以省医保局为准。', source: 'https://ylbzj.sc.gov.cn/' },
    { key: 'rule-henan-assistance', region: '河南', category: '医疗救助', title: '河南：因病致贫重病患者救助', summary: '经基本医保、大病保险后个人负担仍重的，可申请因病致贫重病患者认定与救助。', detail: '向乡镇（街道）申请，收入财产核对；标准按统筹地区。', source: 'https://ylbz.henan.gov.cn/' },
    { key: 'rule-shandong-disability', region: '山东', category: '残疾补贴', title: '山东：残疾人两项补贴', summary: '困难残疾人生活补贴与重度残疾人护理补贴按省定标准分档发放，可与低保同时享受。', detail: '向户籍地乡镇（街道）申请；标准按最新文件。', source: 'http://mzt.shandong.gov.cn/' },
    { key: 'rule-jiangsu-huiminbao', region: '江苏', category: '商保', title: '江苏：惠民保与补充医疗', summary: '各设区市有本地惠民保产品，既往症可投保但赔付比例/免赔额不同。', detail: '以当地产品条款为准；先医保结算再理赔。', source: 'https://ybj.jiangsu.gov.cn/' },
  ]

  /* ---------------- 两套合成档案 ---------------- */
  const PROFILE_A = {
    key: 'demo-a', isDemo: true, name: '林女士（合成示例 A）', tag: '刚确诊 · 记录少 · 多处未知',
    headline: '46 岁，胰腺癌术后第 1 个月，职工医保，上海参保，正在准备第一次化疗。',
    facts: {
      cancerType: '胰腺癌', region: '上海', hospital: '上海某三甲医院（合成示例）', insurance: '职工医保', age: 46,
      disability: '未评定', income: '一般', hukou: '本地户籍', treatment: '住院治疗',
      residence: '本地', commercial: '不清楚', huiminbao: '不清楚', employment: '病假中', functionLimitation: '不清楚', pensionYears: '', annualSelfPay: '',
    },
    meta: '合成示例：刚确诊，很多政策信息还没确认；用于演示“新患者从空白开始”的路径。',
    actionPlan: '若出现发热 ≥38.5℃ 或持续呕吐，联系肿瘤科值班台（示例）；具体以医生书面医嘱为准。',
    applications: [
      { id: 'app-a-1', targetKey: 'slow-malignant', targetType: 'policy', title: '恶性肿瘤门诊慢特病待遇认定', status: '准备材料', startedOn: '2026-11-16', dueOn: '2026-12-15', note: '缺病理报告复印件；医院医保办说可以线上提交。', private: false },
    ],
    entries: [
      { id: 'e-a-1', kind: 'document', date: '2026-11-15', title: '病理报告（待复印）', text: '出院时只拿了出院小结，病理报告要去病案室复印。', private: false, source: '本人记录' },
      { id: 'e-a-2', kind: 'question', date: '2026-11-16', title: '要问医保办的三件事', text: '1) 门慢特认定能不能在医院办；2) 异地转诊要不要先开证明；3) 大病保险要不要单独申请。', private: false, source: '本人记录' },
      { id: 'e-a-3', kind: 'contact', date: '2026-11-16', title: '医院医保办', text: '门诊楼 1 层 8 号窗口，工作日上午。', private: false, source: '本人记录' },
      { id: 'e-a-4', kind: 'mind', date: '2026-11-17', title: '怕拖累家里', text: '不想让女儿知道费用的事。', private: true, source: '本人记录' },
      { id: 'e-a-5', kind: 'expense', date: '2026-11-15', title: '第一次住院费用', text: '住院总费用 6.8 万；票据已装文件袋。', private: false, source: '医保结算单', data: { total: 68000, insurancePay: 49000, commercialPay: 0, fundPay: 0, selfPay: 19000, hospital: '上海某三甲医院（合成示例）', year: 2026 } },
    ],
    savedPolicies: ['yidi-longterm', 'slow-malignant'],
    savedTrials: [],
  }

  const PROFILE_B = {
    key: 'demo-b', isDemo: true, name: '周先生（合成示例 B）', tag: '长期随访 · 记录多 · 异地治疗',
    headline: '58 岁，肺癌 3 年，城乡居民医保（河南），异地长期居住在上海，二级残疾，低保边缘。',
    facts: {
      cancerType: '肺癌', region: '河南', hospital: '上海某肿瘤专科医院（合成示例）', insurance: '城乡居民医保', age: 58,
      disability: '二级', income: '低保边缘', hukou: '本地户籍', treatment: '门诊放化疗',
      residence: '异地长期居住', commercial: '有', huiminbao: '有', employment: '病退/退休', functionLimitation: '有', pensionYears: 30, annualSelfPay: 3.3,
    },
    meta: '合成示例：长期治疗，已有多项申请与记录；用于演示切换档案、台账与私密过滤。',
    actionPlan: '按医生给的复诊表执行；出现咯血或气促加重，联系呼吸科/肿瘤科（示例）。',
    applications: [
      { id: 'app-b-1', targetKey: 'yidi-longterm', targetType: 'policy', title: '跨省异地长期居住备案', status: '已通过', startedOn: '2023-09-01', dueOn: '2023-09-03', note: '已备案，就医地上海；住院直接结算。', private: false },
      { id: 'app-b-2', targetKey: 'slow-malignant', targetType: 'policy', title: '恶性肿瘤门诊慢特病认定', status: '已通过', startedOn: '2023-09-10', dueOn: '2023-10-08', note: '河南参保地认定；上海门诊放化疗按病种结算。', private: false },
      { id: 'app-b-3', targetKey: 'disability-nursing', targetType: 'policy', title: '重度残疾人护理补贴', status: '审核中', startedOn: '2026-10-20', dueOn: '2026-12-01', note: '户籍地街道已受理，等民政审定。', private: false },
      { id: 'app-b-4', targetKey: 'aid-cfchina-pap', targetType: 'aid', title: '中国癌症基金会患者援助项目（赠药）', status: '需补材料', startedOn: '2026-10-25', dueOn: '2026-11-30', note: '缺街道低收入证明原件；自费发票已备。', private: false },
      { id: 'app-b-5', targetKey: 'commercial-huiminbao', targetType: 'policy', title: '惠民保二次理赔', status: '已提交', startedOn: '2026-11-05', dueOn: '2026-12-05', note: '线上提交，等审核；注意既往症比例。', private: false },
      { id: 'app-b-6', targetKey: 'tax-medical-deduction', targetType: 'policy', title: '个税大病医疗专项附加扣除', status: '准备材料', startedOn: '2026-11-10', dueOn: '2027-06-30', note: '等年度费用汇总，明年汇算时填报。', private: false },
    ],
    entries: [
      { id: 'e-b-1', kind: 'application', date: '2026-10-25', title: '赠药项目补材料', text: '街道说低收入证明要 3 个工作日；先把发票和病理复印件寄过去。', private: false, source: '项目办电话' },
      { id: 'e-b-2', kind: 'expense', date: '2026-11-02', title: '10 月门诊放化疗费用', text: '总费用 1.42 万，医保统筹支付 1.01 万，大病保险 0.08 万，自付 0.33 万。', private: false, source: '医保结算单', data: { total: 14200, insurancePay: 10100, commercialPay: 800, fundPay: 0, selfPay: 3300, hospital: '上海某肿瘤专科医院（合成示例）', year: 2026 } },
      { id: 'e-b-3', kind: 'document', date: '2026-09-18', title: '残疾人证（二级）', text: '2024 年评定，肢体二级；护理补贴申请用。', private: false, source: '残联' },
      { id: 'e-b-4', kind: 'note', date: '2026-11-08', title: '惠民保理赔注意', text: '客服说既往症免赔额 2 万，比例 30%；要把医保结算单和费用清单一起上传。', private: false, source: '客服电话' },
      { id: 'e-b-5', kind: 'contact', date: '2026-10-20', title: '户籍地街道民政窗口', text: '王老师，0394-xxxxxxx（示例）；周一至周五上午。', private: false, source: '本人记录' },
      { id: 'e-b-6', kind: 'timeline', date: '2023-08-15', title: '确诊', text: '体检发现肺部阴影，穿刺确诊肺腺癌。', private: false, source: '病历' },
      { id: 'e-b-7', kind: 'question', date: '2026-11-12', title: '下次复诊问医生', text: '1) 现在能不能减量；2) 临床试验有没有适合的；3) 营养支持要不要加。', private: false, source: '本人记录' },
      { id: 'e-b-8', kind: 'mind', date: '2026-11-14', title: '夜里睡不好', text: '担心耐药，也担心钱。不想让老伴一个人扛。', private: true, source: '本人记录' },
      { id: 'e-b-9', kind: 'application', date: '2026-10-20', title: '护理补贴已受理', text: '街道收了材料，说等民政审定，预计 12 月初。', private: false, source: '街道回执' },
      { id: 'e-b-10', kind: 'expense', date: '2023-09-05', title: '首次住院费用', text: '总费用 9.6 万，医保+大病保险后自付 2.7 万。', private: false, source: '结算单', data: { total: 96000, insurancePay: 69000, commercialPay: 0, fundPay: 0, selfPay: 27000, hospital: '河南某三甲医院（合成示例）', year: 2023 } },
    ],
    savedPolicies: ['yidi-longterm', 'settlement-outpatient-slow', 'aid-cfchina-pap', 'disability-nursing', 'commercial-huiminbao'],
  }

  /* ---------------- 地区政策入口（按国家/城市分类，点击打开官方入口） ----------------
   * 定位：这是“办事入口目录”，不是“匹配轴”。匹配仍按档案里的参保地；
   * 城市页提供医保/政务/民政/残联四个官方入口 + 站内检索关键词，避免深链失效。
   * 每个链接带 verified 与脚本检测状态；412/000 表示反爬或脚本不可达，浏览器仍可尝试。
   */

  /* ---------------- 心理支持 / 安宁疗护 / 哀伤支持 ----------------
   * 只收公开可核对的公益热线与组织；不是医疗机构，不替代急诊/精神科。
   * 危机情况：12356、120、110，或就近急诊。
   */
  const PSYCH_SUPPORT = [
    {
      key: 'psych-xiaoxinbao', type: 'psych-community', featured: true,
      title: '小馨宝社区 · 跨癌种心理公益社区（小胰宝姊妹项目）',
      org: '小X宝社区（Heartie）',
      cancerScope: ['全部癌种'], phone: '', email: '', hours: '公众号/心理沙龙/直播', area: '全国 / 线上',
      summary: '小胰宝社区的姊妹项目，专注跨癌种心理支持：心理科普、幽谷伴行公益心理沙龙、心理团课/直播与 AI 心理支持；公益、不向病人收费。',
      joinGuide: [
        '微信搜索并关注公众号「小X宝社区」或「小胰宝助手」',
        '在公众号查看“心理板块/幽谷伴行”心理沙龙与直播报名',
      ],
      online: [
        { label: '小X宝社区官网', url: 'https://info.xiao-x-bao.com.cn/' },
        { label: '微信公众号：小X宝社区 / 小胰宝助手', path: '关注后查看心理板块' },
      ],
      source: 'https://info.xiao-x-bao.com.cn/',
    },
    {
      key: 'psych-12356', type: 'hotline', title: '全国心理援助热线 12356', org: '国家卫生健康委', phone: '12356', hours: '7×24 小时', area: '全国',
      summary: '全国统一心理援助热线，提供心理健康科普、情绪疏导与危机干预；公益免费，仅承担通讯费。',
      online: [], source: 'https://www.nhc.gov.cn/xcs/c100122/202412/01fe4c5b70b149cd86ce685893f87adb.shtml',
    },
    {
      key: 'psych-hope24', type: 'hotline', title: '希望24热线', org: '希望24热线志愿服务中心', phone: '400-161-9995', hours: '7×24 小时', area: '全国',
      summary: '生命危机干预热线，也覆盖抑郁、家庭与情绪困扰；接线员为心理咨询师志愿者。',
      online: [{ label: '官网', url: 'http://www.hope9995.com/' }], source: 'http://www.hope9995.com/',
    },
    {
      key: 'psych-bj-crisis', type: 'hotline', title: '北京心理危机研究与干预中心', org: '北京回龙观医院', phone: '010-82951332', hours: '24 小时', area: '北京/全国',
      summary: '心理危机干预与自杀预防热线；外地也可拨打咨询。',
      online: [{ label: '官网', url: 'https://www.crisis.org.cn/' }], source: 'https://www.crisis.org.cn/',
    },
    {
      key: 'psych-aipu', type: 'org', title: '北京爱谱癌症患者关爱基金会', org: '爱谱基金会', phone: '', hours: '工作日', area: '全国',
      summary: '面向癌症患者的人文关怀、心理疏导、康复支持；“健康有心”乳腺癌心理关爱项目。',
      online: [{ label: '官网', url: 'https://www.aipufd.com/' }], source: 'https://www.aipufd.com/',
    },
    {
      key: 'psych-caca', type: 'org', title: '中国抗癌协会康复分会 / 各地癌症康复会', org: '中国抗癌协会', phone: '', hours: '按当地', area: '全国',
      summary: '病友组织、康复活动、经验分享与心理支持；具体活动联系当地癌症康复会。',
      online: [{ label: '官网', url: 'http://www.caca.org.cn/' }], source: 'http://www.caca.org.cn/',
    },
    {
      key: 'psych-isun', type: 'org', title: '新阳光慈善基金会（社工/心理支持）', org: '北京新阳光慈善基金会', phone: '010-88121028；400-006-2988', hours: '工作日 9:00–17:30', area: '全国',
      summary: '患者支持热线、社工评估、心理支持与救助转介；白血病/血液肿瘤/儿童实体瘤为主。',
      online: [{ label: '官网', url: 'https://www.isun.org/' }], source: 'https://www.isun.org/',
    },
    {
      key: 'hospice-calc', type: 'hospice', title: '中国生命关怀协会', org: 'CALC', phone: '010-53683330', hours: '工作日', area: '全国',
      summary: '安宁疗护培训、生命关怀、机构网络与行业倡导；不直接提供病床。',
      online: [{ label: '官网', url: 'http://www.cncalc.com.cn/' }], source: 'http://www.cncalc.com.cn/',
    },
    {
      key: 'hospice-shouqianshou', type: 'hospice', title: '上海手牵手生命关爱发展中心', org: '手牵手', phone: '021-58392908', hours: '工作日', area: '上海/线上',
      summary: '临终关怀、病房/居家安宁服务、志愿者培训；设有“临终·哀伤与其他”家庭辅导会。',
      online: [{ label: '官网', url: 'http://www.hihcc.org/' }], source: 'http://www.hihcc.org/',
    },
    {
      key: 'hospice-sfy', type: 'hospice', title: '北京十方缘老人心灵呵护中心 / 基金会', org: '十方缘', phone: '010-60205719', hours: '工作日', area: '北京/全国',
      summary: '临终老人心灵呵护、志愿者陪伴；不分析、不评判、不下定义。',
      online: [{ label: '官网', url: 'http://www.sfyfoundation.com/' }], source: 'http://www.sfyfoundation.com/',
    },
    {
      key: 'hospice-rong', type: 'hospice', title: '荣基金“圆满人生”安宁项目', org: '北京荣德利生慈善基金会', phone: '010-64281952', hours: '工作日', area: '全国',
      summary: '安宁疗护专业研究、人才培养、生命教育与社区宣教。',
      online: [{ label: '官网', url: 'https://rongfoundation.com/' }], source: 'https://rongfoundation.com/',
    },
    {
      key: 'advance-lwpa', type: 'advance', title: '北京生前预嘱推广协会（选择与尊严）', org: 'LWPA', phone: '电话暂不可用；邮箱 lwpa@lwpa.org.cn', hours: '邮件/公众号', area: '全国',
      summary: '推广生前预嘱《我的五个愿望》、尊严死与安宁疗护倡导；不提供医疗处置。',
      online: [{ label: '官网“选择与尊严”', url: 'https://www.lwpa.org.cn/' }], source: 'https://www.lwpa.org.cn/',
    },
    {
      key: 'grief-shouqianshou', type: 'grief', title: '手牵手“临终·哀伤与其他”家庭辅导会', org: '手牵手', phone: '021-58392908', hours: '按活动预约', area: '上海/线上',
      summary: '面向有重症/临终者的家庭、丧亲者、死亡焦虑家庭；线下或线上咨询。',
      online: [{ label: '公众号预约', url: 'http://www.hihcc.org/' }], source: 'http://www.hihcc.org/',
    },
    {
      key: 'grief-sfy', type: 'grief', title: '十方缘心灵呵护 / 哀伤陪伴', org: '十方缘', phone: '010-60205719', hours: '按当地', area: '北京/全国',
      summary: '临终与丧亲家庭陪伴、志愿者心灵呵护；以倾听和陪伴为主。',
      online: [{ label: '官网', url: 'http://www.sfyfoundation.com/' }], source: 'http://www.sfyfoundation.com/',
    },
  ]

  const REGION_HUBS = [
    {
      key: 'national', name: '全国', province: '—', level: '国家', type: 'national',
      summary: '国家层面的医保、救助、残疾、个税、药品目录与临床试验入口；全国通用政策先看这里。',
      hotlines: [
        { label: '医保服务热线', number: '12393', note: '异地就医、门慢特、目录咨询' },
        { label: '政务服务热线', number: '12345', note: '转当地医保/民政/残联' },
        { label: '残疾人服务热线', number: '12385', note: '残疾人证、两项补贴' },
        { label: '纳税服务热线', number: '12366', note: '大病医疗专项附加扣除' },
        { label: '银行保险投诉', number: '12378', note: '商保理赔纠纷' },
      ],
      onlineConsult: [
        { label: '国家医保服务平台', url: 'https://fuwu.nhsa.gov.cn/' },
        { label: '国家医保局官网', url: 'https://www.nhsa.gov.cn/' },
      ],
      portals: [
        { category: '医保', title: '国家医疗保障局', url: 'https://www.nhsa.gov.cn/', note: '政策文件、异地就医、药品目录、双通道', verified: '2026-11-19', status: '200' },
        { category: '医保', title: '国家医保服务平台', url: 'https://fuwu.nhsa.gov.cn/', note: '异地备案、门慢特资格、年度费用汇总查询', verified: '2026-11-19', status: '200' },
        { category: '政务', title: '中国政府网', url: 'https://www.gov.cn/', note: '国务院文件、医疗救助与个税政策', verified: '2026-11-19', status: '200' },
        { category: '民政', title: '民政部', url: 'https://www.mca.gov.cn/', note: '低保、特困、两项补贴、慈善政策', verified: '2026-11-19', status: '200' },
        { category: '残联', title: '中国残疾人联合会', url: 'https://www.cdpf.org.cn/', note: '残疾人证、两项补贴、辅具、康复', verified: '2026-11-19', status: '200' },
        { category: '税务', title: '国家税务总局', url: 'https://www.chinatax.gov.cn/', note: '大病医疗专项附加扣除、年度汇算', verified: '2026-11-19', status: '200' },
        { category: '药品', title: '国家药品监督管理局', url: 'https://www.nmpa.gov.cn/', note: '药品审批、临床试验法规', verified: '2026-11-19', status: '412（反爬，浏览器可试）' },
      ],
      keywords: ['异地就医备案', '门诊慢特病', '大病保险', '医疗救助', '残疾人两项补贴', '个税大病医疗', '医保目录', '双通道'],
      ruleKeys: [],
    },
    {
      key: 'shanghai', name: '上海', province: '上海', level: '直辖市', type: 'municipality',
      summary: '上海参保人：异地就医备案、门诊慢特病、医疗救助、残疾人两项补贴的市级入口。',
      hotlines: [
        { label: '医保服务热线', number: '12393', note: '异地就医、门慢特、医疗救助' },
        { label: '市民服务热线', number: '021-12345', note: '转医保/民政/残联' },
        { label: '社区事务受理热线', number: '962200', note: '社区事务受理中心地址/事项咨询' },
        { label: '残疾人服务热线', number: '12385', note: '残疾人证、两项补贴' },
      ],
      onlineConsult: [
        { label: '随申办', url: 'https://zwdt.sh.gov.cn/' },
        { label: '上海市医保局', url: 'https://ybj.sh.gov.cn/' },
      ],
      portals: [
        { category: '医保', title: '上海市医疗保障局', url: 'https://ybj.sh.gov.cn/', note: '异地就医、门慢特、医疗救助政策与办事入口', verified: '2026-11-19', status: '200' },
        { category: '政务', title: '上海一网通办', url: 'https://zwdt.sh.gov.cn/', note: '医保备案、补贴申请等政务事项', verified: '2026-11-19', status: '200' },
        { category: '民政', title: '上海市民政局', url: 'https://mzj.sh.gov.cn/', note: '社会救助、低保、两项补贴', verified: '2026-11-19', status: '200' },
        { category: '残联', title: '上海市残疾人联合会', url: 'https://www.shdpf.org.cn/', note: '残疾人证、两项补贴、辅具、康复', verified: '2026-11-19', status: '200' },
      ],
      keywords: ['异地就医备案', '门诊慢特病认定', '医疗救助', '残疾人两项补贴', '长护险'],
      ruleKeys: ['rule-shanghai-referral'],
    },
    {
      key: 'beijing', name: '北京', province: '北京', level: '直辖市', type: 'municipality',
      summary: '北京参保人：门诊特殊病备案、异地就医、医疗救助与残疾人两项补贴的市级入口。',
      hotlines: [
        { label: '市医保局', number: '010-55528991', note: '门诊特殊病、异地就医' },
        { label: '市民服务热线', number: '010-12345', note: '转医保/民政/残联' },
        { label: '残疾人服务热线', number: '12385', note: '残疾人证、两项补贴' },
      ],
      onlineConsult: [
        { label: '北京医保公共服务平台', url: 'http://fw.ybj.beijing.gov.cn/' },
        { label: '北京市医保局', url: 'https://ybj.beijing.gov.cn/' },
      ],
      portals: [
        { category: '医保', title: '北京市医疗保障局', url: 'https://ybj.beijing.gov.cn/', note: '门诊特殊病、异地就医、医疗救助', verified: '2026-11-19', status: '200' },
        { category: '政务', title: '北京市政务服务网', url: 'https://banshi.beijing.gov.cn/', note: '医保备案、补贴申请等政务事项', verified: '2026-11-19', status: '200' },
        { category: '民政', title: '北京市民政局', url: 'https://mzj.beijing.gov.cn/', note: '社会救助、低保、两项补贴', verified: '2026-11-19', status: '200' },
        { category: '残联', title: '北京市残疾人联合会', url: 'https://www.bdpf.org.cn/', note: '残疾人证、两项补贴、辅具、康复', verified: '2026-11-19', status: '200' },
      ],
      keywords: ['门诊特殊病备案', '异地就医备案', '医疗救助', '残疾人两项补贴'],
      ruleKeys: ['rule-beijing-slow'],
    },
    {
      key: 'guangzhou', name: '广州', province: '广东', level: '地级市', type: 'city',
      summary: '广州参保人：广东医保双通道/单独支付、异地就医、医疗救助与两项补贴入口。',
      hotlines: [
        { label: '医保服务热线', number: '12393', note: '异地就医、门慢特、双通道' },
        { label: '市政务服务热线', number: '020-12345', note: '转医保/民政/残联' },
        { label: '残疾人服务热线', number: '12385', note: '残疾人证、两项补贴' },
      ],
      onlineConsult: [
        { label: '广东政务服务网', url: 'http://www.gdzwfw.gov.cn/' },
        { label: '广州市医保专栏', url: 'https://www.gz.gov.cn/gzsylbzj/' },
      ],
      portals: [
        { category: '医保', title: '广州市医疗保障局（广州市政府专栏）', url: 'https://www.gz.gov.cn/gzsylbzj/', note: '广州医保政策、办事指南、定点查询', verified: '2026-11-19', status: '200' },
        { category: '政务', title: '广东政务服务网', url: 'http://www.gdzwfw.gov.cn/', note: '医保备案、补贴申请等政务事项', verified: '2026-11-19', status: '200' },
        { category: '民政', title: '广州市民政局', url: 'http://mzj.gz.gov.cn/', note: '社会救助、低保、两项补贴', verified: '2026-11-19', status: '200' },
        { category: '残联', title: '广州市残疾人联合会', url: 'https://www.gzdpf.org.cn/', note: '残疾人证、两项补贴、辅具、康复', verified: '2026-11-19', status: '200' },
      ],
      keywords: ['异地就医备案', '门诊慢特病', '双通道', '医疗救助', '残疾人两项补贴', '惠民保'],
      ruleKeys: ['rule-guangdong-dual'],
    },
    {
      key: 'shenzhen', name: '深圳', province: '广东', level: '地级市', type: 'city',
      summary: '深圳参保人：深圳医保、广东双通道、异地就医、医疗救助与两项补贴入口。',
      hotlines: [
        { label: '医保服务热线', number: '12393', note: '异地就医、门慢特、双通道' },
        { label: '市政务服务热线', number: '0755-12345', note: '转医保/民政/残联' },
        { label: '残疾人服务热线', number: '12385', note: '残疾人证、两项补贴' },
      ],
      onlineConsult: [
        { label: '深圳市政府', url: 'https://www.sz.gov.cn/' },
        { label: '深圳市医保局', url: 'https://hsa.sz.gov.cn/' },
      ],
      portals: [
        { category: '医保', title: '深圳市医疗保障局', url: 'https://hsa.sz.gov.cn/', note: '深圳医保政策、异地就医、门诊慢特病', verified: '2026-11-19', status: '200' },
        { category: '政务', title: '深圳市人民政府', url: 'https://www.sz.gov.cn/', note: '政务办事、政策查询', verified: '2026-11-19', status: '200' },
        { category: '民政', title: '深圳市民政局', url: 'https://mzj.sz.gov.cn/', note: '社会救助、低保、两项补贴', verified: '2026-11-19', status: '200' },
        { category: '残联', title: '深圳市残疾人联合会', url: 'http://www.cjr.org.cn/', note: '残疾人证、两项补贴、辅具、康复', verified: '2026-11-19', status: '200' },
      ],
      keywords: ['异地就医备案', '门诊慢特病', '双通道', '医疗救助', '残疾人两项补贴', '深圳惠民保'],
      ruleKeys: ['rule-guangdong-dual'],
    },
    {
      key: 'chengdu', name: '成都', province: '四川', level: '地级市', type: 'city',
      summary: '成都参保人：四川单行支付/特药、异地就医、医疗救助与两项补贴入口。',
      hotlines: [
        { label: '医保服务热线', number: '12393', note: '异地就医、门慢特、单行支付' },
        { label: '市政务服务热线', number: '028-12345', note: '转医保/民政/残联' },
        { label: '残疾人服务热线', number: '12385', note: '残疾人证、两项补贴' },
      ],
      onlineConsult: [
        { label: '四川政务服务网', url: 'https://www.sczwfw.gov.cn/' },
        { label: '成都市医保局', url: 'https://cdyb.chengdu.gov.cn/' },
      ],
      portals: [
        { category: '医保', title: '成都市医疗保障局', url: 'https://cdyb.chengdu.gov.cn/', note: '成都医保政策、办事指南（脚本检测 412，浏览器可试）', verified: '2026-11-19', status: '412（反爬，浏览器可试）' },
        { category: '政务', title: '四川政务服务网', url: 'https://www.sczwfw.gov.cn/', note: '医保备案、补贴申请等政务事项', verified: '2026-11-19', status: '200' },
        { category: '民政', title: '成都市民政局', url: 'http://cdmzj.chengdu.gov.cn/', note: '社会救助、低保、两项补贴（脚本检测 412）', verified: '2026-11-19', status: '412（反爬，浏览器可试）' },
        { category: '残联', title: '成都市残疾人联合会', url: 'http://www.cdcl.org.cn/', note: '残疾人证、两项补贴、康复救助', verified: '2026-11-19', status: '200' },
      ],
      keywords: ['异地就医备案', '门诊慢特病', '单行支付', '医疗救助', '残疾人两项补贴'],
      ruleKeys: ['rule-sichuan-separate'],
    },
    {
      key: 'wuhan', name: '武汉', province: '湖北', level: '地级市', type: 'city',
      summary: '武汉参保人：湖北医保、异地就医、医疗救助与两项补贴入口。',
      hotlines: [
        { label: '市医保局', number: '027-83618952', note: '医保政策/办事咨询' },
        { label: '医保服务热线', number: '12393', note: '异地就医、门慢特' },
        { label: '市政务服务热线', number: '027-12345', note: '转民政/残联' },
        { label: '残疾人服务热线', number: '12385', note: '残疾人证、两项补贴' },
      ],
      onlineConsult: [
        { label: '湖北政务服务网', url: 'https://zwfw.hubei.gov.cn/' },
        { label: '武汉市医保局', url: 'https://ybj.wuhan.gov.cn/' },
      ],
      portals: [
        { category: '医保', title: '武汉市医疗保障局', url: 'https://ybj.wuhan.gov.cn/', note: '武汉医保政策、办事指南', verified: '2026-11-19', status: '200' },
        { category: '政务', title: '湖北政务服务网', url: 'https://zwfw.hubei.gov.cn/', note: '医保备案、补贴申请等政务事项', verified: '2026-11-19', status: '200' },
        { category: '民政', title: '武汉市民政局', url: 'https://mzj.wuhan.gov.cn/', note: '社会救助、低保、两项补贴', verified: '2026-11-19', status: '200' },
        { category: '残联', title: '武汉市残疾人联合会', url: 'http://www.whdpf.org.cn/', note: '残疾人证、两项补贴、康复', verified: '2026-11-19', status: '200' },
      ],
      keywords: ['异地就医备案', '门诊慢特病', '医疗救助', '残疾人两项补贴'],
      ruleKeys: [],
    },
    {
      key: 'taiyuan', name: '太原', province: '山西', level: '地级市', type: 'city',
      summary: '太原参保人：山西医保、异地就医、医疗救助与两项补贴入口。',
      hotlines: [
        { label: '医保服务热线', number: '12393', note: '异地就医、门慢特' },
        { label: '市政务服务热线', number: '0351-12345', note: '转医保/民政/残联' },
        { label: '残疾人服务热线', number: '12385', note: '残疾人证、两项补贴' },
      ],
      onlineConsult: [
        { label: '山西政务服务网', url: 'https://www.sxzwfw.gov.cn/' },
        { label: '太原市医保局', url: 'https://ybzx.taiyuan.gov.cn/' },
      ],
      portals: [
        { category: '医保', title: '太原市医疗保障局', url: 'https://ybzx.taiyuan.gov.cn/', note: '太原医保政策、办事指南', verified: '2026-11-19', status: '200' },
        { category: '政务', title: '山西政务服务网', url: 'https://www.sxzwfw.gov.cn/', note: '医保备案、补贴申请等政务事项', verified: '2026-11-19', status: '200' },
        { category: '民政', title: '太原市民政局', url: 'https://mzj.taiyuan.gov.cn/', note: '社会救助、低保、两项补贴', verified: '2026-11-19', status: '200' },
        { category: '残联', title: '太原市残疾人联合会（市政府栏目）', url: 'https://taiyuan.gov.cn/tyscjrlhh.html', note: '残疾人证、两项补贴、康复', verified: '2026-11-19', status: '200' },
      ],
      keywords: ['异地就医备案', '门诊慢特病', '医疗救助', '残疾人两项补贴'],
      ruleKeys: [],
    },
    {
      key: 'xian', name: '西安', province: '陕西', level: '地级市', type: 'city',
      summary: '西安参保人：陕西医保、异地就医、医疗救助与两项补贴入口。',
      hotlines: [
        { label: '市医保局', number: '029-67095970', note: '医保政策/办事咨询' },
        { label: '医保服务热线', number: '12393', note: '异地就医、门慢特' },
        { label: '市政务服务热线', number: '029-12345', note: '转民政/残联' },
        { label: '残疾人服务热线', number: '12385', note: '残疾人证、两项补贴' },
      ],
      onlineConsult: [
        { label: '陕西政务服务网', url: 'https://www.sxzwfw.gov.cn/' },
        { label: '西安市医保局', url: 'https://ybj.xa.gov.cn/' },
      ],
      portals: [
        { category: '医保', title: '西安市医疗保障局', url: 'https://ybj.xa.gov.cn/', note: '西安医保政策、办事指南', verified: '2026-11-19', status: '200' },
        { category: '政务', title: '陕西政务服务网', url: 'https://www.sxzwfw.gov.cn/', note: '医保备案、补贴申请等政务事项', verified: '2026-11-19', status: '200' },
        { category: '民政', title: '西安市民政局', url: 'https://mzj.xa.gov.cn/', note: '社会救助、低保、两项补贴', verified: '2026-11-19', status: '200' },
        { category: '残联', title: '西安市残疾人联合会', url: 'http://www.xa-dpf.org.cn/', note: '残疾人证、两项补贴、康复', verified: '2026-11-19', status: '200' },
      ],
      keywords: ['异地就医备案', '门诊慢特病', '医疗救助', '残疾人两项补贴'],
      ruleKeys: [],
    },
  ]

  const REGION_CITY_PROVINCE = {
    '全国': null,
    '上海': '上海', '北京': '北京', '广州': '广东', '深圳': '广东',
    '成都': '四川', '武汉': '湖北', '太原': '山西', '西安': '陕西',
  }


  /* ---------------- 办理对象与线上线下入口 ----------------
   * 患者最关心的不是“政策名”，而是“去哪个窗口/点哪个入口”。
   * target = 主要办理对象；community = 是否可在上海街道社区事务受理服务中心办理；
   * online/offline = 明确路径；具体材料以窗口/官网最新清单为准。
   */
  const CATEGORY_HANDLING = {
    insurance: {
      target: '社区事务受理服务中心 / 医保经办机构',
      mode: '线上+线下',
      community: true,
      shanghaiNote: '上海：多数医保备案、门慢特登记可在街道社区事务受理服务中心办理；线上走“随申办”或国家医保服务平台。',
      online: [
        { label: '国家医保服务平台 APP', path: '异地备案 / 门慢特资格 / 年度费用汇总' },
        { label: '随申办（上海）', path: '搜索“医保服务”或具体事项' },
      ],
      offline: [
        { label: '街道社区事务受理服务中心', path: '户籍地/居住地街道', note: '身份证、社保卡、诊断/备案材料；以窗口清单为准' },
      ],
    },
    critical: {
      target: '街道社区事务受理服务中心 / 民政、医保经办',
      mode: '线上+线下',
      community: true,
      shanghaiNote: '上海：医疗救助、因病致贫认定通常在街道社区事务受理服务中心受理，民政/医保按职责审核。',
      online: [
        { label: '随申办（上海）', path: '搜索“医疗救助”或“社会救助”' },
        { label: '国家医保服务平台 APP', path: '年度费用汇总 / 结算单查询' },
      ],
      offline: [
        { label: '街道社区事务受理服务中心', path: '户籍地/居住地街道', note: '身份证、医保结算单、发票、费用清单、经济状况证明' },
      ],
    },
    disability: {
      target: '街道社区事务受理服务中心 / 残联',
      mode: '线上+线下',
      community: true,
      shanghaiNote: '上海：残疾人证申请、两项补贴、辅具申请通常在街道社区事务受理服务中心受理，残联审核。',
      online: [
        { label: '随申办（上海）', path: '搜索“残疾人证”“两项补贴”' },
        { label: '国家政务服务平台', path: '跨省通办 → 残疾人两项补贴' },
      ],
      offline: [
        { label: '街道社区事务受理服务中心 / 街道残联', path: '户籍地街道', note: '身份证、户口簿、残疾人证、低保证明/经济状况证明' },
      ],
    },
    fund: {
      target: '基金会项目办 / 医院医务社工',
      mode: '线上（部分需医院社工转介）',
      community: false,
      online: [
        { label: '基金会官网/公众号', path: '项目公告 → 患者申请通道' },
      ],
      offline: [
        { label: '医院医务社工 / 慈善窗口', path: '就诊医院', note: '诊断证明、治疗记录、经济证明、自费发票' },
      ],
    },
    drug: {
      target: '定点医院医保办 / 双通道药店',
      mode: '线上查询 + 线下购药',
      community: false,
      online: [
        { label: '国家医保服务平台 APP', path: '药品目录查询 / 国谈药配备机构查询' },
      ],
      offline: [
        { label: '定点医院药房 / 双通道药店', path: '就诊医院或医保定点药店', note: '外配处方、医保凭证；以医院/药店要求为准' },
      ],
    },
    commercial: {
      target: '保险公司 / 惠民保公众号',
      mode: '线上+线下',
      community: false,
      online: [
        { label: '保险公司公众号/APP', path: '理赔报案 → 上传材料' },
      ],
      offline: [
        { label: '保险公司柜面', path: '保单服务网点', note: '保单、医保结算单、发票、费用清单、病历' },
      ],
    },
    tax: {
      target: '个人所得税 APP / 单位人事',
      mode: '线上',
      community: false,
      online: [
        { label: '个人所得税 APP', path: '专项附加扣除 → 大病医疗' },
        { label: '国家医保服务平台 APP', path: '年度费用汇总查询' },
      ],
      offline: [
        { label: '办税服务厅', path: '主管税务机关', note: '如需更正申报或人工咨询' },
      ],
    },
  }

  const HANDLING_OVERRIDES = {
    'yidi-longterm': { target: '社区事务受理服务中心 / 医保经办机构', online: [{ label: '国家医保服务平台 APP', path: '异地备案 → 跨省异地就医备案 → 异地长期居住人员' }, { label: '随申办（上海）', path: '搜索“异地就医备案”' }] },
    'yidi-temporary': { target: '社区事务受理服务中心 / 医保经办机构', online: [{ label: '国家医保服务平台 APP', path: '异地备案 → 跨省临时外出就医人员' }, { label: '随申办（上海）', path: '搜索“异地就医备案”' }] },
    'yidi-referral': { target: '参保地医院转诊窗口 / 医保经办', online: [{ label: '国家医保服务平台 APP', path: '异地备案 → 异地转诊人员' }], offline: [{ label: '参保地具备转诊资格的医院', path: '医院医保办/转诊窗口', note: '转诊转院证明' }] },
    'settlement-inpatient': { target: '定点医院医保办 / 社区中心（咨询）', mode: '线上+线下（出院结算）', online: [{ label: '国家医保服务平台 APP', path: '异地联网定点医药机构查询' }], offline: [{ label: '住院医院出院结算窗口', path: '就诊医院', note: '医保凭证、住院登记；出院拿结算单/发票/费用清单/出院小结' }] },
    'slow-malignant': { target: '社区事务受理服务中心 / 医院医保办', online: [{ label: '国家医保服务平台 APP', path: '门慢特资格查询/申请（按参保地）' }, { label: '随申办（上海）', path: '搜索“门诊慢特病登记”' }] },
    'insurance-family': { target: '随申办 / 医保经办', mode: '线上', community: false, online: [{ label: '国家医保服务平台 APP', path: '亲情账户 / 家庭共济' }, { label: '随申办（上海）', path: '搜索“医保家庭共济”' }] },
    'insurance-transfer': { target: '医保经办机构', mode: '线上+线下', community: false, online: [{ label: '国家医保服务平台 APP', path: '医保关系转移接续' }] },
    'critical-illness-insurance': { target: '医保经办 / 社区中心（咨询）', mode: '自动结算 + 线上查询', community: true, online: [{ label: '国家医保服务平台 APP', path: '年度费用汇总 / 结算单查询' }] },
    'medical-assistance-illness': { target: '街道社区事务受理服务中心 / 民政', mode: '线下申请 + 线上查询', community: true },
    'medical-assistance-lowincome': { target: '街道社区事务受理服务中心 / 民政', mode: '一站式或线下申请', community: true },
    'disability-cert': { target: '街道社区事务受理服务中心 / 街道残联', offline: [{ label: '街道社区事务受理服务中心 / 残联窗口', path: '户籍地街道', note: '身份证、户口簿、照片、病历/诊断证明、评定表' }] },
    'disability-living': { target: '街道社区事务受理服务中心 / 残联', community: true },
    'disability-nursing': { target: '街道社区事务受理服务中心 / 残联', community: true },
    'assistive-device': { target: '街道残联 / 社区事务受理服务中心', community: true },
    'longterm-care': { target: '社区事务受理服务中心 / 医保经办', community: true },
    'disability-child-rehab': { target: '街道残联 / 社区事务受理服务中心', community: true },
    'drug-catalog': { target: '线上查询（无需窗口）', mode: '线上', community: false, offline: [] },
    'drug-dual-channel': { target: '定点医院 / 双通道药店', mode: '线下（凭外配处方）', community: false, online: [{ label: '国家医保服务平台 APP', path: '国谈药配备机构查询（医院/药店）' }] },
    'drug-separate-payment': { target: '定点医院医保办 / 医保经办', mode: '线下申请 + 定点购药', community: false },
    'commercial-huiminbao': { target: '保险公司 / 惠民保公众号', mode: '线上', community: false },
    'commercial-medical-claim': { target: '保险公司', mode: '线上+线下', community: false },
    'commercial-critical-illness': { target: '保险公司', mode: '线上+线下', community: false },
    'tax-medical-deduction': { target: '个人所得税 APP', mode: '线上', community: false, offline: [] },
    'employment-sick-leave': { target: '单位人事 / 劳动监察', mode: '线下', community: false, online: [] },
    'employment-labor-capacity': { target: '人社劳动能力鉴定委员会', mode: '线下', community: false, online: [] },
    'aid-cfchina-pap': { target: '中国癌症基金会项目办 / 医院医务社工', mode: '线上申请 + 医院材料', online: [{ label: '中国癌症基金会官网/公众号', path: '慈善援助 → 对应项目 → 患者申请' }], offline: [{ label: '医院医务社工/慈善窗口', path: '就诊医院', note: '病理、治疗记录、经济证明、自费发票、医生评估表' }] },
    'aid-ccf-drug': { target: '中华慈善总会项目办 / 医院医务社工', mode: '线上+医院', online: [{ label: '中华慈善总会官网', path: '药品援助项目 → 项目公告' }] },
    'aid-crcf-leukemia': { target: '户籍地县级红十字会 / “红救助”小程序', mode: '线上+线下', community: false, online: [{ label: '“红救助”小程序', path: '患儿信息 → 白血病资助申请' }], offline: [{ label: '户籍地县级及以上红十字会', path: '户籍地红会', note: '申请表、户口簿、诊断证明、病案首页、骨髓报告、发票' }] },
    'aid-ay-child': { target: '定点医院科室 / 慈善窗口', mode: '医院申请 + 线上上传', community: false, offline: [{ label: '定点医院科室/慈善救助窗口', path: '就诊医院', note: '申请书、诊断证明、家庭情况证明、户口簿' }] },
    'aid-isun': { target: '新阳光热线/公众号 / 医院社工', mode: '线上登记 + 社工评估', community: false },
    'aid-sunflower': { target: '向日葵儿童公众号', mode: '线上咨询/转介', community: false, online: [{ label: '向日葵儿童公众号', path: '就诊导航/求助登记' }], offline: [] },
    'aid-bqejjh': { target: '白求恩公益基金会项目办', mode: '线上（先确认项目状态）', community: false, online: [{ label: '白求恩公益基金会官网', path: '项目动态/肿瘤患者援助项目' }], offline: [{ label: '医院社工/慈善窗口', path: '就诊医院', note: '历史项目已终止；先确认替代项目' }] },
    'aid-rong': { target: '荣基金（北京荣德利生慈善基金会）', mode: '线上咨询 + 医院社工', community: false, online: [{ label: '荣基金官网/公众号', path: '助医/安宁疗护项目咨询' }], offline: [{ label: '医院安宁疗护/社工', path: '就诊医院', note: '诊断、经济情况、照护需求' }] },
    'aid-cswef-919': { target: '中国社会福利基金会 919 大病救助工程', mode: '线上/热线 + 医院社工', community: false, online: [{ label: '919 大病救助工程官网/公众号', path: '救助申请/就医咨询' }], offline: [{ label: '医院社工/慈善窗口', path: '就诊医院', note: '诊断、费用票据、经济证明' }] },
    'aid-cphcf-pap': { target: '中国初级卫生保健基金会患者援助项目办', mode: '线上申请', community: false, online: [{ label: '初基会“患者援助”栏目', path: '选择当前肿瘤项目 → 项目申请' }], offline: [{ label: '项目指定医院/药房', path: '按项目手册', note: '医学评估、处方、自费发票' }] },
    'aid-9958': { target: '中华少年儿童慈善救助基金会 9958', mode: '线上/热线 + 医院社工', community: false, online: [{ label: '9958 儿童紧急救助官网/公众号', path: '求助登记' }], offline: [{ label: '医院社工/慈善窗口', path: '就诊医院', note: '患儿诊断、监护关系、经济证明' }] },
    'aid-public-fundraising': { target: '互联网公开募捐平台', mode: '线上', community: false, online: [{ label: '水滴公益/轻松公益/腾讯公益', path: '个人求助 → 提交材料' }], offline: [] },
    'aid-hospital-socialwork': { target: '医院医务社工/慈善窗口', mode: '线下', community: false, online: [], offline: [{ label: '就诊医院医务社工部/慈善窗口', path: '护士站/医务科咨询', note: '诊断证明、住院信息、经济情况说明' }] },
    'aid-travel': { target: '基金会/医院社工', mode: '线上+线下', community: false },
    'aid-nutrition': { target: '医院营养科/基金会', mode: '线下评估 + 项目申请', community: false, offline: [{ label: '医院营养科/社工', path: '就诊医院', note: '诊断、治疗方案、营养评估' }] },
    'aid-mental': { target: '康复会/心理热线', mode: '线下活动 + 线上热线', community: false, online: [{ label: '心理援助热线/康复会公众号', path: '按当地公布热线' }], offline: [{ label: '当地癌症康复会/医院心理科', path: '问医院社工/护士站', note: '无需材料' }] },
  }

  /* 联系电话与线上咨询：只写公开可核对号码；不能确认的写官网/公众号入口，不编号码。 */
  const CATEGORY_CONTACTS = {
    insurance: {
      phones: ['12393 医保服务热线', '12345 政务服务热线'],
      consult: [
        { label: '国家医保服务平台 APP', path: '异地备案 / 门慢特资格 / 年度费用汇总' },
        { label: '随申办（上海）', path: '搜索“医保服务”或具体事项' },
      ],
    },
    critical: {
      phones: ['12393 医保服务热线', '12345 政务服务热线'],
      consult: [
        { label: '随申办（上海）', path: '搜索“医疗救助/社会救助”' },
        { label: '国家医保服务平台 APP', path: '年度费用汇总/结算单查询' },
      ],
    },
    disability: {
      phones: ['12385 残疾人服务热线', '12345 政务服务热线'],
      consult: [
        { label: '随申办（上海）', path: '搜索“残疾人证/两项补贴”' },
        { label: '国家政务服务平台', path: '跨省通办 → 残疾人两项补贴' },
      ],
    },
    drug: {
      phones: ['12393 医保服务热线'],
      consult: [{ label: '国家医保服务平台 APP', path: '药品目录/国谈药配备机构查询' }],
    },
    commercial: {
      phones: ['12378 银行保险消费者投诉维权热线'],
      consult: [{ label: '保险公司公众号/APP', path: '理赔报案/材料上传' }],
    },
    tax: {
      phones: ['12366 纳税服务热线'],
      consult: [{ label: '个人所得税 APP', path: '专项附加扣除 → 大病医疗' }],
    },
    fund: {
      phones: ['以基金会官网/公众号公布为准'],
      consult: [{ label: '基金会官网/公众号', path: '项目公告 → 患者申请通道' }],
    },
  }

  const CONTACTS = {
    'aid-cfchina-pap': { phones: ['010-67194642（赛可瑞项目）', '010-67770237（英立达项目）'], consult: [{ label: '中国癌症基金会官网/项目公众号', path: '慈善援助 → 对应项目当前公告' }] },
    'aid-ccf-drug': { phones: ['010-66083260', '010-83368380（易瑞沙项目）'], consult: [{ label: '中华慈善总会官网', path: '健康医疗 → 药品援助项目' }] },
    'aid-crcf-leukemia': { phones: ['010-85594999', '010-999（人道救助热线）'], consult: [{ label: '“红救助”小程序/官网', path: '白血病资助申请' }] },
    'aid-ay-child': { phones: ['010-80939327'], consult: [{ label: '爱佑官网/定点医院慈善窗口', path: '儿童医疗救助项目申请' }] },
    'aid-isun': { phones: ['010-88121028', '400-006-2988（癌症患者支持热线）'], consult: [{ label: '新阳光公众号', path: '服务中心 → 患者登记' }] },
    'aid-sunflower': { phones: [], consult: [{ label: '向日葵儿童公众号', path: '就诊导航/求助登记' }] },
    'aid-bqejjh': { phones: ['010-88115501'], consult: [{ label: '白求恩公益基金会官网', path: '项目动态/肿瘤患者援助项目' }] },
    'aid-rong': { phones: ['010-64281952'], consult: [{ label: '荣基金官网/公众号', path: '助医/安宁疗护项目咨询' }] },
    'aid-cswef-919': { phones: ['4009-010-919'], consult: [{ label: '919 大病救助工程公众号/小程序', path: '我要求助' }] },
    'aid-cphcf-pap': { phones: ['010-53153919（生命之钥项目）', '010-64222919（共赋友助项目）'], consult: [{ label: '初基会“患者援助”栏目', path: '选择当前肿瘤项目 → 项目申请' }] },
    'aid-9958': { phones: ['400-006-9958'], consult: [{ label: '9958 公众号/官网', path: '求助登记' }] },
    'aid-public-fundraising': { phones: [], consult: [{ label: '水滴公益/轻松公益/腾讯公益', path: '个人求助 → 提交材料' }] },
    'aid-hospital-socialwork': { phones: [], consult: [{ label: '就诊医院医务社工/慈善窗口', path: '护士站/医务科咨询' }] },
    'aid-travel': { phones: [], consult: [{ label: '基金会官网/医院社工', path: '项目公告' }] },
    'aid-nutrition': { phones: [], consult: [{ label: '医院营养科/基金会', path: '项目申请' }] },
    'aid-mental': { phones: ['12356 心理援助热线（部分地区）'], consult: [{ label: '当地癌症康复会/医院心理科', path: '问医院社工/护士站' }] },
  }

  for (const p of POLICIES) {
    const base = CATEGORY_HANDLING[p.category] || CATEGORY_HANDLING.insurance
    p.handling = { ...base, ...(CATEGORY_CONTACTS[p.category] || {}), ...(HANDLING_OVERRIDES[p.key] || {}) }
  }
  for (const p of AID_PROGRAMS) {
    p.handling = { ...CATEGORY_HANDLING.fund, ...(CATEGORY_CONTACTS.fund || {}), ...(CONTACTS[p.key] || {}), ...(HANDLING_OVERRIDES[p.key] || {}) }
  }

  const PATIENT_COMMUNITIES = [
    {
      key: 'community-xiaoyibao', type: 'community', featured: true,
      title: '小胰宝社区 · 胰腺癌患者家属 AI 全程关怀',
      org: '小胰宝社区（小X宝社区 / 天工开物基金会）',
      cancerScope: ['胰腺癌'], phone: '', email: 'service@xiaoyibao.com.cn', hours: '7×24 小时 AI 助手（公益）', area: '全国 / 线上',
      summary: '国内首个结合 AI 能力、面向胰腺癌患者及家属的全程关怀社区：AI 助手、病友宝典、临床试验检索、心理与营养信息支持；开源公益，不向病人收费。',
      shortSummary: '胰腺癌家属 AI 全程关怀：AI 助手、病友宝典、试验检索、心理与营养支持；开源公益，不向病人收费。',
      joinCopy: '加群',
      joinGuide: [
        '微信搜索并关注公众号「小胰宝助手」',
        '在公众号对话框发送「加群」，按回复获取社群入群路径',
      ],
      online: [
        { label: '微信公众号：小胰宝助手（微信搜索）', path: '关注后发送「加群」' },
        { label: 'AI 助手', url: 'https://chat.xiaoyibao.com.cn/' },
        { label: '官网', url: 'https://www.xiaoyibao.com.cn/' },
        { label: '小红书：小胰宝宝', path: '小红书搜索“小胰宝宝”' },
      ],
      source: 'https://www.xiaoyibao.com.cn/',
    },
    {
      key: 'community-xmhpy', type: 'community', title: '熊猫和朋友们', org: '熊猫和朋友们（非营利患者社群）',
      cancerScope: ['结直肠癌', '胃癌', '肝胆胰肿瘤'], phone: '', email: 'dq-fjy@xmhpy.cn', hours: '社群/公众号', area: '全国 / 线上',
      summary: '结直肠癌、胃癌和肝胆胰肿瘤患者社群，按病种、基因特征和地区建群；提供患教、科普手册、患者故事与病友支持。',
      online: [
        { label: '官网', url: 'https://www.xmhpy.cn/' },
        { label: '微信公众号：熊猫和朋友们', path: '微信搜索“熊猫和朋友们”' },
      ],
      source: 'https://www.xmhpy.cn/',
    },
    {
      key: 'community-086', type: 'community', title: '086社区（淋巴瘤之家）', org: '淋巴瘤之家', 
      cancerScope: ['淋巴瘤'], phone: '', email: 'zf@house086.com', hours: '社群/APP', area: '全国 / 线上',
      summary: '淋巴瘤病友互助社区，提供病友经验、诊疗科普、心理支持手册与“086故事汇”；公众号可回复关键词取资料。',
      online: [
        { label: '社区官网/论坛', url: 'https://www.house086.com/' },
        { label: '微信公众号：淋巴瘤之家086', path: '微信搜索“淋巴瘤之家086”' },
      ],
      source: 'https://www.house086.com/',
    },
    {
      key: 'community-siyecao', type: 'community', title: '四叶草社区（肿瘤病友社群）', org: '四叶草营养之家 / 无癌家园（同名主体较多，以公众号认证为准）',
      cancerScope: ['肿瘤'], phone: '', email: '', hours: '社群/公众号', area: '全国 / 线上',
      summary: '肿瘤患者营养科普与病友社群入口；名称有多个同名主体，本台按用户提供名称收录，加群前请核对微信公众号认证主体。',
      online: [
        { label: '关联平台：无癌家园', url: 'https://www.tumormed.com/' },
        { label: '微信公众号：四叶草营养之家', path: '微信搜索“四叶草营养之家”' },
      ],
      source: 'https://www.tumormed.com/',
    },
    {
      key: 'community-feiteng', type: 'community', title: '肺腾社区（肺腾助手）', org: '肺腾助手 / Haalthy',
      cancerScope: ['肺癌'], phone: '', email: '', hours: '社群/公众号', area: '全国 / 线上',
      summary: '肺癌患者互助社群，按病理/基因（如 ROS1、RET）细分病友群，提供科普直播、患教与病友交流；入群以公众号当前指引为准。',
      online: [
        { label: '微信公众号：肺腾助手', path: '微信搜索“肺腾助手”' },
      ],
      source: '微信公众号：肺腾助手（以官方认证为准）',
    },
    {
      key: 'community-yankang', type: 'community', title: '妍康工坊 / 妍康沙龙（复旦肿瘤乳腺癌关怀社区）', org: '复旦大学附属肿瘤医院 妍康沙龙 / 妍康e随访',
      cancerScope: ['乳腺癌'], phone: '', email: '', hours: '随访平台/线下活动', area: '上海 / 线上',
      summary: '复旦肿瘤乳腺癌“医、护、患”康复沙龙，含病友探视、合唱/舞蹈/手工绘画等小组；线上用“妍康e随访”做随访与康复管理。',
      online: [
        { label: '复旦肿瘤官网：妍康沙龙介绍', url: 'https://www.shca.org.cn/Home/news/content/id/282/pid/7507' },
        { label: '微信公众号：妍康e随访', path: '微信搜索“妍康e随访”' },
      ],
      source: 'https://www.shca.org.cn/Home/news/content/id/282/pid/7507',
    },
  ]

  const DEMO_DATA = {
    meta: {
      title: '小保宝 · 肿瘤患者政策工作台',
      version: '0.2.2',
      generatedAt: '2026-11-19',
      disclaimer: '所有政策为公开信息整理，不是官方认定；金额、比例、时限以参保地/经办机构最新答复为准。两套档案为合成示例，不冒充真实病历。',
      privacy: '本机数据，不上传；导出与 AI 上下文默认排除私密记录。',
    },
    factDefs: FACT_DEFS,
    categories: CATEGORIES,
    policies: POLICIES,
    aidPrograms: AID_PROGRAMS,
    drugs: DRUGS,
    insuranceRules: INSURANCE_RULES,
    psychSupport: PSYCH_SUPPORT,
    patientCommunities: PATIENT_COMMUNITIES,
    regionHubs: REGION_HUBS,
    regionCityProvince: REGION_CITY_PROVINCE,
    profiles: { 'demo-a': PROFILE_A, 'demo-b': PROFILE_B },
    order: ['demo-a', 'demo-b'],
  }

  globalThis.DEMO_DATA = DEMO_DATA
  if (typeof window !== 'undefined') window.DEMO_DATA = DEMO_DATA
  if (typeof module !== 'undefined' && module.exports) module.exports = DEMO_DATA
})()
