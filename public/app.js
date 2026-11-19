/* 小保宝 · 肿瘤患者政策工作台 — 原型应用
 * 纯经典脚本（IIFE），file:// 可直接打开；开发版由服务端注入 __API_BASE__ 后走同一份代码。
 * 数据只从 window.DEMO_DATA 或 /api/bootstrap 来，页面不写死政策数字。
 */
(function () {
  'use strict'

  var apiBase = "__API_BASE__"
  const API_BASE = typeof apiBase === 'string' && !apiBase.includes('__') ? apiBase : null
  const IS_HOSTED = API_BASE !== null
  const EMBEDDED = window.parent && window.parent !== window
  const PKG = 'cancer-policy'

  const $ = (sel, root) => (root || document).querySelector(sel)
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel))
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
  const inList = (arr, v) => Array.isArray(arr) && arr.includes(v)
  const unique = (arr) => Array.from(new Set(arr))

  const ENTRY_KINDS = [
    { key: 'application', label: '申请记录' },
    { key: 'document', label: '材料/证件' },
    { key: 'question', label: '待问清单' },
    { key: 'note', label: '办理备注' },
    { key: 'expense', label: '费用与票据', structured: true },
    { key: 'contact', label: '联系方式' },
    { key: 'timeline', label: '关键时间点' },
    { key: 'mind', label: '心情/照护压力' },
  ]
  /* 匹配前置：这 7 项没补齐，不给匹配分数、不出匹配卡（用户 2026-11-19 明确要求）。
     病情基本信息（癌种/年龄/当前治疗）+ 医保 + 居住地（参保地/就医地）+ 治疗医院。 */
  const REQUIRED_FACTS = ['cancerType', 'age', 'insurance', 'region', 'residence', 'treatment', 'hospital']

  const APP_STATUSES = ['准备材料', '已提交', '审核中', '需补材料', '已通过', '已到账', '已放弃']
  const LEVEL_ORDER = { '国家': 0, '国家（地方经办）': 1, '国家（地方标准）': 1, '国家（试点）': 1, '地方': 2, '地方（地方经办）': 2, '商业合同': 3 }

  const S = {
    mode: IS_HOSTED ? 'api' : 'demo',
    data: null,
    profileKey: null,
    view: 'home',
    large: false,
    dir: '',
    dirNote: '',
    query: { kw: '', category: '全部', region: '全部', cancer: '全部' },
    matchFilter: '可申请',
    matchGroup: 'category',
    newDrugTab: 'drugs',
    newDrugKw: '',
    communityFilter: '全部',
    expenseYear: '全部',
    appFilter: '全部',
    settingsTab: 'workspace',
    regionKey: 'national',
    page: null,
    savedScrollY: 0,
    pageTrigger: null,
  }

  /* ---------------- 数据读取 ---------------- */

  function demoData() {
    const d = window.DEMO_DATA
    if (!d) throw new Error('缺少 DEMO_DATA：请确认 demo-data.js 已加载')
    return d
  }

  function currentProfile() {
    if (!S.data) return null
    return S.data.profiles[S.profileKey] || null
  }

  function profileList() {
    if (!S.data) return []
    return (S.data.order || Object.keys(S.data.profiles)).map((k) => S.data.profiles[k]).filter(Boolean)
  }

  function policyPools() {
    const d = S.data
    return [
      ...(d.policies || []).map((p) => ({ ...p, targetType: 'policy' })),
      ...(d.aidPrograms || []).map((p) => ({ ...p, targetType: 'aid', category: 'fund' })),
    ]
  }

  function findTarget(key) {
    return policyPools().find((p) => p.key === key) || null
  }

  function factDef(key) {
    return (S.data.factDefs || []).find((f) => f.key === key) || { key, label: key, type: 'text', options: [] }
  }

  function factLabel(key, value) {
    if (value === undefined || value === null || value === '') return '未填写'
    if (key === 'age') return `${value} 岁`
    return String(value)
  }

  const UNKNOWN = new Set(['', '不清楚', '未评定', '不愿透露', '未填写'])
  function isUnknown(v) {
    return v === undefined || v === null || UNKNOWN.has(v)
  }

  function requiredMissing(profile) {
    const facts = (profile && profile.facts) || {}
    return REQUIRED_FACTS.filter((key) => isUnknown(facts[key]))
  }
  function isMatchReady(profile) {
    return requiredMissing(profile).length === 0
  }
  function requiredLabel(key) {
    return factDef(key).label || key
  }
  function setupGate(missing) {
    const labels = missing.map(requiredLabel)
    return `<div class="card setup-gate">
      <span class="eyebrow">先完善档案</span>
      <h2>还差 ${missing.length} 项才能开始匹配</h2>
      <p>匹配只用你确认过的档案字段。没补齐前，这里不给分数、不出匹配卡，也不会用默认值替你猜。</p>
      <div class="missing-list">${labels.map((l) => `<span class="pill warn">${esc(l)}</span>`).join('')}</div>
      <div class="card-foot">
        <button class="btn primary" data-action="edit-profile">去完善档案（${missing.length} 项）</button>
        <button class="btn" data-view="search">先看政策检索</button>
        <button class="btn ghost" data-view="drugs">先查药品目录</button>
      </div>
      <p class="muted" style="margin-bottom:0">政策检索、基金会入口、药品目录不需要匹配，可以先看；只有“我的匹配”和带分数的条件对照会被锁住。</p>
    </div>`
  }

  /* ---------------- 政策匹配（纯函数，可在 Node 侧复用同一套口径） ---------------- */

  function scopeCriteria(target) {
    const out = []
    const regions = target.regionScope || []
    if (regions.length && !regions.includes('全国') && !regions.includes('试点城市')) {
      out.push({ fact: 'region', op: 'in', value: regions, hard: true, label: `参保地属于 ${regions.join('/')}` })
    }
    const cancers = target.cancerScope || []
    if (cancers.length && !cancers.includes('全部')) {
      out.push({ fact: 'cancerType', op: 'in', value: cancers, hard: true, label: `癌种属于 ${cancers.join('/')}` })
    }
    return out
  }

  function evalCriterion(c, facts) {
    const actual = facts[c.fact]
    if (isUnknown(actual)) return 'unknown'
    const value = c.value
    switch (c.op) {
      case 'in': return Array.isArray(value) && value.includes(actual) ? 'met' : 'miss'
      case 'notIn': return Array.isArray(value) && !value.includes(actual) ? 'met' : 'miss'
      case 'eq': return String(actual) === String(value) ? 'met' : 'miss'
      case 'neq': return String(actual) !== String(value) ? 'met' : 'miss'
      case 'gte': return Number(actual) >= Number(value) ? 'met' : 'miss'
      case 'lte': return Number(actual) <= Number(value) ? 'met' : 'miss'
      case 'exists': return isUnknown(actual) ? 'unknown' : 'met'
      default: return 'unknown'
    }
  }

  function matchTarget(target, profile) {
    const facts = (profile && profile.facts) || {}
    const criteria = [...(target.eligibility || []), ...scopeCriteria(target)]
    const evaluated = criteria.map((c) => ({
      ...c,
      state: evalCriterion(c, facts),
      actual: facts[c.fact],
    }))
    const met = evaluated.filter((e) => e.state === 'met').length
    const miss = evaluated.filter((e) => e.state === 'miss').length
    const unknown = evaluated.filter((e) => e.state === 'unknown').length
    const compared = evaluated.length
    const hardFail = evaluated.some((e) => e.state === 'miss' && e.hard)
    const pct = compared >= 2 ? Math.round((met / compared) * 100) : null
    let tier = 'partial'
    if (hardFail) tier = 'fail'
    else if (compared < 2) tier = 'need'
    else if (unknown > 0) tier = 'need'
    else if (met === compared) tier = 'all'
    return { target, profile, criteria: evaluated, met, miss, unknown, compared, hardFail, pct, tier }
  }

  function matchAll(profile) {
    return policyPools().map((t) => matchTarget(t, profile))
  }

  function tierLabel(tier) {
    return { all: '字段都对得上', partial: '部分对得上', need: '需补充信息', fail: '硬性条件不满足' }[tier] || tier
  }
  function tierRank(tier) {
    return { all: 0, partial: 1, need: 2, fail: 3 }[tier] || 9
  }
  function matchSort(a, b) {
    return tierRank(a.tier) - tierRank(b.tier) || (b.pct ?? -1) - (a.pct ?? -1) || a.target.title.localeCompare(b.target.title)
  }

  /* ---------------- 小工具 ---------------- */

  function toast(msg, kind) {
    const el = $('#toast')
    if (!el) return
    el.textContent = msg
    el.className = 'toast show' + (kind ? ' ' + kind : '')
    clearTimeout(toast._t)
    toast._t = setTimeout(() => { el.className = 'toast' }, 3200)
  }

  function todayISO() {
    const d = new Date()
    return d.toISOString().slice(0, 10)
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null
    const t = new Date(dateStr + 'T00:00:00')
    if (Number.isNaN(t.getTime())) return null
    const now = new Date()
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    return Math.round((t - base) / 86400000)
  }

  function statusTone(status) {
    if (status === '已通过' || status === '已到账') return 'ok'
    if (status === '审核中' || status === '已提交') return 'action'
    if (status === '需补材料') return 'warn'
    if (status === '已放弃') return 'danger'
    return ''
  }

  function sourceLine(source, opts) {
    if (!source) return '<div class="source-line">未标注来源</div>'
    const link = source.url
      ? `<a href="${esc(source.url)}" data-external="${esc(source.url)}" rel="noopener noreferrer">打开官方入口 ↗</a>`
      : ''
    return `<div class="source-line"><b>${esc(source.title || '来源')}</b><span>${esc(source.authority || '')}${source.published ? ' · ' + esc(source.published) : ''}${source.verified ? ' · 核对日期 ' + esc(source.verified) : ''}</span>${link}${source.note ? `<span>${esc(source.note)}</span>` : ''}${opts && opts.extra ? `<span>${esc(opts.extra)}</span>` : ''}</div>`
  }

  function handlingOf(target) {
    return target?.handling || {
      target: '按经办机构/官网指引', mode: '以官方为准', community: false,
      online: [], offline: [],
    }
  }

  function targetBucket(target) {
    const s = handlingOf(target).target || ''
    if (s.includes('社区事务') || s.includes('街道')) return '社区事务受理服务中心 / 街道'
    if (s.includes('医保经办') || s.includes('医保中心')) return '医保经办机构'
    if (s.includes('定点医院') || s.includes('医院医保办') || s.includes('医院社工') || s.includes('营养科') || s.includes('科室') || s.includes('科室/慈善')) return '定点医院 / 医院窗口'
    if (s.includes('保险公司') || s.includes('惠民保')) return '保险公司 / 惠民保'
    if (s.includes('基金会') || s.includes('慈善') || s.includes('红十字会') || s.includes('新阳光') || s.includes('向日葵') || s.includes('中华慈善')) return '基金会 / 慈善组织'
    if (s.includes('个人所得税') || s.includes('线上查询') || s.includes('互联网') || s.includes('随申办')) return '线上平台 / APP'
    if (s.includes('人社') || s.includes('单位') || s.includes('劳动')) return '单位 / 人社部门'
    if (s.includes('研究中心') || s.includes('主研')) return '研究中心 / 主研医生'
    if (s.includes('康复会') || s.includes('心理')) return '康复会 / 心理支持'
    return '其他'
  }

  function handlingBadges(target) {
    const h = handlingOf(target)
    const shanghai = currentProfile()?.facts?.region === '上海' && h.community
    const online = (h.online || []).map((x) => x.label).filter(Boolean).slice(0, 2).join(' / ') || '本项以线下为主'
    const offline = (h.offline || []).map((x) => x.label).filter(Boolean).slice(0, 2).join(' / ') || '本项以线上/电话为主'
    return `<div class="handling-row">
      <span class="pill soft">办理：${esc(h.target)}</span>
      <span class="pill soft">${esc(h.mode)}</span>
      ${shanghai ? '<span class="pill ok">上海可社区办</span>' : ''}
      ${(h.phones || [])[0] ? `<span class="pill soft">电话 ${esc(h.phones[0])}</span>` : ''}
    </div>
    <div class="handling-path"><span>线上：${esc(online)}</span><span>线下：${esc(offline)}</span></div>`
  }

  function onlineEntryUrl(item) {
    const label = String(item?.label || '')
    if (label.includes('国家医保服务平台')) return 'https://fuwu.nhsa.gov.cn/'
    if (label.includes('随申办')) return 'https://zwdt.sh.gov.cn/'
    if (label.includes('个人所得税')) return 'https://etax.chinatax.gov.cn/'
    return ''
  }

  function handlingDetail(target) {
    const h = handlingOf(target)
    const shanghai = currentProfile()?.facts?.region === '上海' && h.community
    const online = (h.online || []).map((x) => `<li><b>${esc(x.label)}</b><span>${esc(x.path || '')}</span>${onlineEntryUrl(x) ? `<button class="btn small ghost" data-external="${esc(onlineEntryUrl(x))}">打开入口 ↗</button>` : ''}</li>`).join('')
    const offline = (h.offline || []).map((x) => `<li><b>${esc(x.label)}</b><span>${esc(x.path || '')}</span>${x.note ? `<small>${esc(x.note)}</small>` : ''}</li>`).join('')
    return `<div class="detail-section"><h2>办理对象与入口</h2>
      <dl class="kv"><dt>办理对象</dt><dd>${esc(h.target)}</dd><dt>办理方式</dt><dd>${esc(h.mode)}</dd></dl>
      ${shanghai ? `<div class="notice action"><b>上海可社区办：</b>${esc(h.shanghaiNote || '多数医保/救助/补贴事项可在街道社区事务受理服务中心办理；线上走“随申办”或国家医保服务平台。')}</div>` : ''}
      <div class="card" style="margin-top:10px"><h3>电话与线上咨询</h3><dl class="kv">
        <dt>电话</dt><dd>${(h.phones || []).length ? (h.phones || []).map(esc).join(' / ') : '以基金会/经办机构官网公布为准'}</dd>
        <dt>线上</dt><dd>${(h.consult || []).length ? (h.consult || []).map((x) => `${esc(x.label)}${x.path ? '：' + esc(x.path) : ''}`).join('；') : '见上方线上入口'}</dd>
      </dl></div>
      <div class="grid-2" style="margin-top:10px">
        <div class="card"><h3>线上入口</h3>${online ? `<ul class="entry-list">${online}</ul>` : '<p class="muted">本项以线下窗口为主，线上仅查询。</p>'}</div>
        <div class="card"><h3>线下窗口</h3>${offline ? `<ul class="entry-list">${offline}</ul>` : '<p class="muted">本项以线上/电话为主。</p>'}</div>
      </div>
    </div>`
  }

  function saveLocal() {
    /* 演示态没有持久化，明确告诉用户；开发态由 API 落库。 */
    if (S.mode === 'demo') toast('演示态：改动只在本页内存里，刷新会重置', 'warn')
  }

  async function api(path, body) {
    if (!IS_HOSTED) return null
    const url = `${API_BASE}/api${path}`
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.detail || data.error || `请求失败 (${res.status})`)
    return data
  }

  async function refreshBootstrap() {
    const data = await api('/bootstrap')
    if (data) {
      S.data = data
      if (!S.profileKey || !S.data.profiles[S.profileKey]) {
        S.profileKey = data.currentProfile || (data.order && data.order[0]) || Object.keys(data.profiles)[0]
      }
      S.dir = data.settings?.dataDir || S.dir
    }
    return S.data
  }

  /* ---------------- 档案切换 ---------------- */

  function switchProfile(key) {
    if (!S.data.profiles[key]) return
    S.profileKey = key
    try { localStorage.setItem('cancer-policy.profile', key) } catch { /* 隐私模式 */ }
    closeAllOverlays()
    location.hash = '#view=home'
    S.view = 'home'
    render()
    toast(`已切换到：${S.data.profiles[key].name}`)
  }

  /* ---------------- 页面骨架 ---------------- */

  const NAV = [
    { key: 'home', label: '政策总览', icon: '◎' },
    { key: 'match', label: '我的匹配', icon: '✓' },
    { key: 'search', label: '政策检索', icon: '⌕' },
    { key: 'regions', label: '地区政策入口', icon: '地' },
    { group: '按办事场景' },
    { key: 'insurance', label: '医保与异地就医', icon: '医' },
    { key: 'critical', label: '大病与医疗救助', icon: '救' },
    { key: 'disability', label: '残疾与护理补贴', icon: '补' },
    { key: 'funds', label: '基金会援助', icon: '援' },
    { key: 'communities', label: '病友社区', icon: '群' },
    { key: 'psych', label: '心理与安宁', icon: '心' },
    { key: 'drugs', label: '医保目录与药品', icon: '药' },
    { key: 'commercial', label: '商保与二次理赔', icon: '险' },
    { key: 'newdrugs', label: '新特药/赠药', icon: '药' },
    { group: '我的' },
    { key: 'applications', label: '申请台账', icon: '账' },
    { key: 'expenses', label: '费用与报销', icon: '费' },
    { key: 'profile', label: '我的档案', icon: '档' },
    { key: 'settings', label: '设置与口径', icon: '⚙' },
  ]

  /* 探针覆盖清单：新增一级页必须同步这里与 scripts/probe-cancer-policy-m2.mjs。 */
  const ROUTES = ['home', 'match', 'search', 'regions', 'insurance', 'critical', 'disability', 'funds', 'communities', 'psych', 'drugs', 'commercial', 'newdrugs', 'applications', 'expenses', 'profile', 'settings'];

  const VIEW_META = {
    home: { title: '政策总览', crumb: '政策总览' },
    match: { title: '我的匹配', crumb: '我的匹配' },
    search: { title: '政策检索', crumb: '政策检索' },
    regions: { title: '地区政策入口', crumb: '地区政策入口' },
    insurance: { title: '医保与异地就医', crumb: '医保与异地就医' },
    critical: { title: '大病与医疗救助', crumb: '大病与医疗救助' },
    disability: { title: '残疾与护理补贴', crumb: '残疾与护理补贴' },
    funds: { title: '基金会与慈善援助', crumb: '基金会援助' },
    communities: { title: '病友社区', crumb: '病友社区' },
    psych: { title: '心理与安宁', crumb: '心理与安宁' },
    drugs: { title: '医保目录与药品', crumb: '药物目录' },
    commercial: { title: '商保与二次理赔', crumb: '商保理赔' },
    newdrugs: { title: '新特药/赠药', crumb: '新特药/赠药' },
    applications: { title: '申请台账', crumb: '申请台账' },
    expenses: { title: '费用与报销', crumb: '费用与报销' },
    profile: { title: '我的档案', crumb: '我的档案' },
    settings: { title: '设置与口径', crumb: '设置' },
  }

  function navCount(key, profile) {
    if (!profile) return ''
    if (key === 'match') {
      if (!isMatchReady(profile)) return '!'
      const list = matchAll(profile)
      return list.filter((m) => m.tier === 'all' || m.tier === 'partial').length
    }
    if (key === 'applications') return (profile.applications || []).length
    if (key === 'funds') return (S.data.aidPrograms || []).length
    return ''
  }

  function renderNav() {
    const nav = $('#nav')
    if (!nav) return
    const p = currentProfile()
    nav.innerHTML = NAV.map((item) => {
      if (item.group) return `<div class="nav-group eyebrow">${esc(item.group)}</div>`
      const count = navCount(item.key, p)
      return `<button class="nav-item" data-view="${item.key}" ${S.view === item.key ? 'aria-current="page"' : ''}>
        <span class="ico" aria-hidden="true">${esc(item.icon)}</span><span>${esc(item.label)}</span>${count !== '' ? `<span class="count">${count}</span>` : ''}
      </button>`
    }).join('')
  }

  function renderTopbar() {
    const p = currentProfile()
    const nameEl = $('#profile-name')
    const metaEl = $('#profile-meta')
    if (p && nameEl) {
      nameEl.textContent = p.name
      metaEl.textContent = `${p.facts?.cancerType || '癌种未填'} · ${p.facts?.region || '参保地未填'} · ${p.facts?.insurance || '参保类型未填'}`
      const av = $('#profile-avatar')
      if (av) av.textContent = (p.name || '档').slice(0, 1)
    }
    const crumb = $('#breadcrumb')
    if (crumb) crumb.textContent = VIEW_META[S.view]?.crumb || '政策总览'
    const dirLabel = $('#dir-label')
    if (dirLabel) dirLabel.textContent = S.dir ? '已设置' : '未设置'
    const dot = $('#dir-dot')
    if (dot) dot.style.background = S.dir ? 'var(--ok)' : 'var(--muted)'
    const agentState = $('#agent-state')
    if (agentState) agentState.textContent = EMBEDDED ? '右侧原生' : '演示面板'
  }

  function render() {
    if (!S.data) return
    renderNav()
    renderTopbar()
    const main = $('#main')
    if (!main) return
    const meta = VIEW_META[S.view] || VIEW_META.home
    document.title = `小保宝 · ${meta.title}`
    const map = {
      home: renderHome, match: renderMatch, search: renderSearch, regions: renderRegions, insurance: renderInsurance,
      critical: renderCritical, disability: renderDisability, funds: renderFunds, communities: renderCommunities, psych: renderPsych, drugs: renderDrugs,
      commercial: renderCommercial, newdrugs: renderNewDrugs, applications: renderApplications,
      expenses: renderExpenses, profile: renderProfile, settings: renderSettings,
    }
    try {
      main.innerHTML = (map[S.view] || renderHome)()
    } catch (error) {
      main.innerHTML = `<div class="notice danger"><b>页面渲染失败</b><br>${esc(error.message)}</div>`
      console.error(error)
    }
    main.scrollTop = 0
    if (window.DiseasePrimer && typeof window.DiseasePrimer.mount === 'function') {
      try { window.DiseasePrimer.mount() } catch (_) { /* 已挂载 */ }
    }
    patchTokens()
  }

  function patchTokens() {
    const version = S.data?.meta?.version || '0.1.0'
    const build = S.data?.meta?.generatedAt || ''
    $$('.ver-chip, .ver-line b').forEach((el) => {
      if (el.textContent.includes('__VERSION_DISPLAY__')) el.textContent = `v${version}`
    })
    $$('.prototype-bar b').forEach((el) => {
      if (el.textContent.includes('__VERSION_DISPLAY__')) el.textContent = `交互原型 v${version}`
    })
    $$('.ver-line em').forEach((el) => {
      if (el.textContent.includes('__BUILD_DATE__')) el.textContent = build
    })
  }

  /* ---------------- 看板 ---------------- */

  function renderHome() {
    const p = currentProfile()
    const missing = requiredMissing(p)
    const ready = missing.length === 0
    const matches = ready ? matchAll(p) : []
    const eligible = matches.filter((m) => m.tier === 'all' || m.tier === 'partial')
    const needInfo = matches.filter((m) => m.tier === 'need')
    const allApps = p.applications || []
    const apps = allApps.filter((a) => !a.private)
    const privateApps = allApps.length - apps.length
    const activeApps = apps.filter((a) => !['已通过', '已到账', '已放弃'].includes(a.status))
    const dueSoon = apps.filter((a) => {
      const d = daysUntil(a.dueOn)
      return d !== null && d >= 0 && d <= 30 && !['已通过', '已到账', '已放弃'].includes(a.status)
    })
    if (!ready) {
      return `
        <section class="page-head">
          <div><h1>${esc(p.name)}，先完善档案</h1>
            <p>匹配需要先维护 7 项：癌种、年龄、参保类型、参保地、就医地、当前治疗、治疗医院。补齐前，本页不显示匹配结果。</p>
          </div>
          <div class="spacer"></div>
          <button class="btn primary" data-action="edit-profile">去完善档案</button>
        </section>
        ${setupGate(missing)}
        <div class="notice action"><b>可以先做的事：</b>政策检索、基金会援助入口、药品目录不需要匹配，先浏览不受影响；补完 7 项后，「我的匹配」会自动开放。</div>
        <div class="section-title"><h2>最近在办</h2><span>这部分不依赖匹配，照常显示</span></div>
        ${apps.length ? `<div class="timeline">${apps.slice().sort((a, b) => (a.dueOn || '').localeCompare(b.dueOn || '')).slice(0, 5).map(appItem).join('')}</div>` : '<div class="empty"><h3>还没有申请记录</h3><p>完善档案后可从政策详情页加入申请台账。</p></div>'}
      `
    }
    const isPancreatic = p.facts?.cancerType === '胰腺癌'
    const community = isPancreatic ? (S.data.patientCommunities || []).find((x) => x.featured) : null
    const urgent = eligible.slice().sort(matchSort).slice(0, community ? 2 : 3)
    const categories = S.data.categories || []
    const catCards = categories.map((c) => {
      const list = matches.filter((m) => m.target.category === c.key)
      const ok = list.filter((m) => m.tier === 'all' || m.tier === 'partial').length
      return `<button class="card" data-view="${c.key === 'fund' ? 'funds' : c.key === 'drug' ? 'drugs' : c.key === 'commercial' ? 'commercial' : c.key === 'insurance' ? 'insurance' : c.key === 'critical' ? 'critical' : c.key === 'disability' ? 'disability' : 'search'}" style="text-align:left">
        <div class="card-top"><span class="pill ${c.tone}">${esc(c.short)}</span></div>
        <h3>${esc(c.label)}</h3>
        <p>${esc(c.desc)}</p>
        <div class="card-foot"><span class="muted">${ok} 项与你当前档案对得上 / 共 ${list.length} 项</span></div>
      </button>`
    }).join('')

    return `
      <section class="page-head">
        <div><h1>${esc(p.name)}，先看能办什么</h1>
          <p>政策库共 ${policyPools().length} 条（含基金会援助 ${(S.data.aidPrograms || []).length} 条）。下面只按你已确认的档案条件做对照；不确定的项会标“待确认”，不会猜。</p>
        </div>
        <div class="spacer"></div>
        <button class="btn primary" data-view="match">看我的匹配 →</button>
        <button class="btn" data-action="new-profile" aria-label="新建档案：建立我的患者档案">＋ 新建我的档案</button>
      </section>

      <section class="hero">
        <div>
          <span class="eyebrow">今天最值得先做的</span>
          <h1>${eligible.length} 项政策与援助可以对得上，${needInfo.length} 项只差信息</h1>
          <p>${esc(p.headline || '')}</p>
          <div class="hero-actions">
            <button class="btn action" data-view="match">逐条看条件</button>
            <button class="btn" data-view="applications">打开申请台账（${activeApps.length} 项进行中）</button>
            <button class="btn ghost" data-view="regions">按城市找官方入口</button>
            <button class="btn ghost" data-action="export">导出我的清单</button>
          </div>
          ${p.isDemo ? '<p class="muted" style="margin-top:10px">当前是合成演示档案；新建的档案会以 is_demo=0 单独保存，不会覆盖演示数据。</p>' : ''}
        </div>
        <div class="hero-side">
          <div class="row"><span>可申请 / 可争取</span><b>${eligible.length} 项</b></div>
          <div class="row"><span>待补信息</span><b>${needInfo.length} 项</b></div>
          <div class="row"><span>进行中的申请</span><b>${activeApps.length} 项${privateApps ? `（另有 ${privateApps} 条私密不显示）` : ''}</b></div>
          <div class="row"><span>30 天内到期</span><b>${dueSoon.length} 项</b></div>
          <div class="row"><span>已收藏</span><b>${(p.savedPolicies || []).length} 项</b></div>
          <div class="row"><span>年度自付（${new Date().getFullYear()}）</span><b>${(() => { const y = String(new Date().getFullYear()); const v = expenseSummary(expenseRecords(p).filter((r) => (r.date || '').startsWith(y) || String(r.data?.year) === y)).self; return v ? wan(v) : '—' })()}</b></div>
        </div>
      </section>

      ${dueSoon.length ? `<div class="notice danger"><b>有 ${dueSoon.length} 项申请临近截止：</b>${dueSoon.map((a) => `${esc(a.title)}（${esc(a.dueOn)}）`).join(' · ')}。以经办机构实际受理时间为准。</div>` : ''}
      <div class="section-title"><h2>先办这三件</h2><span>${community ? '第 1 件为病友社区；其余按条件符合度排序，不代表资格认定' : '按条件符合度排序，不代表资格认定'}</span></div>
      <div class="grid">
        ${community ? `<article class="card featured-community first-action-community">
          <div class="card-top"><span class="pill danger">第 1 件 · 优先推荐</span><span class="pill soft">胰腺癌专病社区</span></div>
          <h3 style="margin:6px 0 8px">加入小胰宝社区 <span class="muted" style="font-size:13px;font-weight:500">· 胰腺癌家属 AI 全程关怀</span></h3>
          <p style="margin:0 0 10px;color:var(--ink-2)">${esc(community.shortSummary || community.summary)}</p>
          <div class="join-guide">
            <b>加入路径</b>
            <ol>${(community.joinGuide || []).map((g) => `<li>${esc(g)}</li>`).join('')}</ol>
            <div class="card-foot">
              <button class="btn small primary" data-copy-text="加群">复制「加群」</button>
              <button class="btn small" data-external="https://www.xiaoyibao.com.cn/">官网 ↗</button>
              <button class="btn small ghost" data-view="psych">心理与安宁</button>
            </div>
          </div>
        </article>` : ''}
        ${urgent.length ? urgent.map(policyCard).join('') : community ? '<div class="empty"><h3>暂时没有可对照的政策</h3><p>先补档案，或去政策检索看看。</p><button class="btn" data-view="search">政策检索</button></div>' : '<div class="empty"><h3>还没有可申请项</h3><p>先把档案里的癌种、参保地、参保类型补上，再来匹配。</p><button class="btn primary" data-action="edit-profile">补充档案</button></div>'}
      </div>

      <div class="section-title"><h2>按场景找政策</h2><span>每个场景都标了与你档案对得上的项数</span></div>
      <div class="grid">${catCards}</div>

      <div class="section-title"><h2>最近在办</h2><span>状态与截止日期来自你自己的台账</span></div>
      ${apps.length ? `<div class="timeline">${apps.slice().sort((a, b) => (a.dueOn || '').localeCompare(b.dueOn || '')).slice(0, 5).map(appItem).join('')}</div>` : '<div class="empty"><h3>还没有申请记录</h3><p>从政策详情页点“加入申请台账”，或直接新增一条。</p><button class="btn primary" data-action="add-application">新增申请</button></div>'}
    `
  }

  /* ---------------- 匹配卡 ---------------- */

  function scoreClass(tier) {
    return { all: '', partial: 'partial', need: 'need', fail: 'fail' }[tier] || ''
  }

  function browsePolicyCard(t) {
    const saved = (currentProfile()?.savedPolicies || []).includes(t.key)
    const missing = requiredMissing(currentProfile())
    return `<article class="card policy-card" data-browse="1">
      <div class="card-top">
        <span class="pill ${(S.data.categories.find((c) => c.key === t.category) || {}).tone || 'soft'}">${esc((S.data.categories.find((c) => c.key === t.category) || {}).short || '政策')}</span>
        <span class="pill soft">${esc(t.level || '')}</span>
        ${t.targetType === 'aid' ? '<span class="pill ok">基金会</span>' : ''}
      </div>
      <h3>${esc(t.title)}</h3>
      <p class="summary">${esc(t.summary)}</p>
      ${handlingBadges(t)}
      <div class="match-row">
        <div class="score need">—<small>待完善档案</small></div>
        <div class="match-copy"><b>先补齐档案，再看条件对照</b>还差 ${missing.length} 项：${esc(missing.map(requiredLabel).join('、'))}<br><span class="tier-note">信息不足时不给分数，避免把“不知道”读成“不符合”。</span></div>
      </div>
      <div class="card-actions">
        <button class="btn small primary" data-open-policy="${esc(t.key)}">看详情与材料</button>
        <button class="btn small" data-save-policy="${esc(t.key)}">${saved ? '已收藏' : '收藏'}</button>
        <button class="btn small ghost" data-action="edit-profile">完善档案</button>
      </div>
    </article>`
  }

  function policyCard(match) {
    if (!isMatchReady(currentProfile())) return browsePolicyCard(match.target)
    const m = match
    const t = m.target
    const saved = (currentProfile()?.savedPolicies || []).includes(t.key)
    const pctText = m.pct === null ? '—' : `${m.pct}%`
    const pctNote = m.pct === null ? '可对照项不足 2 项，本次不给百分数' : `${m.met} / ${m.compared} 项对得上 · ${m.unknown} 项待确认`
    const evidence = m.criteria
      .slice()
      .sort((a, b) => ({ miss: 0, unknown: 1, met: 2 }[a.state] - { miss: 0, unknown: 1, met: 2 }[b.state]))
      .map((e) => {
        const mark = e.state === 'met' ? '✓' : e.state === 'miss' ? '✕' : '?'
        const cls = e.state === 'met' ? 'met' : e.state === 'miss' ? 'miss' : 'unknown'
        const actual = isUnknown(e.actual) ? '未填写/待确认' : factLabel(e.fact, e.actual)
        return `<div class="ev ${cls}"><span class="mark" aria-hidden="true">${mark}</span><span class="detail"><b>${esc(e.label)}</b>：记录里是「${esc(actual)}」${e.hard ? ' · 硬性条件' : ''}<span class="src">来源：${esc(t.authority || '政策原文')}${t.source?.verified ? ' · 核对 ' + esc(t.source.verified) : ''}</span></span></div>`
      }).join('')
    return `<article class="card policy-card" data-tier="${m.tier}">
      <div class="card-top">
        <span class="pill ${(S.data.categories.find((c) => c.key === t.category) || {}).tone || 'soft'}">${esc((S.data.categories.find((c) => c.key === t.category) || {}).short || '政策')}</span>
        <span class="pill soft">${esc(t.level || '')}</span>
        ${t.targetType === 'aid' ? '<span class="pill ok">基金会</span>' : ''}
        ${m.hardFail ? '<span class="pill danger">硬性不满足</span>' : ''}
      </div>
      <h3>${esc(t.title)}</h3>
      <p class="summary">${esc(t.summary)}</p>
      ${handlingBadges(t)}
      <div class="match-row">
        <div class="score ${scoreClass(m.tier)}">${pctText}<small>登记字段符合度</small></div>
        <div class="match-copy"><b>${esc(tierLabel(m.tier))}</b>${esc(pctNote)}<br><span class="tier-note">符合度只做条件对照，不是入组/资格认定。</span></div>
      </div>
      <div class="evidence">${evidence}</div>
      <div class="card-actions">
        <button class="btn small primary" data-open-policy="${esc(t.key)}">看详情与材料</button>
        <button class="btn small" data-save-policy="${esc(t.key)}">${saved ? '已收藏' : '收藏'}</button>
        <button class="btn small ghost" data-ai-draft="${esc(t.key)}">和 AI 讨论</button>
      </div>
    </article>`
  }

  /* ---------------- 我的匹配 ---------------- */

  function groupMatches(list) {
    const map = new Map()
    for (const m of list) {
      const key = S.matchGroup === 'target' ? targetBucket(m.target) : m.target.category
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(m)
    }
    return [...map.entries()].map(([key, items]) => {
      if (S.matchGroup === 'target') return { key, title: key, desc: `${items.length} 项 · 具体对象见卡片`, items }
      const c = (S.data.categories || []).find((x) => x.key === key) || { label: key, desc: '' }
      const ok = items.filter((x) => x.tier === 'all' || x.tier === 'partial').length
      return { key, title: c.label, desc: `${c.desc || ''}${c.desc ? ' · ' : ''}${items.length} 项 · 可申请 ${ok}`, items }
    })
  }

  function renderMatch() {
    const p = currentProfile()
    const missing = requiredMissing(p)
    if (missing.length) {
      return `
        <section class="page-head"><div><h1>我的匹配</h1><p>匹配被锁住：还差 ${missing.length} 项档案信息。补齐后才会按条件对照并给分数。</p></div><div class="spacer"></div><button class="btn" data-action="edit-profile">完善档案</button></section>
        ${setupGate(missing)}
        <div class="notice"><b>为什么锁住：</b>缺“医保/居住地/治疗医院”等关键项时，任何分数都会把“不知道”误读成“不符合”。政策检索不需要这些条件，仍可先看。</div>
      `
    }
    const all = matchAll(p).sort(matchSort)
    const filters = ['可申请', '待补信息', '全部', '硬性不满足']
    const filterCounts = {
      可申请: all.filter((m) => m.tier === 'all' || m.tier === 'partial').length,
      待补信息: all.filter((m) => m.tier === 'need').length,
      全部: all.length,
      硬性不满足: all.filter((m) => m.tier === 'fail').length,
    }
    const list = all.filter((m) => {
      if (S.matchFilter === '可申请') return m.tier === 'all' || m.tier === 'partial'
      if (S.matchFilter === '待补信息') return m.tier === 'need'
      if (S.matchFilter === '硬性不满足') return m.tier === 'fail'
      return true
    })
    const start = `政策库 ${policyPools().length} 条 · 与你当前档案相关 ${all.filter((m) => m.tier !== 'fail').length} 条 · 不是全库扫描，只按你已确认字段对照`
    return `
      <section class="page-head">
        <div><h1>我的匹配</h1><p>${esc(start)}。百分数 = 对得上的项 ÷ 已对照项；待确认按 0 计，只偏低不偏高。可对照项少于 2 项时不给百分数。</p></div>
        <div class="spacer"></div>
        <button class="btn" data-action="edit-profile">补充/修改档案</button>
      </section>
      <div class="filters">
        ${filters.map((f) => `<button class="chip" data-match-filter="${f}" aria-pressed="${S.matchFilter === f}">${f}</button>`).join('')}
        <span class="muted">共 ${list.length} 项</span>
      </div>
      <div class="notice action"><b>怎么读这张卡：</b>✓ 是记录里已填且与条件一致；✕ 是记录与条件不一致（硬性条件会单列）；? 是档案里还没填。✕ 和 ? 排在前面，先补信息再判断。</div>
      <div class="section-title" style="margin-top:16px"><h2>分组方式</h2><span>按场景分类，或按“去哪办”的对象分类</span></div>
      <div class="seg" role="tablist" aria-label="匹配分组方式">
        <button role="tab" aria-selected="${S.matchGroup === 'category'}" data-match-group="category">按场景分类</button>
        <button role="tab" aria-selected="${S.matchGroup === 'target'}" data-match-group="target">按办理对象</button>
      </div>
      ${list.length ? groupMatches(list).map((g) => `<div class="section-title"><h2>${esc(g.title)}</h2><span>${esc(g.desc)}</span></div><div class="grid">${g.items.map(policyCard).join('')}</div>`).join('') : '<div class="empty" style="margin-top:14px"><h3>这个筛选下没有条目</h3><p>换一个筛选，或先补充档案里的关键字段。</p><button class="btn" data-match-filter="全部">看全部</button></div>'}
    `
  }

  /* ---------------- 检索 ---------------- */

  function filteredPolicies() {
    const q = S.query
    const kw = q.kw.trim().toLowerCase()
    return policyPools().filter((t) => {
      if (q.category !== '全部' && t.category !== q.category) return false
      if (q.region !== '全部' && q.region !== '全国') {
        const scope = t.regionScope || []
        const province = (S.data.regionCityProvince || {})[q.region] || q.region
        if (!scope.includes(q.region) && !scope.includes(province) && !scope.includes('全国')) return false
      }
      if (q.cancer !== '全部' && !(t.cancerScope || []).includes(q.cancer) && !(t.cancerScope || []).includes('全部')) return false
      if (kw) {
        const hay = `${t.title} ${t.summary} ${t.authority || ''} ${(t.tags || []).join(' ')}`.toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    }).sort((a, b) => (LEVEL_ORDER[a.level] ?? 9) - (LEVEL_ORDER[b.level] ?? 9) || a.title.localeCompare(b.title))
  }

  function renderSearch() {
    const list = filteredPolicies()
    const cats = [{ key: '全部', label: '全部' }, ...(S.data.categories || [])]
    const regions = ['全部', '全国', '上海', '北京', '广州', '深圳', '成都', '武汉', '太原', '西安', '广东', '四川', '湖北', '山西', '陕西']
    const cancers = ['全部', '胰腺癌', '肺癌', '乳腺癌', '结直肠癌', '胃癌', '肝癌', '白血病', '儿童肿瘤', '罕见肿瘤']
    return `
      <section class="page-head"><div><h1>政策检索</h1><p>按关键词、场景、参保地、癌种筛选。这里只按条件排，不显示符合度分数；要看和你档案的对照，请去「我的匹配」。</p></div></section>
      <div class="filters">
        <input type="search" data-filter="kw" value="${esc(S.query.kw)}" placeholder="搜政策名、关键词，如：异地、赠药、护理补贴" aria-label="搜索政策">
        <select data-filter="category" aria-label="政策场景">${cats.map((c) => `<option value="${esc(c.key)}" ${S.query.category === c.key ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select>
        <select data-filter="region" aria-label="参保地">${regions.map((r) => `<option ${S.query.region === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
        <select data-filter="cancer" aria-label="癌种">${cancers.map((r) => `<option ${S.query.cancer === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
        <button class="btn small" data-action="clear-filters">清空条件</button>
      </div>
      <p class="muted">返回 ${list.length} 条 / 共 ${policyPools().length} 条。政策会调整，点开详情看核对日期与官方入口。</p>
      <div class="grid">
        ${list.length ? list.map((t) => `<article class="card policy-card">
          <div class="card-top"><span class="pill ${(S.data.categories.find((c) => c.key === t.category) || {}).tone || 'soft'}">${esc((S.data.categories.find((c) => c.key === t.category) || {}).short || '政策')}</span><span class="pill soft">${esc(t.level || '')}</span>${t.targetType === 'aid' ? '<span class="pill ok">基金会</span>' : ''}</div>
          <h3>${esc(t.title)}</h3>
          <p class="summary">${esc(t.summary)}</p>
          <div class="card-foot"><span class="muted">${esc(t.authority || '')} · 核对 ${esc(t.source?.verified || '未标注')}</span></div>
          <div class="card-actions"><button class="btn small primary" data-open-policy="${esc(t.key)}">看详情</button><button class="btn small ghost" data-ai-draft="${esc(t.key)}">和 AI 讨论</button></div>
        </article>`).join('') : '<div class="empty"><h3>没有命中</h3><p>换一个关键词或清空条件重试；也可以直接看同场景下的全部政策。</p><button class="btn" data-action="clear-filters">清空条件</button></div>'}
      </div>
    `
  }

  /* ---------------- 场景页 ---------------- */

  function scenePage(catKey, title, desc, extraHtml) {
    const p = currentProfile()
    const missing = requiredMissing(p)
    const ready = missing.length === 0
    const list = (ready ? matchAll(p) : policyPools().map((t) => ({ target: t }))).filter((m) => m.target.category === catKey)
      .sort(ready ? matchSort : (a, b) => a.target.title.localeCompare(b.target.title))
    const gateNotice = ready ? '' : `<div class="notice"><b>先完善档案再对照：</b>还差 ${missing.length} 项（${esc(missing.map(requiredLabel).join('、'))}）。本页仍可浏览政策，但不显示匹配分数。</div>`
    return `
      <section class="page-head"><div><h1>${esc(title)}</h1><p>${esc(desc)}</p></div><div class="spacer"></div><button class="btn" data-view="search">在检索页看全部</button></section>
      ${gateNotice}
      ${extraHtml || ''}
      <div class="section-title"><h2>${ready ? `与你档案相关的 ${list.length} 条` : `本场景 ${list.length} 条政策`}</h2><span>${ready ? '按条件符合度排；不是资格认定' : '完善档案后显示条件对照'}</span></div>
      <div class="grid">${list.length ? list.map(policyCard).join('') : '<div class="empty"><h3>这个场景下暂时没有可对照条目</h3><p>可以先看检索页，或补充档案后再来。</p></div>'}</div>
    `
  }

  /* ---------------- 地区政策入口（国家/城市分类，点击打开官方入口） ---------------- */

  function regionHubList() {
    return S.data.regionHubs || []
  }

  function selectedRegionHub() {
    const hubs = regionHubList()
    return hubs.find((h) => h.key === S.regionKey) || hubs[0] || null
  }

  function regionProfileMatch(hub, profile) {
    if (!hub || hub.key === 'national' || !profile) return false
    const region = profile.facts?.region
    return region === hub.province || region === hub.name
  }

  async function setRegionFromHub(key) {
    const hub = regionHubList().find((h) => h.key === key)
    if (!hub || hub.key === 'national') { toast('全国入口不改变参保地'); return }
    const p = currentProfile()
    if (!p) return
    const next = hub.province
    try {
      if (IS_HOSTED) {
        await api(`/subjects/${encodeURIComponent(S.profileKey)}/facts`, { facts: { region: next } })
        await refreshBootstrap()
        toast(`参保地已设为 ${next}${hub.type === 'city' ? `（${hub.name}）` : ''}；匹配已按新参保地重算`)
      } else {
        p.facts = { ...(p.facts || {}), region: next }
        toast(`演示态：参保地已设为 ${next}${hub.type === 'city' ? `（${hub.name}）` : ''}；刷新会重置`, 'warn')
      }
      render()
    } catch (error) {
      toast('设置失败：' + error.message, 'danger')
    }
  }

  function copyKeyword(text) {
    try {
      navigator.clipboard?.writeText(text).then(
        () => toast('已复制：' + text),
        () => toast('复制失败，请手动选中复制'),
      )
    } catch { toast('复制失败，请手动选中复制') }
  }

  function renderRegions() {
    const hubs = regionHubList()
    if (!hubs.length) return '<div class="empty"><h3>地区入口尚未载入</h3><p>请重新载入本机数据。</p></div>'
    const hub = selectedRegionHub()
    const p = currentProfile()
    const profileRegion = p?.facts?.region || ''
    const same = regionProfileMatch(hub, p)
    const rules = (hub.ruleKeys || []).map((k) => (S.data.insuranceRules || []).find((r) => r.key === k)).filter(Boolean)
    const national = (S.data.policies || []).filter((x) => String(x.level || '').includes('国家')).slice(0, 6)
    const portals = (hub.portals || []).map((x) => `<article class="card portal-card">
      <div class="card-top"><span class="pill action">${esc(x.category)}</span><span class="pill soft">脚本 ${esc(x.status || '未测')}</span></div>
      <h3>${esc(x.title)}</h3>
      <p>${esc(x.note || '')}</p>
      <div class="card-foot"><button class="btn small primary" data-external="${esc(x.url)}">打开官方入口 ↗</button><span class="muted">核对 ${esc(x.verified || '未标注')}</span></div>
    </article>`).join('')

    return `
      <section class="page-head">
        <div><h1>地区政策入口</h1><p>按国家与城市整理官方入口。这里只负责“去哪里办/看原文”，匹配仍按你档案里的<strong>参保地</strong>；异地就医要同时看参保地和就医地。</p></div>
        <div class="spacer"></div>
        <button class="btn" data-view="match">回到我的匹配</button>
      </section>
      <div class="filters" role="tablist" aria-label="地区选择">
        ${hubs.map((h) => `<button class="chip" data-region="${esc(h.key)}" aria-pressed="${hub.key === h.key}">${esc(h.name)}</button>`).join('')}
      </div>
      <div class="notice"><b>城市页不是匹配轴：</b>同一项政策可能由参保地、就医地共同决定。点“设为我的参保地”才会改档案并重算匹配；只浏览不会改任何资料。</div>

      <div class="card" style="margin-top:14px">
        <div class="card-top">
          <span class="pill action">${esc(hub.level)}</span>
          <span class="pill soft">${esc(hub.name)}${hub.province && hub.province !== '—' && hub.province !== hub.name ? ` · ${esc(hub.province)}` : ''}</span>
          ${same ? '<span class="pill ok">与你档案参保地一致</span>' : ''}
          ${hub.key !== 'national' ? `<span class="pill ${profileRegion ? 'warn' : 'soft'}">你档案参保地：${esc(profileRegion || '未填')}</span>` : ''}
        </div>
        <h2 style="margin:6px 0 8px">${esc(hub.name)} · 官方入口</h2>
        <p style="margin:0 0 12px;color:var(--ink-2)">${esc(hub.summary || '')}</p>
        <div class="card-foot">
          ${hub.key !== 'national' ? `<button class="btn primary" data-set-region="${esc(hub.key)}">设为我的参保地（${esc(hub.province)}）</button>` : '<button class="btn" data-view="search">看全国通用政策</button>'}
          <button class="btn" data-view="search" data-region-search="${esc(hub.name)}">在政策检索中筛这个地区</button>
        </div>
        <p class="muted" style="margin-bottom:0">链接核对日期 ${esc((hub.portals || [])[0]?.verified || '2026-11-19')}；政策与栏目会调整，以官网最新页面为准。脚本检测 412/000 表示反爬或脚本不可达，浏览器通常仍可打开。</p>
      </div>

      <div class="section-title"><h2>电话与线上咨询</h2><span>先电话问清材料，再跑窗口</span></div>
      <div class="grid">${(hub.hotlines || []).map((x) => `<div class="card"><div class="card-top"><span class="pill action">${esc(x.label)}</span></div><h3 class="hotline-number">${esc(x.number)}</h3><p>${esc(x.note || '')}</p></div>`).join('')}</div>
      ${(hub.onlineConsult || []).length ? `<div class="notice action" style="margin-top:12px"><b>线上咨询：</b>${hub.onlineConsult.map((x) => `<button class="btn small" data-external="${esc(x.url)}">${esc(x.label)} ↗</button>`).join(' ')}</div>` : ''}

      <div class="section-title"><h2>${hub.key === 'national' ? '国家官方入口' : '四个官方入口'}</h2><span>医保 / 政务 / 民政 / 残联${hub.key === 'national' ? ' / 税务 / 药品 / 试验' : ''}</span></div>
      <div class="grid">${portals}</div>

      <div class="section-title"><h2>在官网搜这些词</h2><span>点一下复制，粘贴到上方入口的站内搜索</span></div>
      <div class="filters">${(hub.keywords || []).map((k) => `<button class="chip" data-copy-text="${esc(k)}">${esc(k)}</button>`).join('')}</div>

      <div class="section-title"><h2>本地细则（本台已整理）</h2><span>${rules.length ? '只列公开口径，具体以当地为准' : '本台尚未整理该城市的独立细则'}</span></div>
      ${rules.length ? `<div class="grid">${rules.map((r) => `<article class="card"><div class="card-top"><span class="pill action">${esc(r.region)}</span><span class="pill soft">${esc(r.category)}</span></div><h3>${esc(r.title)}</h3><p>${esc(r.summary)}</p><p class="muted">${esc(r.detail)}</p><div class="card-foot"><button class="btn small" data-external="${esc(r.source)}">打开官方入口 ↗</button></div></article>`).join('')}</div>` : '<div class="empty"><h3>还没有这个城市的独立细则</h3><p>先打开上方医保局入口，用“在官网搜这些词”里的关键词查；本台不编造地方金额与时限。</p></div>'}

      <div class="section-title"><h2>全国通用政策</h2><span>与城市无关的底层规则，先看这几条</span></div>
      <div class="grid">${national.map((x) => `<article class="card"><div class="card-top"><span class="pill action">国家</span></div><h3>${esc(x.title)}</h3><p>${esc(x.summary)}</p><div class="card-foot"><button class="btn small primary" data-open-policy="${esc(x.key)}">看详情与官方入口</button></div></article>`).join('')}</div>
    `
  }

  function renderInsurance() {
    const rules = (S.data.insuranceRules || []).filter((r) => ['异地就医', '门诊慢特病'].includes(r.category))
    const extra = `
      <div class="card">
        <div class="section-title" style="margin-top:0"><h2>异地就医三步</h2><span>先备案 → 选定点 → 持码卡就医</span></div>
        <div class="steps">
          <div class="step"><b>1 先备案</b><span>国家医保服务平台 APP / 异地就医备案小程序；长期居住、转诊、临时外出选对类型。</span></div>
          <div class="step"><b>2 选定点</b><span>查就医地联网定点医院/药店；门诊慢特病要确认医院开通了对应病种。</span></div>
          <div class="step"><b>3 持码卡就医</b><span>挂号、住院登记、结算出示医保电子凭证或社保卡；保留结算单、发票、费用清单、出院小结。</span></div>
        </div>
      </div>
      ${rules.length ? `<div class="section-title"><h2>地区细则（示例）</h2><span>只列公开口径，具体以参保地为准</span></div><div class="grid-2">${rules.map((r) => `<div class="card"><div class="card-top"><span class="pill action">${esc(r.region)}</span><span class="pill soft">${esc(r.category)}</span></div><h3>${esc(r.title)}</h3><p>${esc(r.summary)}</p><p class="muted" style="margin-top:6px">${esc(r.detail)}</p><div class="card-foot"><a class="btn small" href="${esc(r.source)}" data-external="${esc(r.source)}" rel="noopener noreferrer">官方入口 ↗</a></div></div>`).join('')}</div>` : ''}
    `
    return scenePage('insurance', '医保与异地就医', '异地治疗先把备案和门诊慢特病认定做对；住院、门诊、药店是三条不同的结算通道。', extra)
  }

  function renderCritical() {
    const extra = `<div class="notice"><b>三重保障的顺序：</b>基本医保 → 大病保险 → 医疗救助。大病保险通常自动结算；医疗救助要先认定身份或因病致贫，别等到出院才问。</div>`
    return scenePage('critical', '大病保险与医疗救助', '医保报完仍然吃力的家庭，看大病保险和医疗救助；两条都不是“自动全报”，要按身份和认定走。', extra)
  }

  function renderDisability() {
    const extra = `<div class="notice action"><b>先办残疾人证：</b>肿瘤术后功能障碍也可以评残；没有残疾人证，两项补贴、辅具补贴、康复救助通常都申请不了。评残不收费或按当地规定。</div>`
    return scenePage('disability', '残疾与护理补贴', '残疾人证是前置；困难生活补贴看低保/低保边缘，重度护理补贴看一级/二级，两项可以同时领。', extra)
  }

  /* ---------------- 病友社区（独立一级页） ---------------- */

  function communityCard(x) {
    const featured = !!x.featured
    return `<article class="card community-card${featured ? ' featured-community' : ''}">
      <div class="card-top">
        ${featured ? '<span class="pill danger">优先推荐</span>' : ''}
        <span class="pill action">病友社区</span>
        ${(x.cancerScope || []).length ? `<span class="pill soft">${esc(x.cancerScope.join(' / '))}</span>` : ''}
        <span class="pill soft">${esc(x.area || '')}</span>
      </div>
      <h3>${esc(x.title)}</h3>
      <p>${esc(x.summary)}</p>
      ${(x.joinGuide || []).length ? `<div class="join-guide"><b>加入路径</b><ol>${x.joinGuide.map((g) => `<li>${esc(g)}</li>`).join('')}</ol>${x.joinCopy ? `<button class="btn small primary" data-copy-text="${esc(x.joinCopy)}">复制「${esc(x.joinCopy)}」</button>` : ''}</div>` : ''}
      <div class="psych-contact">
        ${x.email ? `<b class="psych-phone small">${esc(x.email)}</b>` : '<span class="muted">联系方式以公众号/官网公布为准</span>'}
        <small>${esc(x.hours || '')}${x.org ? ' · ' + esc(x.org) : ''}</small>
      </div>
      <div class="card-foot">
        ${(x.online || []).map((o) => o.url ? `<button class="btn small" data-external="${esc(o.url)}">${esc(o.label)} ↗</button>` : `<span class="pill soft">${esc(o.label)}</span>`).join(' ')}
        ${x.source && /^https:/.test(x.source) ? `<button class="btn small ghost" data-external="${esc(x.source)}">来源 ↗</button>` : ''}
        <span class="muted">${esc(x.org || '')}</span>
      </div>
    </article>`
  }

  function renderCommunities() {
    const items = S.data.patientCommunities || []
    const filters = ['全部', '胰腺癌', '结直肠癌', '淋巴瘤', '肺癌', '乳腺癌', '肿瘤']
    const current = S.communityFilter || '全部'
    const list = items.filter((x) => current === '全部' || (x.cancerScope || []).some((s) => s.includes(current) || current.includes(s)))
    return `
      <section class="page-head"><div><h1>病友社区</h1><p>按癌种选择病友社区。小胰宝社区优先；社区是病友互助与信息支持，不替代医生诊疗。入群/关注方式以公众号/官网最新公布为准。</p></div>
        <div class="spacer"></div><button class="btn" data-view="psych">心理与安宁</button>
      </section>
      <div class="filters" role="tablist" aria-label="按癌种筛选病友社区">
        ${filters.map((f) => `<button class="chip" data-community-filter="${f}" aria-pressed="${current === f}">${f}</button>`).join('')}
        <span class="muted">共 ${list.length} 个社区</span>
      </div>
      <div class="notice action"><b>小胰宝优先：</b>胰腺癌患者家属先关注公众号「小胰宝助手」→ 发送「加群」；其他癌种按下方标签选对应社区。</div>
      ${list.length ? `<div class="grid">${list.map(communityCard).join('')}</div>` : '<div class="empty"><h3>这个癌种下暂无收录社区</h3><p>可先看「心理与安宁」里的热线与康复组织，或换一个筛选。</p><button class="btn" data-community-filter="全部">看全部</button></div>'}
      <div class="notice" style="margin-top:16px"><b>边界：</b>本台只做入口整理；病友群内的诊疗建议不能替代主管医生。警惕以“代办入群/代办救助”为名收费的行为。</div>
    `
  }

  /* ---------------- 心理支持 / 安宁疗护 / 哀伤支持 ---------------- */

  function renderPsych() {
    const items = S.data.psychSupport || []
    const groups = [
      ['psych-community', '心理支持社区', '跨癌种心理公益社区；小馨宝为小胰宝姊妹项目'],
      ['hotline', '心理支持热线', '先打热线；危机情况直接 12356 / 120 / 110'],
      ['org', '癌症患者心理与康复组织', '病友组织、社工与康复活动'],
      ['hospice', '安宁疗护', '缓解症状、照护与生命尊严，不加速也不拖延死亡'],
      ['advance', '逝者关怀 / 生前预嘱', '提前表达意愿，减少家属决策压力'],
      ['grief', '哀伤支持', '丧亲后的陪伴与辅导'],
    ]
    const typeLabel = { 'psych-community': '心理社区', hotline: '热线', org: '公益组织', hospice: '安宁疗护', advance: '生前预嘱', grief: '哀伤支持' }
    const card = (x) => `<article class="card psych-card${x.featured ? ' featured-community' : ''}">
      <div class="card-top">${x.featured ? '<span class="pill danger">优先推荐</span>' : ''}<span class="pill ${x.type === 'hotline' ? 'danger' : x.type === 'hospice' ? 'ok' : 'action'}">${esc(typeLabel[x.type] || x.type)}</span><span class="pill soft">${esc(x.area || '')}</span>${(x.cancerScope || []).length ? `<span class="pill soft">${esc(x.cancerScope.join(' / '))}</span>` : ''}</div>
      <h3>${esc(x.title)}</h3>
      <p>${esc(x.summary)}</p>
      ${(x.joinGuide || []).length ? `<div class="join-guide"><b>加入路径</b><ol>${x.joinGuide.map((g) => `<li>${esc(g)}</li>`).join('')}</ol>${x.joinCopy ? `<button class="btn small primary" data-copy-text="${esc(x.joinCopy)}">复制「${esc(x.joinCopy)}」</button>` : ''}</div>` : ''}
      <div class="psych-contact">
        ${x.phone ? `<b class="psych-phone${x.phone.length > 16 ? ' small' : ''}">${esc(x.phone)}</b>` : x.email ? `<b class="psych-phone small">${esc(x.email)}</b>` : '<span class="muted">电话以官网/公众号公布为准</span>'}
        <small>${esc(x.hours || '')}${x.org ? ' · ' + esc(x.org) : ''}</small>
      </div>
      <div class="card-foot">${(x.online || []).map((o) => o.url ? `<button class="btn small" data-external="${esc(o.url)}">${esc(o.label)} ↗</button>` : `<span class="pill soft">${esc(o.label)}</span>`).join(' ')}<span class="muted">来源：${esc(x.org || '')}</span></div>
    </article>`
    return `
      <section class="page-head"><div><h1>心理与安宁</h1><p>癌症患者与家属的心理支持热线、病友/康复组织、安宁疗护、生前预嘱与哀伤支持。这里只做入口整理，不提供心理咨询或医疗建议。</p></div></section>
      <div class="notice danger"><b>如果现在有自伤/自杀想法：</b>立即拨打 <b>12356</b>、<b>120</b> 或 <b>110</b>，或去最近急诊；不要等本台回复。热线是公益支持，不替代精神科诊疗。</div>
      ${groups.map(([key, label, desc]) => {
        const list = items.filter((x) => x.type === key)
        if (!list.length) return ''
        return `<div class="section-title"><h2>${esc(label)}</h2><span>${esc(desc)}</span></div><div class="grid">${list.map(card).join('')}</div>`
      }).join('')}
      <div class="notice" style="margin-top:16px"><b>边界：</b>热线与公益组织的信息会调整，拨打前以官网/公众号最新公布为准；安宁疗护与生前预嘱不替代医生诊疗，具体医疗决策请与主管医生讨论。</div>
    `
  }

  function renderFunds() {
    const p = currentProfile()
    const all = (S.data.aidPrograms || []).map((a) => ({ ...a, targetType: 'aid', category: 'fund' }))
    const matches = all.map((a) => matchTarget(a, p)).sort(matchSort)
    const kinds = unique(all.map((a) => a.kind))
    return `
      <section class="page-head"><div><h1>基金会与慈善援助</h1><p>赠药、治疗费、儿童专项、交通营养与心理支持。本台只收录肿瘤相关基金会；非肿瘤罕见病请使用单独的罕见病工作台。基金会项目随药品和资金调整，申请前一定看官网当前公告；本页只做入口与材料整理。</p></div></section>
      <div class="notice danger"><b>三条边界：</b>① 正规基金会申请不收费，收费代办一律警惕；② 医保已结算的发票通常不能重复用于赠药；③ 同一项目不能重复申请，不同基金会可分别问。</div>
      <div class="filters">${kinds.map((k) => `<span class="chip">${esc(k)}</span>`).join('')}<span class="muted">共 ${all.length} 个通道</span></div>
      ${(() => {
        const groups = new Map()
        for (const m of matches) {
          const key = m.target.kind || '其他'
          if (!groups.has(key)) groups.set(key, [])
          groups.get(key).push(m)
        }
        return [...groups.entries()].map(([kind, items]) => `<div class="section-title"><h2>${esc(kind)}</h2><span>${items.length} 个通道 · 办理对象见卡片</span></div><div class="grid">${items.map(policyCard).join('')}</div>`).join('')
      })()}
    `
  }

  function renderDrugs() {
    const q = S.query
    const kw = q.kw.trim().toLowerCase()
    const list = (S.data.drugs || []).filter((d) => {
      if (q.cancer !== '全部' && !(d.cancerScope || []).includes(q.cancer)) return false
      if (kw) {
        const hay = `${d.generic} ${d.brand} ${d.indication} ${d.catalog}`.toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    })
    const cancers = ['全部', '胰腺癌', '肺癌', '乳腺癌', '结直肠癌', '胃癌', '肝癌', '淋巴瘤', '白血病', '儿童肿瘤']
    return `
      <section class="page-head"><div><h1>医保目录与药品</h1><p>先查“在不在目录、有没有适应症限制”，再问医院有没有药、能不能走双通道。目录按年度调整，以下为常见药示例，以国家医保服务平台为准。</p></div></section>
      <div class="filters">
        <input type="search" data-filter="kw" value="${esc(q.kw)}" placeholder="搜通用名/商品名，如：奥希替尼、白蛋白紫杉醇" aria-label="搜索药品">
        <select data-filter="cancer" aria-label="癌种">${cancers.map((c) => `<option ${q.cancer === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      </div>
      <div class="notice"><b>两个动作：</b>查目录（国家医保服务平台 APP）；查配备（国谈药配备机构查询，分医院/药店）。乙类药先自付一定比例，再按医保比例报销。</div>
      <div class="table-wrap" style="margin-top:12px"><table>
        <thead><tr><th>通用名</th><th>目录</th><th>癌种</th><th>支付提示</th><th></th></tr></thead>
        <tbody>${list.map((d) => `<tr>
          <td><b>${esc(d.generic)}</b><br><span class="muted">${esc(d.brand)}</span></td>
          <td>${esc(d.catalog)}</td>
          <td>${esc((d.cancerScope || []).join(' / '))}</td>
          <td>${esc(d.note)}</td>
          <td><button class="btn small" data-open-drug="${esc(d.key)}">详情</button></td>
        </tr>`).join('')}</tbody>
      </table></div>
      ${list.length ? '' : '<div class="empty" style="margin-top:12px"><h3>没有命中</h3><p>换一个通用名或清空癌种筛选。</p></div>'}
    `
  }

  function renderCommercial() {
    const p = currentProfile()
    const list = matchAll(p).filter((m) => m.target.category === 'commercial').sort(matchSort)
    const extra = `
      <div class="grid-2">
        <div class="card">
          <div class="section-title" style="margin-top:0"><h2>二次理赔五步</h2><span>先医保结算，再商保</span></div>
          <div class="steps">
            <div class="step"><b>1 报案</b><span>出院后尽快联系保险公司/惠民保公众号，问清材料和时效。</span></div>
            <div class="step"><b>2 备四件套</b><span>医保结算单、发票原件、费用总清单、出院小结/病历。</span></div>
            <div class="step"><b>3 提交</b><span>线上上传或柜面提交；保留回执与快递单号。</span></div>
            <div class="step"><b>4 核对</b><span>核对免赔额、赔付比例、是否扣减已报销金额。</span></div>
            <div class="step"><b>5 到账</b><span>到账后保存理赔结算单，供医疗救助/基金会使用。</span></div>
          </div>
        </div>
        <div class="card">
          <div class="section-title" style="margin-top:0"><h2>最容易漏的材料</h2><span>缺一项就可能退回</span></div>
          <ul>
            <li>医保结算单（含大病保险支付）</li>
            <li>发票原件或加盖报销机构公章的复印件</li>
            <li>费用总明细清单（不是日清单）</li>
            <li>出院小结/病案首页</li>
            <li>病理报告、诊断证明（重疾险尤其重要）</li>
            <li>其他保险已赔付证明（如有）</li>
          </ul>
          <p class="muted">费用补偿型医疗险不能让同一笔费用重复报销超过实际支出；重疾险是确诊给付，不受此限。</p>
        </div>
      </div>
    `
    return scenePage('commercial', '商保与二次理赔', '惠民保、医疗险、重疾险是三条不同的合同；先看保单责任，再按“医保结算单 + 发票 + 清单 + 病历”四件套准备。', extra + `<div class="grid" style="margin-top:14px">${list.map(policyCard).join('')}</div>`)
  }


  /* ---------------- 申请台账 ---------------- */

  function appItem(a) {
    const tone = statusTone(a.status)
    const d = daysUntil(a.dueOn)
    const dueText = a.dueOn ? `${a.dueOn}${d !== null ? `（${d < 0 ? '已逾期 ' + Math.abs(d) + ' 天' : d === 0 ? '今天' : '还剩 ' + d + ' 天'}）` : ''}` : '无截止日'
    return `<div class="tl-item">
      <div class="tl-date">${esc(a.startedOn || '—')}</div>
      <div class="tl-main"><b>${esc(a.title)} ${a.private ? '<span class="pill soft">私密</span>' : ''}</b><span>${esc(a.note || '')}</span><span class="muted">截止：${esc(dueText)}</span></div>
      <div class="tl-actions"><span class="status-chip ${tone}">${esc(a.status)}</span><button class="btn small" data-edit-application="${esc(a.id)}">更新</button><button class="btn small ghost" data-toggle-app-private="${esc(a.id)}">${a.private ? '取消私密' : '设为私密'}</button></div>
    </div>`
  }

  /* ---------------- 新特药 / 赠药 ---------------- */

  function newDrugList() {
    return (S.data.drugs || []).filter((d) => d.newDrug || /国谈|新特药/.test(d.catalog || ''))
  }

  function papProgramList() {
    return (S.data.aidPrograms || []).filter((a) => ['赠药', '专项基金', '治疗费'].includes(a.kind))
  }

  function renderNewDrugs() {
    const tab = S.newDrugTab || 'drugs'
    const tabs = [['drugs', '新特药'], ['pap', '赠药/援助项目'], ['flow', '费用路径']]
    const drugs = newDrugList()
    const pap = papProgramList()
    const kw = (S.newDrugKw || '').trim().toLowerCase()
    const filtered = drugs.filter((d) => !kw || `${d.generic} ${d.brand || ''} ${d.indication || ''}`.toLowerCase().includes(kw))
    const head = `
      <section class="page-head"><div><h1>新特药/赠药</h1><p>先查“药在不在医保目录、医院/双通道有没有”，再看药企或基金会有没有赠药/援助项目。这里只做目录与项目入口，不承诺能申请到；以医生处方、医保目录、基金会当前公告为准。</p></div>
        <div class="spacer"></div><button class="btn" data-view="drugs">查完整药品目录</button>
      </section>
      <div class="seg" role="tablist" aria-label="新特药与赠药分类">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" data-newdrug-tab="${k}">${l}</button>`).join('')}</div>
    `
    if (tab === 'pap') {
      const p = currentProfile()
      const groups = new Map()
      for (const a of pap) {
        const key = a.kind || '援助项目'
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(matchTarget({ ...a, targetType: 'aid', category: 'fund' }, p))
      }
      return head + `
        <div class="notice danger" style="margin-top:14px"><b>赠药三条边界：</b>① 正规项目申请不收费；② 医保已结算的发票通常不能重复用于赠药；③ 项目随药品/适应症/资金调整，申请前看官网当前公告。</div>
        ${[...groups.entries()].map(([kind, items]) => `<div class="section-title"><h2>${esc(kind)}</h2><span>${items.length} 个项目 · 办理对象见卡片</span></div><div class="grid">${items.map(policyCard).join('')}</div>`).join('')}
      `
    }
    if (tab === 'flow') {
      return head + `
        <div class="card" style="margin-top:14px">
          <div class="section-title" style="margin-top:0"><h2>从处方到赠药的六步</h2><span>先医保、后商保/赠药，避免重复享受</span></div>
          <div class="steps">
            <div class="step"><b>1 医生开处方</b><span>确认适应症、基因检测（如需要）和用药方案；处方是后续目录/双通道/赠药的第一份材料。</span></div>
            <div class="step"><b>2 查医保目录</b><span>国家医保服务平台 APP → 药品目录查询；看甲乙类、支付标准和“限适应症”。</span></div>
            <div class="step"><b>3 查医院/双通道</b><span>医院有没有药；没有就问双通道定点药店，凭外配处方享受同等报销。</span></div>
            <div class="step"><b>4 查赠药/援助项目</b><span>药企/基金会官网或公众号看当前项目；确认癌种、适应症、经济标准和自费周期。</span></div>
            <div class="step"><b>5 备医学+经济材料</b><span>病理、治疗记录、影像、自费发票、低保证明/街道低收入证明、医生评估表。</span></div>
            <div class="step"><b>6 提交与随访</b><span>项目办/医院社工提交；入组后按项目要求提交生存证明/疗效评估，别断访。</span></div>
          </div>
          <div class="card-foot"><button class="btn primary" data-newdrug-tab="drugs">看新特药</button><button class="btn" data-newdrug-tab="pap">看赠药项目</button></div>
        </div>
        <div class="notice" style="margin-top:14px"><b>费用边界：</b>医保、商保、赠药通常不能对同一批药重复报满；每一步都保留上一层的结算单/发票，申请下一层时如实提供。</div>
      `
    }
    return head + `
      <div class="filters" style="margin-top:14px"><input type="search" data-filter="newDrugKw" value="${esc(S.newDrugKw)}" placeholder="搜通用名/商品名/适应症，如：奥希替尼、肺癌" aria-label="搜索新特药"></div>
      <div class="notice"><b>新特药口径：</b>这里列国谈药/新特药目录中的常见示例；是否在院、能否双通道、支付限制以国家医保服务平台和医院为准。</div>
      <div class="table-wrap" style="margin-top:12px"><table>
        <thead><tr><th>药品</th><th>目录</th><th>适应症</th><th>支付提示</th><th>赠药项目</th><th></th></tr></thead>
        <tbody>${filtered.map((d) => `<tr>
          <td><b>${esc(d.generic)}</b><br><span class="muted">${esc(d.brand || '')}</span></td>
          <td>${esc(d.catalog)}</td>
          <td>${esc((d.cancerScope || []).join(' / '))}<br><span class="muted">${esc(d.indication || '')}</span></td>
          <td>${esc(d.note || '')}</td>
          <td>${d.pap ? `<span class="pill warn">有赠药项目</span><br><span class="muted">${esc(d.pap)}</span>` : '<span class="muted">未标注</span>'}</td>
          <td><button class="btn small" data-open-drug="${esc(d.key)}">详情</button></td>
        </tr>`).join('')}</tbody>
      </table></div>
      ${filtered.length ? '' : '<div class="empty" style="margin-top:12px"><h3>没有命中</h3><p>换一个通用名或清空搜索。</p></div>'}
    `
  }

  /* ---------------- 费用与报销 ---------------- */

  function expenseRecords(profile) {
    return ((profile && profile.entries) || []).filter((e) => e.kind === 'expense' && !e.private)
  }

  function expenseSelfPay(rec) {
    const d = rec.data || {}
    if (d.selfPay !== undefined && d.selfPay !== null && d.selfPay !== '') return Number(d.selfPay) || 0
    const total = Number(d.total) || 0
    return Math.max(0, total - (Number(d.insurancePay) || 0) - (Number(d.commercialPay) || 0) - (Number(d.fundPay) || 0))
  }

  function expenseYearOptions(records) {
    const years = new Set()
    for (const r of records) {
      const y = (r.data && r.data.year) || (r.date || '').slice(0, 4)
      if (y) years.add(String(y))
    }
    return [...years].sort((a, b) => b.localeCompare(a))
  }

  function expenseSummary(records) {
    const out = { count: records.length, total: 0, insurance: 0, commercial: 0, fund: 0, self: 0, missing: 0 }
    for (const r of records) {
      const d = r.data
      if (!d || !d.total) { out.missing++; continue }
      out.total += Number(d.total) || 0
      out.insurance += Number(d.insurancePay) || 0
      out.commercial += Number(d.commercialPay) || 0
      out.fund += Number(d.fundPay) || 0
      out.self += expenseSelfPay(r)
    }
    return out
  }

  function wan(n) {
    return `${(Number(n) / 10000).toFixed(2)} 万`
  }

  function renderExpenses() {
    const p = currentProfile()
    const all = expenseRecords(p)
    const privateCount = ((p.entries || []).filter((e) => e.kind === 'expense')).length - all.length
    const years = expenseYearOptions(all)
    if (S.expenseYear !== '全部' && !years.includes(S.expenseYear)) S.expenseYear = '全部'
    const records = S.expenseYear === '全部' ? all : all.filter((r) => (r.date || '').startsWith(S.expenseYear) || String(r.data?.year) === S.expenseYear)
    const sum = expenseSummary(records)
    const wanSelf = wan(sum.self)
    const hints = []
    if (sum.self >= 15000) hints.push({ text: `年度自付已超过 1.5 万，可在个税年度汇算申报“大病医疗专项附加扣除”（限额 8 万）`, view: 'search', label: '看个税扣除' })
    if (sum.self >= 20000) hints.push({ text: `自付金额较高，可申请医疗救助或“因病致贫重病患者”认定（当地起付线/比例为准）`, view: 'critical', label: '看救助路径' })
    hints.push({ text: '大病保险随居民医保自动结算；核对结算单上的“大病保险支付”一栏，漏了就打 12393', view: 'critical', label: '看大病保险' })
    const rows = records.map((r) => `<tr>
      <td>${esc(r.date || '—')}</td>
      <td><b>${esc(r.title)}</b><br><span class="muted">${esc(r.data?.hospital || '医院未填')}</span></td>
      <td class="tnum">${r.data?.total ? esc(String(r.data.total)) : '<span class="muted">缺</span>'}</td>
      <td class="tnum">${r.data?.insurancePay !== undefined && r.data?.insurancePay !== '' ? esc(String(r.data.insurancePay)) : '<span class="muted">缺</span>'}</td>
      <td class="tnum">${r.data?.commercialPay !== undefined && r.data?.commercialPay !== '' ? esc(String(r.data.commercialPay)) : '<span class="muted">缺</span>'}</td>
      <td class="tnum">${r.data?.fundPay !== undefined && r.data?.fundPay !== '' ? esc(String(r.data.fundPay)) : '<span class="muted">缺</span>'}</td>
      <td class="tnum"><b>${esc(String(expenseSelfPay(r)))}</b></td>
      <td>${r.data ? '' : '<span class="pill warn">缺结构化字段</span>'}</td>
    </tr>`).join('')
    return `
      <section class="page-head"><div><h1>费用与报销</h1><p>把“费用与票据”记成结构化费用：总额、医保、商保/惠民保、慈善赠药、自付。私密费用记录不进入本页与汇总。金额单位为元，政策联动只做提醒，不代表资格认定。</p></div>
        <div class="spacer"></div>
        <button class="btn primary" data-action="add-entry" data-kind="expense">＋ 新增费用记录</button>
      </section>
      <div class="filters">
        <select data-filter="expenseYear" aria-label="选择年度">
          <option value="全部" ${S.expenseYear === '全部' ? 'selected' : ''}>全部年度</option>
          ${years.map((y) => `<option value="${esc(y)}" ${S.expenseYear === y ? 'selected' : ''}>${esc(y)} 年</option>`).join('')}
        </select>
        <span class="muted">${records.length} 条费用记录${privateCount ? ` · 另有 ${privateCount} 条私密不含` : ''}</span>
      </div>
      <div class="grid-3">
        <div class="card stat"><b>${wan(sum.total)}</b><span>总费用（全部年度口径）</span></div>
        <div class="card stat"><b>${wan(sum.insurance)}</b><span>医保支付</span></div>
        <div class="card stat"><b>${wan(sum.commercial)}</b><span>商保/惠民保支付</span></div>
        <div class="card stat"><b>${wan(sum.fund)}</b><span>慈善/赠药支付</span></div>
        <div class="card stat"><b>${wanSelf}</b><span>个人自付合计</span></div>
        <div class="card stat"><b>${sum.missing}</b><span>缺结构化字段的记录</span></div>
      </div>
      ${hints.map((h) => `<div class="notice action" style="margin-top:12px"><b>${esc(h.text)}</b><button class="btn small" data-view="${h.view}">${esc(h.label)}</button></div>`).join('')}
      <div class="card" style="margin-top:14px"><div class="card-foot"><span class="muted">把算好的年度自付写回档案，匹配会自动用它对照救助/个税门槛。</span><button class="btn" data-sync-selfpay="${esc(S.expenseYear === '全部' ? String(new Date().getFullYear()) : S.expenseYear)}">同步 ${esc(S.expenseYear === '全部' ? String(new Date().getFullYear()) : S.expenseYear)} 年度自付到档案</button></div></div>
      <div class="section-title"><h2>费用明细</h2><span>按日期倒序；金额单位元</span></div>
      ${records.length ? `<div class="table-wrap"><table>
        <thead><tr><th>日期</th><th>费用记录</th><th>总费用</th><th>医保</th><th>商保/惠民保</th><th>慈善/赠药</th><th>自付</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>` : '<div class="empty" style="margin-top:12px"><h3>还没有费用记录</h3><p>从住院结算单开始记：总额、医保支付、自付。私密记录不会出现在这里。</p><button class="btn primary" data-action="add-entry" data-kind="expense">新增费用记录</button></div>'}
    `
  }

  async function syncAnnualSelfPay(year) {
    const p = currentProfile()
    const records = expenseRecords(p).filter((r) => (r.date || '').startsWith(year) || String(r.data?.year) === year)
    const selfYuan = expenseSummary(records).self
    const wanValue = Number((selfYuan / 10000).toFixed(2))
    try {
      if (IS_HOSTED) {
        await api(`/subjects/${encodeURIComponent(S.profileKey)}/facts`, { facts: { annualSelfPay: wanValue } })
        await refreshBootstrap()
        toast(`${year} 年度自付 ${wanValue} 万已写入档案；匹配已按新数值重算`)
      } else {
        p.facts = { ...(p.facts || {}), annualSelfPay: wanValue }
        toast(`演示态：${year} 年度自付 ${wanValue} 万已写入内存档案；刷新重置`, 'warn')
      }
      render()
    } catch (error) {
      toast('同步失败：' + error.message, 'danger')
    }
  }

  function renderApplications() {
    const p = currentProfile()
    const apps = (p.applications || []).slice().sort((a, b) => (a.dueOn || '9999').localeCompare(b.dueOn || '9999'))
    const list = S.appFilter === '全部' ? apps : apps.filter((a) => a.status === S.appFilter)
    const counts = APP_STATUSES.map((s) => [s, apps.filter((a) => a.status === s).length]).filter(([, n]) => n)
    return `
      <section class="page-head"><div><h1>申请台账</h1><p>只记你已经开始的申请：材料、截止日、当前状态。私密项不会进入导出与 AI 上下文。提醒只按你填的日期算，不代替经办机构通知。</p></div><div class="spacer"></div><button class="btn primary" data-action="add-application">＋ 新增申请</button></section>
      <div class="filters"><button class="chip" data-app-filter="全部" aria-pressed="${S.appFilter === '全部'}">全部 ${apps.length}</button>${counts.map(([s, n]) => `<button class="chip" data-app-filter="${esc(s)}" aria-pressed="${S.appFilter === s}">${esc(s)} ${n}</button>`).join('')}</div>
      ${list.length ? `<div class="timeline">${list.map(appItem).join('')}</div>` : '<div class="empty"><h3>这个状态下没有申请</h3><p>从政策详情页点“加入申请台账”，或点右上角新增。</p><button class="btn primary" data-action="add-application">新增申请</button></div>'}
    `
  }

  /* ---------------- 我的档案 ---------------- */

  function renderProfile() {
    const p = currentProfile()
    const entries = (p.entries || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    const missing = requiredMissing(p)
    const completeness = `<div class="card" style="margin-bottom:14px;border-color:${missing.length ? 'var(--warn)' : 'var(--line)'}">
      <div class="section-title" style="margin-top:0"><h2>匹配档案完整度</h2><span>${missing.length ? `还差 ${missing.length} / ${REQUIRED_FACTS.length} 项` : '7 / 7 · 已可匹配'}</span></div>
      ${missing.length ? `<p>补齐后才能开放「我的匹配」：</p><div class="missing-list">${missing.map((k) => `<span class="pill warn">${esc(requiredLabel(k))}</span>`).join('')}</div><div class="card-foot"><button class="btn primary" data-action="edit-profile">去完善档案</button></div>` : '<p class="muted">7 项关键信息已齐，匹配已开放；修改后会重新计算。</p>'}
    </div>`
    const facts = (S.data.factDefs || []).map((f) => `<div class="row" style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px dashed var(--line)"><span class="muted">${esc(f.label)}</span><b>${esc(factLabel(f.key, p.facts?.[f.key]))}</b></div>`).join('')
    return `
      <section class="page-head"><div><h1>我的档案</h1><p>档案决定匹配结果。只填你确认过的信息；不确定就留“不清楚”，匹配会标待确认，不会替你猜。</p></div><div class="spacer"></div>
        <button class="btn primary" data-action="new-profile" aria-label="新建档案：建立我的患者档案">＋ 新建我的档案</button><button class="btn" data-action="edit-profile">修改当前档案</button>
      </section>
      ${completeness}
      ${p.isDemo ? '<div class="notice"><b>当前是合成演示档案：</b>用于展示“刚确诊/长期随访”两种状态。新建自己的档案后会单独保存，演示档案不会被覆盖。</div>' : '<div class="notice action"><b>这是你自己的档案：</b>记录写入本机数据库；导出与 AI 上下文默认排除私密项。</div>'}
      <div class="grid-2" style="margin-top:14px">
        <div class="card"><div class="section-title" style="margin-top:0"><h2>基本信息</h2><span>${p.isDemo ? '合成示例' : '我自己的'}</span></div>${facts}<div class="card-foot"><span class="muted">${esc(p.meta || '')}</span></div></div>
        <div class="card"><div class="section-title" style="margin-top:0"><h2>我的记录（8 类）</h2><span>共 ${entries.length} 条 · 私密 ${entries.filter((e) => e.private).length} 条</span></div>
          <div class="filters"><button class="btn small primary" data-action="add-entry">＋ 新增记录</button><button class="btn small" data-action="export">导出（排除私密）</button></div>
          ${entries.length ? `<div class="timeline">${entries.slice(0, 8).map((e) => `<div class="tl-item"><div class="tl-date">${esc(e.date || '—')}</div><div class="tl-main"><b>${esc(e.title)} ${e.private ? '<span class="pill soft">私密</span>' : ''}</b><span>${esc(e.text || '')}</span><span class="muted">${esc((ENTRY_KINDS.find((k) => k.key === e.kind) || {}).label || e.kind)} · ${esc(e.source || '本人记录')}</span></div><div class="tl-actions"><button class="btn small ghost" data-toggle-privacy="${esc(e.id)}">${e.private ? '取消私密' : '设为私密'}</button></div></div>`).join('')}</div>` : '<div class="empty"><h3>还没有记录</h3><p>空档案也能用：先记一条“要问的问题”或“材料清单”。</p><button class="btn primary" data-action="add-entry">新增第一条</button></div>'}
        </div>
      </div>
      <div class="section-title"><h2>切换档案</h2><span>演示与自建同列表；演示档案不可删</span></div>
      <div class="grid">${profileList().map((x) => `<button class="card" data-switch-profile="${esc(x.key)}" style="text-align:left;${x.key === p.key ? 'border-color:var(--brand)' : ''}">
        <div class="card-top"><span class="pill ${x.isDemo ? 'soft' : 'ok'}">${x.isDemo ? '演示' : '自建'}</span>${x.key === p.key ? '<span class="pill action">当前</span>' : ''}</div>
        <h3>${esc(x.name)}</h3><p>${esc(x.tag || '')}</p><p class="muted">${esc(x.facts?.cancerType || '癌种未填')} · ${esc(x.facts?.region || '参保地未填')} · ${esc(x.facts?.insurance || '参保类型未填')}</p>
      </button>`).join('')}</div>
      <div class="section-title"><h2>隐私与导出</h2><span>三个出口共用同一过滤</span></div>
      <div class="card"><p>导出清单、AI 上下文、摘要预览都会排除标为“私密”的记录。已私密的记录不会出现在首页提醒里。导出文件在本机生成，不上传。</p><div class="card-foot"><button class="btn" data-action="export">导出我的清单（JSON）</button><button class="btn ghost" data-action="about">看口径说明</button></div></div>
    `
  }

  /* ---------------- 设置 ---------------- */

  function renderSettings() {
    const sources = unique((S.data.policies || []).map((p) => p.source?.title).filter(Boolean)).slice(0, 12)
    const tab = S.settingsTab || 'workspace'
    const tabs = [['workspace', '工作区'], ['mineru', '文档解析（MinerU）'], ['newdrugs', '新特药/赠药库']]
    const tabBar = `<div class="seg" role="tablist" aria-label="设置分类">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" data-settings-tab="${k}">${l}</button>`).join('')}</div>`
    let body = ''
    if (tab === 'mineru') {
      body = `<div class="card" style="margin-top:14px">
        <div class="section-title" style="margin-top:0"><h2>本台未接入 MinerU 文档解析</h2><span>如实标注，不联网</span></div>
        <p>政策工作台不解析病历/报告原件，因此没有 Token、没有上传、没有云调用。下面的勾选只表示你已阅读说明，保存不联网、不发送任何内容。</p>
        <label class="check-item"><input type="checkbox" data-mineru-ack><span><b>我已知悉：本台未接入文档解析</b><small>勾选与保存都不联网；不会上传任何文件。</small></span></label>
        <div class="card-foot"><button class="btn" disabled>保存 Token（未接入，禁用）</button><span class="muted">如需解析纸质报告，请使用家族内已接入 MinerU 的病种工作台。</span></div>
      </div>`
    } else if (tab === 'newdrugs') {
      const drugs = newDrugList()
      const pap = papProgramList()
      body = `<div class="card" style="margin-top:14px">
        <div class="section-title" style="margin-top:0"><h2>新特药/赠药库</h2><span>目录与项目入口，不是资格判定</span></div>
        <p>已整理 ${drugs.length} 个国谈/新特药示例、${pap.length} 个赠药/援助项目。数据来自国家医保目录与基金会官网，核对日 2026-11-19。</p>
        <ul>${drugs.slice(0, 6).map((d) => `<li>${esc(d.generic)} · ${esc(d.catalog)}${d.pap ? ' · 有赠药项目' : ''}</li>`).join('')}</ul>
        <p class="muted">赠药项目可能暂停/调整；医保与赠药通常不能对同一批药重复享受。申请前看基金会官网当前公告。</p>
        <div class="card-foot"><button class="btn primary" data-view="newdrugs">打开新特药/赠药</button></div>
      </div>`
    } else {
      body = `<div class="settings-row" style="margin-top:14px"><div class="copy"><b>当前资料目录</b><span>${S.dir ? esc(S.dir) : '未设置（使用默认数据根）'}</span><span>${esc(S.dirNote || '选完会写入本机设置，重开仍在；旧目录数据不会自动搬迁。')}</span></div><button class="btn primary" data-action="pick-dir">配置目录</button></div>
      <div class="settings-row"><div class="copy"><b>大字模式</b><span>只放大字号，不改布局</span></div><button class="btn" data-action="font" aria-pressed="${S.large}">${S.large ? '标准字' : '大字 Aa'}</button></div>
      <div class="section-title"><h2>政策来源与口径</h2><span>每条详情页都带来源与核对日期</span></div>
      <div class="card"><ul>${sources.map((s) => `<li>${esc(s)}</li>`).join('')}</ul><p class="muted">本台只做公开信息整理，不代替官方答复；金额、比例、时限以参保地/经办机构最新文件为准。“仅回顾不解读”“不同方法/机构不合并”“解读归医生”。</p></div>
      <div class="section-title"><h2>版本与构建</h2><span>版本走 VERSION 唯一源</span></div>
      <div class="card"><dl class="kv"><dt>版本</dt><dd>v${esc(S.data.meta.version)}</dd><dt>构建日期</dt><dd>${esc(S.data.meta.generatedAt || '未标注')}</dd><dt>数据形态</dt><dd>${IS_HOSTED ? '开发版（服务端 sqlite）' : '原型（file:// / 内存演示）'}</dd><dt>口径</dt><dd>${esc(S.data.meta.disclaimer)}</dd></dl><div class="card-foot"><button class="btn" data-action="about">关于与免责声明</button><button class="btn ghost" data-action="export">导出</button></div></div>`
    }
    return `
      <section class="page-head"><div><h1>设置与口径</h1><p>三块：工作区（资料目录/字号/来源）、文档解析（本台未接入，如实标注）、新特药/赠药库（药品与项目入口）。政策条款本身以经办机构答复为准。</p></div></section>
      ${tabBar}
      ${body}
    `
  }

  /* ---------------- 详情页（整页视图，32 号） ---------------- */

  function ensurePageRoot() {
    let root = $('#page-view-root')
    if (!root) {
      root = document.createElement('div')
      root.id = 'page-view-root'
      document.body.appendChild(root)
    }
    return root
  }

  function pageShell(title, crumb, bodyHtml) {
    return `<div class="pv-overlay" id="page-view">
      <div class="pv-panel" role="dialog" aria-modal="true" aria-labelledby="pv-title" tabindex="-1">
        <div class="pv-head">
          <button class="pv-btn" data-page-back aria-label="返回上一页">← 返回</button>
          <div style="flex:1;min-width:0"><div class="pv-crumb">${esc(crumb || '小保宝')}</div><h2 class="pv-title" id="pv-title">${esc(title)}</h2></div>
          <button class="pv-btn" data-page-close aria-label="关闭详情">✕ 关闭</button>
        </div>
        <div class="pv-body" tabindex="0"><div class="pv-inner">${bodyHtml}</div></div>
      </div>
    </div>`
  }

  function openPage(key, title, crumb, bodyHtml) {
    if (!S.page) {
      S.savedScrollY = window.scrollY || document.documentElement.scrollTop || 0
      S.pageTrigger = document.activeElement
    }
    S.page = { key, title }
    document.documentElement.classList.add('pv-lock')
    ensurePageRoot().innerHTML = pageShell(title, crumb, bodyHtml)
    try { history.pushState({ pv: key }, '', '#page=' + encodeURIComponent(key)) } catch (_) { /* file:// */ }
    const panel = $('#page-view .pv-panel')
    if (panel) panel.focus()
  }

  function closePage(fromHistory) {
    if (!S.page) return
    S.page = null
    const root = ensurePageRoot()
    root.innerHTML = ''
    document.documentElement.classList.remove('pv-lock')
    const trigger = S.pageTrigger
    if (trigger && document.contains(trigger)) {
      setTimeout(() => { try { trigger.focus({ preventScroll: true }) } catch (_) { try { trigger.focus() } catch (__) {} } }, 30)
    }
    if (S.savedScrollY) { try { window.scrollTo(0, S.savedScrollY) } catch (_) { /* ignore */ } }
    S.pageTrigger = null
    if (!fromHistory) {
      try { history.replaceState(null, '', '#view=' + S.view) } catch (_) { /* ignore */ }
    }
  }

  function closePageViaHistory() {
    if (!S.page) return
    if (history.state && history.state.pv) { history.back(); setTimeout(() => { if (S.page) closePage(true) }, 240) }
    else closePage()
  }

  function renderPolicyDetail(key) {
    const t = findTarget(key)
    if (!t) return '<div class="empty"><h3>没有找到这条政策</h3></div>'
    const m = matchTarget(t, currentProfile())
    const saved = (currentProfile()?.savedPolicies || []).includes(t.key)
    const materials = (t.materials || []).map((x, i) => `<label class="check-item"><input type="checkbox" data-material="${esc(t.key)}:${i}"><span><b>${esc(x.name)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ''}${x.required === false ? '<small>选填</small>' : ''}</span></label>`).join('')
    const steps = (t.steps || []).map((s, i) => `<div class="step"><b>${i + 1} ${esc(s.title)}</b><span>${esc(s.detail)}</span></div>`).join('')
    const evidence = m.criteria.map((e) => {
      const mark = e.state === 'met' ? '✓' : e.state === 'miss' ? '✕' : '?'
      const cls = e.state === 'met' ? 'met' : e.state === 'miss' ? 'miss' : 'unknown'
      return `<div class="ev ${cls}"><span class="mark">${mark}</span><span class="detail"><b>${esc(e.label)}</b>：记录里是「${esc(isUnknown(e.actual) ? '未填写/待确认' : factLabel(e.fact, e.actual))}」${e.hard ? ' · 硬性条件' : ''}</span></div>`
    }).join('')
    return `
      <div class="detail-hero">
        <div class="meta"><span class="pill ${(S.data.categories.find((c) => c.key === t.category) || {}).tone || 'soft'}">${esc((S.data.categories.find((c) => c.key === t.category) || {}).label || '政策')}</span><span class="pill soft">${esc(t.level || '')}</span>${t.targetType === 'aid' ? '<span class="pill ok">基金会通道</span>' : ''}</div>
        <h1>${esc(t.title)}</h1>
        <p>${esc(t.summary)}</p>
        <div class="card-foot"><button class="btn primary" data-add-application="${esc(t.key)}">加入申请台账</button><button class="btn" data-save-policy="${esc(t.key)}">${saved ? '已收藏' : '收藏'}</button><button class="btn ghost" data-ai-draft="${esc(t.key)}">和 AI 讨论</button><button class="btn ghost" data-action="print">打印材料清单</button></div>
      </div>
      <div class="notice" style="margin-top:14px"><b>这是条件对照，不是资格认定。</b>${esc(m.pct === null ? '可对照项不足 2 项，本次不给百分数。' : `${m.met} / ${m.compared} 项对得上，${m.unknown} 项待确认；待确认按 0 计。`)} 最终以经办机构/基金会审核为准。</div>
      <div class="detail-section"><h2>为什么值得先看</h2><p>${esc(t.why || '')}</p></div>
      ${handlingDetail(t)}
      <div class="detail-section"><h2>逐条对照你的档案</h2><div class="evidence">${evidence}</div></div>
      <div class="grid-2" style="margin-top:16px">
        <div class="card"><div class="section-title" style="margin-top:0"><h2>材料清单</h2><span>勾选只在本页，不写库</span></div><div class="checklist">${materials || '<p class="muted">本条目未列材料，按经办机构要求准备。</p>'}</div></div>
        <div class="card"><div class="section-title" style="margin-top:0"><h2>办理步骤</h2><span>以官方最新流程为准</span></div><div class="steps">${steps || '<p class="muted">本条目未列步骤。</p>'}</div></div>
      </div>
      <div class="grid-2" style="margin-top:14px">
        <div class="card"><h3>能报/能领多少</h3><p>${esc(t.amount || '以当地政策为准')}</p><h3 style="margin-top:12px">时限</h3><p>${esc(t.deadline || '以经办机构为准')}</p></div>
        <div class="card"><h3>官方来源</h3>${sourceLine(t.source)}<p class="muted" style="margin-top:8px">政策会调整；打开来源前先确认页面日期与适用范围。</p></div>
      </div>
    `
  }

  function openPolicy(key) {
    const t = findTarget(key)
    if (!t) return
    openPage(`policy:${key}`, t.title, `政策详情 › ${(S.data.categories.find((c) => c.key === t.category) || {}).label || ''}`, renderPolicyDetail(key))
  }

  function renderDrugDetail(key) {
    const d = (S.data.drugs || []).find((x) => x.key === key)
    if (!d) return '<div class="empty"><h3>没有找到这个药</h3></div>'
    return `<div class="detail-hero"><div class="meta"><span class="pill action">${esc(d.catalog)}</span></div><h1>${esc(d.generic)}</h1><p>${esc(d.brand)} · ${esc((d.cancerScope || []).join(' / '))}</p><p>${esc(d.indication)}</p></div>
      <div class="detail-section"><h2>支付提示</h2><p>${esc(d.note)}</p></div>
      <div class="notice"><b>查目录与配备是两件事：</b>目录查“能不能报”，配备查“哪里有药”。国谈药可走双通道，凭外配处方在定点药店购药享受同等报销。</div>
      ${sourceLine({ title: '国家医保局', url: d.source, kind: 'hub', verified: '2026-11-19', note: '目录按年度调整，以国家医保服务平台为准。' })}`
  }

  /* ---------------- 弹窗 ---------------- */

  function openModal(title, bodyHtml, footHtml) {
    const root = $('#modal-root')
    if (!root) return
    root.innerHTML = `<div class="modal-scrim" data-modal-scrim><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button class="btn small ghost" data-close-modal aria-label="关闭">✕</button></div>
      <div class="modal-body">${bodyHtml}</div>
      <div class="modal-foot">${footHtml || '<button class="btn" data-close-modal>关闭</button>'}</div>
    </div></div>`
    const first = $('#modal-root input, #modal-root select, #modal-root textarea')
    if (first) setTimeout(() => first.focus(), 30)
  }

  function closeModal() {
    const root = $('#modal-root')
    if (root) root.innerHTML = ''
  }

  function closeAllOverlays() {
    closeModal()
    if (S.page) closePage()
  }

  function openProfileForm(profile) {
    const p = profile || {}
    const facts = p.facts || {}
    const defs = S.data.factDefs || []
    const fields = defs.map((f) => {
      if (f.type === 'select') {
        return `<div class="field"><label for="f-${f.key}">${esc(f.label)}${REQUIRED_FACTS.includes(f.key) ? ' · 必填' : ''}</label><select id="f-${f.key}" data-fact="${f.key}">${['', ...f.options].map((o) => `<option value="${esc(o)}" ${String(facts[f.key] ?? '') === o ? 'selected' : ''}>${esc(o || '请选择')}</option>`).join('')}</select></div>`
      }
      return `<div class="field"><label for="f-${f.key}">${esc(f.label)}${REQUIRED_FACTS.includes(f.key) ? ' · 必填' : ''}</label><input id="f-${f.key}" data-fact="${f.key}" type="${f.type === 'number' ? 'number' : 'text'}" value="${esc(facts[f.key] ?? '')}" ${f.key === 'age' ? 'min="0" max="120" inputmode="numeric"' : ''}></div>`
    }).join('')
    const isNew = !profile
    openModal(isNew ? '新建我的档案' : '修改档案', `
      <p class="muted" style="margin-top:0">带“· 必填”的 7 项补齐后才会开放匹配；不确定就留空或选“不清楚”，匹配会保持锁定，不会替你猜。</p>
      ${isNew ? '<div class="field full" style="margin-bottom:12px"><label for="f-name">档案名称</label><input id="f-name" data-fact="name" type="text" placeholder="例如：我的资料 / 妈妈的资料" maxlength="40"></div>' : ''}
      <div class="form-grid">${fields}</div>
      <p class="form-error" id="profile-error" hidden></p>
      <p class="muted" style="margin-bottom:0">${isNew ? (IS_HOSTED ? '保存后写入本机 sqlite（is_demo=0），并自动切换过去。' : '演示态：只在本页内存创建，刷新重置；开发版会写入 sqlite。') : '修改后会重新计算匹配。'}</p>
    `, `<button class="btn" data-close-modal>取消</button><button class="btn primary" data-submit-profile="${isNew ? 'new' : 'edit'}">${isNew ? '创建并切换' : '保存'}</button>`)
  }

  function readProfileForm() {
    const out = {}
    $$('#modal-root [data-fact]').forEach((el) => {
      const key = el.getAttribute('data-fact')
      let v = el.value.trim()
      if (key === 'age') v = v === '' ? '' : Number(v)
      out[key] = v
    })
    return out
  }

  async function submitProfile(mode) {
    const values = readProfileForm()
    const name = (values.name || '').trim()
    delete values.name
    const errorEl = $('#profile-error')
    const fail = (msg) => { if (errorEl) { errorEl.hidden = false; errorEl.textContent = msg } }
    if (mode === 'new' && !name) return fail('请先填一个档案名称')
    if (mode === 'new' && (values.cancerType === '' || values.insurance === '')) return fail('至少选一个癌种和参保类型；不确定可以选“其他/不清楚”')
    try {
      if (IS_HOSTED) {
        if (mode === 'new') {
          const res = await api('/subjects', { name, facts: values })
          await refreshBootstrap()
          S.profileKey = res.profileKey
          try { localStorage.setItem('cancer-policy.profile', S.profileKey) } catch { /* 隐私模式 */ }
          toast('已写入本机数据库，并切换到新档案')
        } else {
          await api(`/subjects/${encodeURIComponent(S.profileKey)}/facts`, { facts: values })
          await refreshBootstrap()
          toast('档案已更新，匹配已重算')
        }
      } else {
        if (mode === 'new') {
          const key = 'local-' + Date.now().toString(36)
          S.data.profiles[key] = {
            key, isDemo: false, name, tag: '我自己的档案', headline: '', meta: '演示态创建：刷新重置。',
            facts: values, actionPlan: '', applications: [], entries: [], savedPolicies: [],
          }
          S.data.order = [...(S.data.order || []), key]
          S.profileKey = key
          try { localStorage.setItem('cancer-policy.profile', key) } catch { /* 隐私模式 */ }
          toast('演示态：档案只在本页内存，刷新会重置', 'warn')
        } else {
          currentProfile().facts = { ...currentProfile().facts, ...values }
          toast('演示态：修改只在本页内存，刷新会重置', 'warn')
        }
      }
      closeModal()
      S.view = 'home'
      location.hash = '#view=home'
      render()
    } catch (error) {
      fail(error.message)
    }
  }

  function toggleExpenseFields(kind) {
    const box = $('#expense-fields')
    if (box) box.hidden = kind !== 'expense'
    updateSelfPayPreview()
  }

  function readExpenseForm() {
    const num = (sel) => { const el = $(sel); const v = el ? Number(el.value) : 0; return Number.isFinite(v) ? v : 0 }
    return {
      total: num('#x-total'),
      insurancePay: num('#x-insurance'),
      commercialPay: num('#x-commercial'),
      fundPay: num('#x-fund'),
      hospital: ($('#x-hospital')?.value || '').trim(),
      year: Number($('#x-year')?.value) || Number((todayISO()).slice(0, 4)),
    }
  }

  function updateSelfPayPreview() {
    const out = $('#x-selfpay')
    if (!out || $('#expense-fields')?.hidden) return
    const d = readExpenseForm()
    const self = Math.max(0, d.total - d.insurancePay - d.commercialPay - d.fundPay)
    out.textContent = `${self} 元（${wan(self)}）`
  }

  function openEntryForm(presetKind) {
    const kind = presetKind || 'question'
    const kinds = ENTRY_KINDS.map((k) => `<option value="${k.key}" ${k.key === kind ? 'selected' : ''}>${k.label}</option>`).join('')
    const year = String(new Date().getFullYear())
    openModal('新增记录', `
      <div class="form-grid">
        <div class="field"><label for="e-kind">类型</label><select id="e-kind" data-entry="kind">${kinds}</select></div>
        <div class="field"><label for="e-date">日期</label><input id="e-date" data-entry="date" type="date" value="${todayISO()}"></div>
        <div class="field full"><label for="e-title">标题</label><input id="e-title" data-entry="title" type="text" placeholder="例如：病理报告待复印 / 要问医保办的三件事" maxlength="80"></div>
        <div class="field full"><label for="e-text">内容</label><textarea id="e-text" data-entry="text" placeholder="写你确认过的事实；不确定的写“待确认”。"></textarea></div>
        <div id="expense-fields" class="form-grid" style="grid-column:1/-1" hidden>
          <div class="field"><label for="x-total">费用总额（元）</label><input id="x-total" data-expense="total" type="number" min="0" inputmode="numeric" placeholder="如 68000"></div>
          <div class="field"><label for="x-insurance">医保支付（元）</label><input id="x-insurance" data-expense="insurancePay" type="number" min="0" inputmode="numeric" placeholder="如 49000"></div>
          <div class="field"><label for="x-commercial">商保/惠民保（元）</label><input id="x-commercial" data-expense="commercialPay" type="number" min="0" inputmode="numeric" placeholder="如 800"></div>
          <div class="field"><label for="x-fund">慈善/赠药（元）</label><input id="x-fund" data-expense="fundPay" type="number" min="0" inputmode="numeric" placeholder="如 0"></div>
          <div class="field"><label for="x-selfpay">自付（自动计算）</label><input id="x-selfpay" type="text" readonly value="0 元"></div>
          <div class="field"><label for="x-hospital">就诊医院</label><input id="x-hospital" data-expense="hospital" type="text" placeholder="如 上海某三甲医院"></div>
          <div class="field"><label for="x-year">费用年度</label><input id="x-year" data-expense="year" type="number" min="2000" max="2100" value="${year}"></div>
          <div class="field"><label>票据</label><span class="hint">原件自存；本台只记金额与来源，不上传票据。</span></div>
        </div>
        <div class="field full"><label><input type="checkbox" data-entry="private"> 设为私密（不进导出/AI 上下文）</label></div>
      </div>
      <p class="form-error" id="entry-error" hidden></p>
      <p class="muted" style="margin-bottom:0">${IS_HOSTED ? '保存后写入本机 sqlite，刷新仍在。' : '演示态：只在本页内存，刷新重置。'}费用类记录请填金额，便于年度汇总与政策联动。</p>
    `, `<button class="btn" data-close-modal>取消</button><button class="btn primary" data-submit-entry>保存记录</button>`)
    toggleExpenseFields(kind)
  }

  async function submitEntry() {
    const values = {}
    $$('#modal-root [data-entry]').forEach((el) => {
      values[el.getAttribute('data-entry')] = el.type === 'checkbox' ? el.checked : el.value.trim()
    })
    const errorEl = $('#entry-error')
    if (!values.title) { if (errorEl) { errorEl.hidden = false; errorEl.textContent = '请填标题' } return }
    let data = null
    if (values.kind === 'expense') {
      const d = readExpenseForm()
      if (!d.total) { if (errorEl) { errorEl.hidden = false; errorEl.textContent = '费用类记录请填写费用总额' } return }
      data = { ...d, selfPay: Math.max(0, d.total - d.insurancePay - d.commercialPay - d.fundPay) }
    }
    try {
      if (IS_HOSTED) {
        await api(`/subjects/${encodeURIComponent(S.profileKey)}/entries`, {
          kind: values.kind, date: values.date, title: values.title, text: values.text, private: !!values.private, data,
        })
        await refreshBootstrap()
        toast('已保存到本机数据库')
      } else {
        const p = currentProfile()
        p.entries = p.entries || []
        p.entries.push({ id: 'local-e-' + Date.now().toString(36), kind: values.kind, date: values.date, title: values.title, text: values.text, private: !!values.private, source: '本人记录', data })
        toast('演示态：记录只在本页内存，刷新会重置', 'warn')
      }
      closeModal()
      render()
    } catch (error) {
      if (errorEl) { errorEl.hidden = false; errorEl.textContent = error.message }
    }
  }

  function openApplicationForm(targetKey, existing) {
    const a = existing || {}
    const targets = policyPools().map((t) => `<option value="${esc(t.key)}" ${a.targetKey === t.key || targetKey === t.key ? 'selected' : ''}>${esc(t.title)}</option>`).join('')
    openModal(existing ? '更新申请' : '新增申请', `
      <div class="form-grid">
        <div class="field full"><label for="a-target">申请对象</label><select id="a-target" data-app="targetKey" ${existing ? 'disabled' : ''}>${targets}</select></div>
        <div class="field"><label for="a-status">状态</label><select id="a-status" data-app="status">${APP_STATUSES.map((s) => `<option ${a.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div class="field"><label for="a-due">截止/计划日</label><input id="a-due" data-app="dueOn" type="date" value="${esc(a.dueOn || '')}"></div>
        <div class="field"><label for="a-start">开始日期</label><input id="a-start" data-app="startedOn" type="date" value="${esc(a.startedOn || todayISO())}"></div>
        <div class="field"><label><input type="checkbox" data-app="private" ${a.private ? 'checked' : ''}> 设为私密</label></div>
        <div class="field full"><label for="a-note">备注</label><textarea id="a-note" data-app="note" placeholder="缺什么材料、谁受理、下一步做什么">${esc(a.note || '')}</textarea></div>
      </div>
      <p class="form-error" id="app-error" hidden></p>
      <p class="muted" style="margin-bottom:0">${IS_HOSTED ? '保存后写入本机 sqlite。' : '演示态：只在本页内存，刷新重置。'}</p>
    `, `<button class="btn" data-close-modal>取消</button><button class="btn primary" data-submit-application="${existing ? esc(existing.id) : 'new'}">保存</button>`)
  }

  async function submitApplication(existingId) {
    const values = {}
    $$('#modal-root [data-app]').forEach((el) => {
      values[el.getAttribute('data-app')] = el.type === 'checkbox' ? el.checked : el.value.trim()
    })
    const errorEl = $('#app-error')
    const target = findTarget(values.targetKey)
    try {
      if (IS_HOSTED) {
        if (existingId === 'new') {
          await api(`/subjects/${encodeURIComponent(S.profileKey)}/applications`, {
            targetKey: values.targetKey, targetType: target?.targetType || 'policy', title: target?.title || values.targetKey,
            status: values.status, startedOn: values.startedOn, dueOn: values.dueOn, note: values.note, private: !!values.private,
          })
        } else {
          await api(`/applications/${encodeURIComponent(existingId)}`, {
            status: values.status, dueOn: values.dueOn, note: values.note, private: !!values.private,
          })
        }
        await refreshBootstrap()
        toast('已保存到本机数据库')
      } else {
        const p = currentProfile()
        p.applications = p.applications || []
        if (existingId === 'new') {
          p.applications.push({
            id: 'local-a-' + Date.now().toString(36), targetKey: values.targetKey, targetType: target?.targetType || 'policy',
            title: target?.title || values.targetKey, status: values.status, startedOn: values.startedOn, dueOn: values.dueOn,
            note: values.note, private: !!values.private,
          })
        } else {
          const row = p.applications.find((x) => x.id === existingId)
          if (row) Object.assign(row, { status: values.status, dueOn: values.dueOn, note: values.note, private: !!values.private })
        }
        toast('演示态：申请只在本页内存，刷新会重置', 'warn')
      }
      closeModal()
      render()
    } catch (error) {
      if (errorEl) { errorEl.hidden = false; errorEl.textContent = error.message }
    }
  }

  function openProfileSwitcher() {
    openModal('档案管理', `
      <div class="grid" style="grid-template-columns:1fr">${profileList().map((x) => `<button class="card" data-switch-profile="${esc(x.key)}" style="text-align:left;${x.key === S.profileKey ? 'border-color:var(--brand)' : ''}">
        <div class="card-top"><span class="pill ${x.isDemo ? 'soft' : 'ok'}">${x.isDemo ? '演示' : '自建'}</span>${x.key === S.profileKey ? '<span class="pill action">当前</span>' : ''}</div>
        <h3>${esc(x.name)}</h3><p>${esc(x.tag || '')}</p>
        <p class="muted">${esc(x.facts?.cancerType || '癌种未填')} · ${esc(x.facts?.region || '参保地未填')} · ${esc(x.facts?.insurance || '参保类型未填')}</p>
      </button>`).join('')}</div>
    `, `<button class="btn" data-close-modal>关闭</button><button class="btn primary" data-action="new-profile" aria-label="新建档案：建立我的患者档案">＋ 新建我的档案</button>`)
  }

  /* ---------------- 导出 / 隐私 ---------------- */

  function exportProfile() {
    const p = currentProfile()
    if (!p) return
    const entries = (p.entries || []).filter((e) => !e.private)
    const apps = (p.applications || []).filter((a) => !a.private)
    const payload = {
      exportedAt: new Date().toISOString(),
      source: IS_HOSTED ? '本机数据库' : '演示态（内存）',
      privacy: '已排除私密记录；导出文件只在本机生成。',
      profile: {
        name: p.name, isDemo: !!p.isDemo, facts: p.facts, meta: p.meta, headline: p.headline,
        applications: apps, entries,
        savedPolicies: (p.savedPolicies || []).map((k) => findTarget(k)?.title || k),
      },
      disclaimer: S.data.meta.disclaimer,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `小保宝-${p.name.replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}-${todayISO()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    toast('已生成导出文件（已排除私密项）')
  }

  async function togglePrivacy(entryId) {
    const p = currentProfile()
    const entry = (p.entries || []).find((e) => e.id === entryId)
    if (!entry) return
    const next = !entry.private
    entry.private = next
    render()
    if (IS_HOSTED) {
      try {
        await api('/privacy', { profileKey: S.profileKey, kind: 'entry', id: entryId, private: next })
        toast(next ? '已设为私密' : '已取消私密')
      } catch (error) {
        entry.private = !next
        render()
        toast('私密设置保存失败：' + error.message, 'danger')
      }
    } else {
      toast(next ? '演示态：已设为私密（刷新重置）' : '演示态：已取消私密', 'warn')
    }
  }

  async function toggleAppPrivate(id) {
    const p = currentProfile()
    const app = (p.applications || []).find((a) => a.id === id)
    if (!app) return
    const next = !app.private
    app.private = next
    render()
    if (IS_HOSTED) {
      try { await api('/privacy', { profileKey: S.profileKey, kind: 'application', id, private: next }); toast('已保存') }
      catch (error) { app.private = !next; render(); toast('保存失败：' + error.message, 'danger') }
    } else toast('演示态：刷新重置', 'warn')
  }

  async function toggleSave(_kind, key) {
    const p = currentProfile()
    const list = p.savedPolicies || []
    const has = list.includes(key)
    p.savedPolicies = has ? list.filter((x) => x !== key) : [...list, key]
    render()
    if (IS_HOSTED) {
      try { await api('/saved', { profileKey: S.profileKey, kind: 'policy', key, saved: !has }); toast(has ? '已取消收藏' : '已收藏') }
      catch (error) { p.savedPolicies = list; render(); toast('收藏失败：' + error.message, 'danger') }
    } else toast(has ? '演示态：已取消收藏' : '演示态：已收藏（刷新重置）', 'warn')
  }

  /* ---------------- 资料目录（真选择器） ---------------- */

  function isForbiddenDir(dir) {
    if (!dir || typeof dir !== 'string') return true
    const p = dir.replace(/\\/g, '/').replace(/\/+$/, '')
    if (!p) return true
    if (/^\/(Users|home)\/[^/]+$/.test(p)) return true
    if (/^[A-Za-z]:\/Users\/[^/]+$/i.test(p)) return true
    if (/\/(Desktop|Downloads|桌面|下载)$/i.test(p)) return true
    if (/^\/(tmp|private\/tmp|var\/tmp)$/.test(p)) return true
    if (/^[A-Za-z]:\/(Windows|Temp)$/i.test(p)) return true
    return false
  }

  async function pickDirectory() {
    /* 嵌入宿主时交给外壳：业务页拿不到系统选择器的绝对路径。 */
    if (EMBEDDED) {
      window.parent.postMessage({ type: `${PKG}:pick-dir` }, window.location.origin)
      toast('已请求宿主打开目录选择器；选完会回显在这里')
      return
    }
    let dir = ''
    if (typeof window.showDirectoryPicker === 'function') {
      try {
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' })
        dir = handle?.name || ''
        if (dir) {
          /* File System Access API 只给句柄名，不给绝对路径；这里明确要求用下方输入框补全 */
          toast('已选择文件夹「' + dir + '」；浏览器不返回绝对路径，请在弹窗里确认完整路径')
        }
      } catch (error) {
        if (error && error.name === 'AbortError') { toast('已取消选择目录'); return }
        toast('没能打开目录选择器：' + (error.message || error), 'danger')
      }
    }
    openModal('配置资料目录', `
      <p class="muted" style="margin-top:0">资料目录用于存放本机 sqlite 与导出文件。主目录本身、桌面、下载根目录、tmp 不能作为资料目录；请选一个专用文件夹（例如 <span class="code">~/Documents/小保宝资料</span>）。</p>
      <div class="field"><label for="dir-path">资料目录绝对路径</label><input id="dir-path" type="text" value="${esc(dir || S.dir || '')}" placeholder="/Users/你的用户名/Documents/小保宝资料"></div>
      <p class="form-error" id="dir-error" hidden></p>
      <p class="muted" style="margin-bottom:0">${IS_HOSTED ? '保存后服务端会二次校验并切换数据根；旧目录数据不会自动搬迁。' : '原型态：只在本页演示，不会真的写盘；开发版由宿主选择器 + 服务端二次校验。'}</p>
    `, `<button class="btn" data-close-modal>取消</button><button class="btn primary" data-submit-dir>保存目录</button>`)
  }

  async function submitDir() {
    const input = $('#dir-path')
    const dir = (input?.value || '').trim()
    const errorEl = $('#dir-error')
    const fail = (msg) => { if (errorEl) { errorEl.hidden = false; errorEl.textContent = msg } }
    if (!dir) return fail('请填写目录绝对路径')
    if (isForbiddenDir(dir)) return fail('这个位置不能当资料目录（主目录本身 / 桌面 / 下载根目录 / tmp）。请在里面新建一个专用文件夹再选。')
    try {
      if (IS_HOSTED) {
        const res = await api('/data-dir', { dir })
        S.dir = res.dir || dir
        S.dirNote = '已切换到：' + S.dir + '（旧目录数据不会自动搬迁）'
        toast('资料目录已切换')
        await refreshBootstrap()
      } else {
        S.dir = dir
        S.dirNote = '原型态：仅回显，未写盘；开发版会真实落盘。'
        toast('原型态：目录仅回显，未写盘', 'warn')
      }
      closeModal()
      renderSettings && render()
    } catch (error) {
      fail(error.message)
    }
  }

  /* ---------------- AI 草稿桥 ---------------- */

  function aiPromptFor(key) {
    const t = findTarget(key)
    const p = currentProfile()
    if (!t || !p) return ''
    const facts = p.facts || {}
    return [
      `我在看「${t.title}」这项政策/援助。`,
      `我的情况（只含已记录事实）：癌种=${facts.cancerType || '未填'}；参保地=${facts.region || '未填'}；参保类型=${facts.insurance || '未填'}；年龄=${facts.age || '未填'}；残疾等级=${facts.disability || '未填'}；家庭经济=${facts.income || '未填'}；当前治疗=${facts.treatment || '未填'}。`,
      '请帮我：1) 按上面事实列出还需要确认的条件；2) 把材料清单整理成可打印的待办；3) 指出哪些结论必须以经办机构/基金会答复为准。',
      '不要替我判断“能不能申请成功”，也不要给诊断或治疗建议。',
    ].join('\n')
  }

  function sendAgentDraft(key) {
    const prompt = aiPromptFor(key)
    if (!prompt) return
    if (EMBEDDED) {
      window.parent.postMessage({ type: `${PKG}:agent-draft`, prompt, send: false }, window.location.origin)
      toast('已把本页要点填入右侧会话草稿（不会自动发送）')
      return
    }
    openDemoAgent(prompt)
  }

  function openDemoAgent(prompt) {
    let dock = $('#agent-demo')
    if (!dock) {
      dock = document.createElement('aside')
      dock.id = 'agent-demo'
      dock.setAttribute('aria-label', 'AI 对话（演示面板）')
      dock.style.cssText = 'position:fixed;right:12px;top:64px;bottom:12px;width:min(420px,92vw);z-index:55;background:var(--surface);border:1px solid var(--line);border-radius:16px;box-shadow:var(--shadow);display:flex;flex-direction:column;overflow:hidden'
      document.body.appendChild(dock)
    }
    dock.innerHTML = `<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line)"><b>AI 对话</b><span class="pill warn">演示面板</span><span style="flex:1"></span><button class="btn small ghost" data-close-agent aria-label="关闭演示面板">✕</button></div>
      <div style="flex:1;overflow:auto;padding:12px;color:var(--ink-2);font-size:13px">
        <div class="notice">独立打开（file://）时没有接通宿主原生生会话。下面只是草稿预览，不会发送，也不会上传。</div>
        <textarea id="agent-demo-text" style="width:100%;min-height:220px;margin-top:10px;border:1px solid var(--line);border-radius:10px;padding:10px;font:inherit">${esc(prompt || '')}</textarea>
        <p class="muted">开发版/装机后，这里会换成 DSH 原生会话；草稿只填入、不自动发送。</p>
      </div>
      <div style="padding:10px 12px;border-top:1px solid var(--line);display:flex;gap:8px;justify-content:flex-end"><button class="btn" disabled>发送（未接通）</button></div>`
    toast('未接通宿主：已打开本地演示面板，草稿不会发送', 'warn')
  }

  /* ---------------- 外部链接 ---------------- */

  function openExternal(url) {
    if (!url) return
    let win = null
    try { win = window.open(url, '_blank', 'noopener,noreferrer') } catch (_) { win = null }
    if (!win && EMBEDDED) {
      window.parent.postMessage({ type: `${PKG}:open-external`, url }, window.location.origin)
      return
    }
    if (!win) toast('浏览器拦截了新窗口；请复制链接到浏览器打开', 'warn')
  }

  /* ---------------- 事件 ---------------- */

  function setView(view) {
    if (!VIEW_META[view]) view = 'home'
    S.view = view
    try { history.pushState({ view }, '', '#view=' + view) } catch (_) { location.hash = '#view=' + view }
    closeModal()
    render()
  }

  function onDocumentClick(e) {
    const t = e.target.closest('[data-action], [data-view], [data-open-policy], [data-open-drug], [data-save-policy], [data-ai-draft], [data-switch-profile], [data-match-filter], [data-match-group], [data-app-filter], [data-settings-tab], [data-newdrug-tab], [data-community-filter], [data-region], [data-set-region], [data-copy-text], [data-region-search], [data-add-application], [data-edit-application], [data-toggle-privacy], [data-toggle-app-private], [data-sync-selfpay], [data-external], [data-page-back], [data-page-close], [data-close-modal], [data-modal-scrim], [data-close-agent], [data-submit-profile], [data-submit-entry], [data-submit-application], [data-submit-dir]')
    if (!t) return

    if (t.hasAttribute('data-external')) { e.preventDefault(); openExternal(t.getAttribute('data-external')); return }
    if (t.hasAttribute('data-view')) { setView(t.getAttribute('data-view')); return }
    if (t.hasAttribute('data-open-policy')) { openPolicy(t.getAttribute('data-open-policy')); return }
    if (t.hasAttribute('data-open-drug')) {
      const key = t.getAttribute('data-open-drug')
      const d = (S.data.drugs || []).find((x) => x.key === key)
      openPage(`drug:${key}`, d?.generic || '药品详情', '药品详情', renderDrugDetail(key))
      return
    }
    if (t.hasAttribute('data-save-policy')) { toggleSave('policy', t.getAttribute('data-save-policy')); return }
    if (t.hasAttribute('data-ai-draft')) { sendAgentDraft(t.getAttribute('data-ai-draft')); return }
    if (t.hasAttribute('data-switch-profile')) { switchProfile(t.getAttribute('data-switch-profile')); return }
    if (t.hasAttribute('data-match-filter')) { S.matchFilter = t.getAttribute('data-match-filter'); render(); return }
    if (t.hasAttribute('data-match-group')) { S.matchGroup = t.getAttribute('data-match-group'); render(); return }
    if (t.hasAttribute('data-app-filter')) { S.appFilter = t.getAttribute('data-app-filter'); render(); return }
    if (t.hasAttribute('data-settings-tab')) { S.settingsTab = t.getAttribute('data-settings-tab'); render(); return }
    if (t.hasAttribute('data-newdrug-tab')) { S.newDrugTab = t.getAttribute('data-newdrug-tab'); render(); return }
    if (t.hasAttribute('data-community-filter')) { S.communityFilter = t.getAttribute('data-community-filter'); render(); return }
    if (t.hasAttribute('data-region')) { S.regionKey = t.getAttribute('data-region'); render(); return }
    if (t.hasAttribute('data-set-region')) { setRegionFromHub(t.getAttribute('data-set-region')); return }
    if (t.hasAttribute('data-copy-text')) { copyKeyword(t.getAttribute('data-copy-text')); return }
    if (t.hasAttribute('data-region-search')) { S.query.region = t.getAttribute('data-region-search'); setView('search'); return }
    if (t.hasAttribute('data-add-application')) { openApplicationForm(t.getAttribute('data-add-application')); return }
    if (t.hasAttribute('data-edit-application')) {
      const id = t.getAttribute('data-edit-application')
      const app = (currentProfile().applications || []).find((a) => a.id === id)
      if (app) openApplicationForm(app.targetKey, app)
      return
    }
    if (t.hasAttribute('data-toggle-privacy')) { togglePrivacy(t.getAttribute('data-toggle-privacy')); return }
    if (t.hasAttribute('data-toggle-app-private')) { toggleAppPrivate(t.getAttribute('data-toggle-app-private')); return }
    if (t.hasAttribute('data-sync-selfpay')) { syncAnnualSelfPay(t.getAttribute('data-sync-selfpay')); return }
    if (t.hasAttribute('data-page-back') || t.hasAttribute('data-page-close')) { e.preventDefault(); closePageViaHistory(); return }
    if (t.hasAttribute('data-close-modal') || t.hasAttribute('data-modal-scrim')) { if (t.hasAttribute('data-modal-scrim') && e.target !== t) return; closeModal(); return }
    if (t.hasAttribute('data-close-agent')) { const d = $('#agent-demo'); if (d) d.remove(); return }
    if (t.hasAttribute('data-submit-profile')) { submitProfile(t.getAttribute('data-submit-profile')); return }
    if (t.hasAttribute('data-submit-entry')) { submitEntry(); return }
    if (t.hasAttribute('data-submit-application')) { submitApplication(t.getAttribute('data-submit-application')); return }
    if (t.hasAttribute('data-submit-dir')) { submitDir(); return }

    const action = t.getAttribute('data-action')
    switch (action) {
      case 'profiles': openProfileSwitcher(); break
      case 'new-profile': closeModal(); openProfileForm(null); break
      case 'edit-profile': closeModal(); openProfileForm(currentProfile()); break
      case 'add-entry': openEntryForm(t.getAttribute('data-kind') || undefined); break
      case 'add-application': openApplicationForm(); break
      case 'export': exportProfile(); break
      case 'font': S.large = !S.large; document.body.classList.toggle('large', S.large); $('#font-toggle')?.setAttribute('aria-pressed', String(S.large)); render(); break
      case 'pick-dir': pickDirectory(); break
      case 'settings': setView('settings'); break
      case 'about': openAbout(); break
      case 'print': window.print(); break
      case 'clear-filters': S.query = { kw: '', category: '全部', region: '全部', cancer: '全部' }; render(); break
      case 'agent': {
        if (EMBEDDED) { window.parent.postMessage({ type: `${PKG}:agent-open` }, window.location.origin); toast('已请求宿主打开右侧 AI 对话'); }
        else openDemoAgent('')
        break
      }
      default: break
    }
  }

  function openAbout() {
    const meta = S.data.meta
    openModal('关于小保宝', `
      <dl class="kv">
        <dt>版本</dt><dd>v${esc(meta.version)}</dd>
        <dt>构建</dt><dd>${esc(meta.generatedAt || '未标注')}</dd>
        <dt>形态</dt><dd>${IS_HOSTED ? '开发版：本机 sqlite' : '原型：file:// / 内存演示'}</dd>
        <dt>数据</dt><dd>两套合成档案 + 公开政策整理；不冒充真实病历，不代表官方认定。</dd>
        <dt>隐私</dt><dd>本机数据不上传；导出、AI 上下文、摘要预览默认排除私密记录。</dd>
      </dl>
      <div class="notice" style="margin-top:12px">${esc(meta.disclaimer)}</div>
      <p class="muted" style="margin-bottom:0">来源：国家医保局、国务院、民政部、中国残联、国家税务总局、国家药监局、各基金会官网等公开页面；每条政策详情页带核对日期与官方入口。</p>
    `)
  }

  function onInput(e) {
    const target = e.target
    if (target && target.id === 'e-kind') { toggleExpenseFields(target.value); return }
    if (target && target.closest && target.closest('#expense-fields')) { updateSelfPayPreview(); return }
    const el = target.closest('[data-filter]')
    if (!el) return
    const key = el.getAttribute('data-filter')
    if (key === 'newDrugKw') S.newDrugKw = el.value
    else S.query[key] = el.value
    if (key === 'kw') {
      clearTimeout(onInput._t)
      onInput._t = setTimeout(() => render(), 180)
    } else render()
  }

  function onKeydown(e) {
    if (e.key !== 'Escape') return
    if ($('#agent-demo')) { $('#agent-demo').remove(); return }
    if ($('#modal-root')?.innerHTML.trim()) { closeModal(); return }
    if (S.page) { e.preventDefault(); closePageViaHistory() }
  }

  function onPopState() {
    if (S.page && !(history.state && history.state.pv)) { closePage(true); return }
    const m = location.hash.match(/^#view=([a-z]+)/)
    if (m && VIEW_META[m[1]]) { S.view = m[1]; render(); return }
    if (location.hash.startsWith('#page=')) {
      const key = decodeURIComponent(location.hash.slice(6))
      openPageByKey(key)
    }
  }

  function openPageByKey(key) {
    if (key.startsWith('policy:')) openPolicy(key.slice(7))
    else if (key.startsWith('drug:')) {
      const k = key.slice(5)
      const d = (S.data.drugs || []).find((x) => x.key === k)
      openPage(key, d?.generic || '药品详情', '药品详情', renderDrugDetail(k))
    }
  }

  /* ---------------- 启动 ---------------- */

  async function boot() {
    try {
      if (IS_HOSTED) {
        await refreshBootstrap()
        if (!S.profileKey) S.profileKey = S.data.order?.[0] || Object.keys(S.data.profiles)[0]
      } else {
        S.data = demoData()
        S.profileKey = S.data.order?.[0] || Object.keys(S.data.profiles)[0]
      }
      if (API_BASE !== null) {
        const bar = $('#proto-mode')
        if (bar) bar.textContent = '开发版 · 写入本机数据库 · 未接入真实宿主时仍为本地演示'
      }
      try {
        const savedProfile = localStorage.getItem('cancer-policy.profile')
        if (savedProfile && S.data.profiles[savedProfile]) S.profileKey = savedProfile
      } catch { /* 隐私模式 */ }
      document.body.classList.toggle('large', S.large)
      const m = location.hash.match(/^#view=([a-z]+)/)
      if (m && VIEW_META[m[1]]) S.view = m[1]
      render()
      if (location.hash.startsWith('#page=')) openPageByKey(decodeURIComponent(location.hash.slice(6)))
      document.addEventListener('click', onDocumentClick)
      document.addEventListener('input', onInput)
      document.addEventListener('change', onInput)
      document.addEventListener('keydown', onKeydown)
      window.addEventListener('popstate', onPopState)
      window.addEventListener('message', (e) => {
        if (e.origin !== window.location.origin) return
        const d = e.data
        if (!d || typeof d !== 'object') return
        if (d.type === `${PKG}:dir-changed` && d.dir) { S.dir = d.dir; S.dirNote = '宿主已切换目录：' + d.dir; renderTopbar(); toast('资料目录已更新') }
        if (d.type === `${PKG}:agent-state` && d.state) { const el = $('#agent-state'); if (el) el.textContent = d.state }
      })
    } catch (error) {
      const main = $('#main')
      if (main) main.innerHTML = `<div class="notice danger"><b>启动失败</b><br>${esc(error.message)}</div>`
      console.error(error)
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
  else boot()

  /* 供 Node 侧测试复用匹配口径（不依赖 DOM） */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { evalCriterion, matchTarget, scopeCriteria, isForbiddenDir, isUnknown, requiredMissing, isMatchReady, expenseSummary, expenseSelfPay, expenseRecords, REQUIRED_FACTS }
  }
  window.CANCER_POLICY_APP = { matchTarget, evalCriterion, isForbiddenDir, isUnknown, requiredMissing, isMatchReady, expenseSummary, expenseSelfPay, expenseRecords, expenseYearOptions, REQUIRED_FACTS, state: S }
})()
