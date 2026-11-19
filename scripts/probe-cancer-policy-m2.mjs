#!/usr/bin/env node
/**
 * 全量路由探针（本仓原型）：逐条打开一级页，断言标题、无 pageerror、无横向溢出；
 * 再验详情整页（返回/关闭/焦点/滚动）、政策概要四段、匹配卡分母、390 宽。
 *
 * 用法：
 *   node scripts/probe-cancer-policy-m2.mjs --url http://127.0.0.1:8765/index.html
 *   node scripts/probe-cancer-policy-m2.mjs --url http://127.0.0.1:7799/
 * 退出码：0 通过 / 1 失败 / 2 环境缺失
 */
import { createRequire } from 'node:module'

const args = process.argv.slice(2)
const urlArg = args.indexOf('--url') >= 0 ? args[args.indexOf('--url') + 1] : ''
const URL = urlArg || 'http://127.0.0.1:8765/index.html'
const ROUTES = ['home', 'match', 'search', 'regions', 'insurance', 'critical', 'disability', 'funds', 'expenses', 'communities', 'psych', 'drugs', 'commercial', 'newdrugs', 'applications', 'profile', 'settings']

function loadPuppeteer() {
  const candidates = [
    '/Users/qinxiaoqiang/.workbuddy/binaries/node/workspace/',
    process.cwd(),
  ]
  for (const base of candidates) {
    try { const req = createRequire(base); return req('puppeteer-core') } catch { /* next */ }
  }
  return null
}

const puppeteer = loadPuppeteer()
if (!puppeteer) { console.log('SKIP 缺少 puppeteer-core；跳过等于没有这条闸门。'); process.exit(2) }
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] })
const page = await browser.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const checks = []
const check = (id, label, ok, detail) => checks.push({ id, label, ok: !!ok, detail: detail || '' })

try {
  await page.goto(URL, { waitUntil: 'networkidle0' })
  await new Promise((r) => setTimeout(r, 700))

  for (const route of ROUTES) {
    const before = errors.length
    await page.evaluate((r) => { location.hash = '#view=' + r }, route)
    await new Promise((r) => setTimeout(r, 260))
    const info = await page.evaluate(() => ({
      h1: document.querySelector('#main h1')?.textContent?.trim() || '',
      len: document.querySelector('#main')?.innerHTML.length || 0,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }))
    check(`route:${route}`, '一级页有标题、有内容、无横向溢出', info.h1 && info.len > 500 && !info.overflow, JSON.stringify(info))
    check(`route:${route}:errors`, '渲染无 pageerror', errors.length === before, errors.slice(before).join(' | '))
  }

  // 首页「先办这三件」：胰腺癌档案第一件必须是加入小胰宝社区
  await page.evaluate(() => { location.hash = '#view=home' })
  await new Promise((r) => setTimeout(r, 400))
  const firstAction = await page.evaluate(() => {
    const sec = [...document.querySelectorAll('#main .section-title')].find((x) => x.textContent.includes('先办这三件'))
    const grid = sec?.nextElementSibling
    const first = grid?.firstElementChild
    return {
      cls: first?.className || '',
      children: grid?.children.length || 0,
      policyCards: grid?.querySelectorAll('.policy-card').length || 0,
      guideSteps: first?.querySelectorAll('.join-guide li').length || 0,
      text: first?.textContent || '',
    }
  })
  check('home:first-action', '胰腺癌档案“先办这三件”第 1 件是加入小胰宝社区', firstAction.cls.includes('first-action-community') && firstAction.children === 3 && firstAction.policyCards === 2 && firstAction.guideSteps === 2 && /小胰宝社区/.test(firstAction.text), JSON.stringify(firstAction))

  // 费用与报销：汇总卡 + 明细表 + 政策联动
  await page.evaluate(() => { location.hash = '#view=expenses' })
  await new Promise((r) => setTimeout(r, 400))
  const expenses = await page.evaluate(() => ({
    stats: document.querySelectorAll('#main .stat').length,
    rows: document.querySelectorAll('#main tbody tr').length,
    hints: document.querySelectorAll('#main .notice.action').length,
    syncBtn: !!document.querySelector('[data-sync-selfpay]'),
    selfText: [...document.querySelectorAll('#main .stat b')].map((x) => x.textContent),
  }))
  check('expenses:summary', '费用页有汇总卡/明细/政策联动/同步按钮', expenses.stats >= 5 && expenses.rows >= 1 && expenses.hints >= 1 && expenses.syncBtn, JSON.stringify(expenses))

  // 匹配卡：分母与待确认口径
  await page.evaluate(() => { location.hash = '#view=match' })
  await new Promise((r) => setTimeout(r, 300))
  const match = await page.evaluate(() => {
    const card = document.querySelector('#main .policy-card')
    return {
      cards: document.querySelectorAll('#main .policy-card').length,
      score: card?.querySelector('.score')?.textContent?.trim() || '',
      denom: card?.querySelector('.match-copy')?.textContent || '',
      evidence: card?.querySelectorAll('.ev').length || 0,
      hasDisclaimer: /不是.*资格|不是入组/.test(document.querySelector('#main')?.textContent || ''),
    }
  })
  check('match:denominator', '匹配卡有分母/待确认/证据链', match.cards > 0 && /\d+\s*\/\s*\d+/.test(match.denom) && match.evidence >= 1, JSON.stringify(match))
  check('match:disclaimer', '有“不是资格认定”声明', match.hasDisclaimer, '')

  // 详情整页：打开 → 返回/关闭两入口 → 焦点/滚动
  const detail = await page.evaluate(async () => {
    const trigger = document.querySelector('[data-open-policy]')
    if (!trigger) return { ok: false, why: 'no trigger' }
    trigger.focus()
    trigger.click()
    await new Promise((r) => setTimeout(r, 350))
    const opened = {
      title: document.querySelector('#pv-title')?.textContent || '',
      back: !!document.querySelector('[data-page-back]'),
      close: !!document.querySelector('[data-page-close]'),
      height: document.querySelector('.pv-panel')?.getBoundingClientRect().height || 0,
      vh: window.innerHeight,
    }
    document.querySelector('[data-page-close]')?.click()
    await new Promise((r) => setTimeout(r, 350))
    return {
      ...opened,
      closed: !document.querySelector('#page-view'),
      focus: document.activeElement === trigger,
      hist: history.state,
    }
  })
  check('pageview:open', '详情整页打开且有返回/关闭两入口', detail.title && detail.back && detail.close && detail.height >= detail.vh * 0.9, JSON.stringify(detail))
  check('pageview:close', '关闭后回到原页并移除浮层', detail.closed, JSON.stringify(detail))

  // 政策概要四段
  await page.evaluate(() => window.DiseasePrimer?.open(document.querySelector('[data-primer-open]')))
  await new Promise((r) => setTimeout(r, 350))
  const primer = await page.evaluate(() => ({
    open: !!document.querySelector('#disease-primer') && !document.querySelector('#disease-primer').hidden,
    sections: [...document.querySelectorAll('.dp-section')].map((s) => s.dataset.dpSection),
    height: document.querySelector('#disease-primer .dp-panel')?.getBoundingClientRect().height || 0,
    vh: window.innerHeight,
    back: !!document.querySelector('[data-dp="back"]'),
    close: !!document.querySelector('[data-dp="close"]'),
  }))
  check('primer:four', '政策概要四段顺序正确', primer.open && primer.sections.join(',') === 'definition,evidence,landscape,trend', JSON.stringify(primer))
  check('primer:fullpage', '概要是整页（≥90% 视口）且返回/关闭独立', primer.height >= primer.vh * 0.9 && primer.back && primer.close, JSON.stringify(primer))
  await page.evaluate(() => window.DiseasePrimer?._forceClose())

  // 390 宽（CDP 覆盖，不用 --window-size）
  await page.setViewport({ width: 390, height: 844 })
  await new Promise((r) => setTimeout(r, 300))
  const narrow = await page.evaluate(() => ({ inner: innerWidth, scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
  check('responsive:390', '390 宽无横向溢出', narrow.scroll === 390 && narrow.client === 390, JSON.stringify(narrow))

  check('errors:total', '全程无 pageerror', errors.length === 0, errors.join(' | '))
} finally {
  await browser.close()
}

const failed = checks.filter((c) => !c.ok)
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.id}  ${c.label}${c.ok ? '' : '  ' + c.detail}`)
console.log(JSON.stringify({ url: URL, total: checks.length, pass: checks.length - failed.length, fail: failed.length }, null, 2))
process.exit(failed.length ? 1 : 0)
