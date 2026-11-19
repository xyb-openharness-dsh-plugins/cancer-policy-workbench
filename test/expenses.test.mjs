import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function loadApp() {
  const code = readFileSync(new URL('../prototypes/v0.2/app.js', import.meta.url), 'utf8')
  const sandbox = {
    console, setTimeout, clearTimeout, URL, Blob: class {}, fetch: async () => ({ ok: false, json: async () => ({}) }),
    history: { pushState() {}, replaceState() {}, back() {} },
    location: { hash: '', origin: 'http://localhost', protocol: 'http:' },
    localStorage: { getItem() { return null }, setItem() {}, removeItem() {} },
    document: { readyState: 'loading', title: '', addEventListener() {}, querySelector() { return null }, querySelectorAll() { return [] }, createElement() { return { style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, setAttribute() {} } }, body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild() {} }, documentElement: { classList: { add() {}, remove() {} } } },
  }
  sandbox.window = sandbox; sandbox.parent = sandbox; sandbox.globalThis = sandbox
  vm.runInNewContext(code, sandbox, { filename: 'app.js' })
  return sandbox.CANCER_POLICY_APP
}

const app = loadApp()
const rec = (total, insurance, commercial, fund, selfPay, date) => ({ kind: 'expense', date, data: { total, insurancePay: insurance, commercialPay: commercial, fundPay: fund, selfPay, year: Number(date.slice(0, 4)) } })

test('费用汇总：拆分累加，自付兜底为总额减已报', () => {
  const s = app.expenseSummary([rec(68000, 49000, 0, 0, 19000, '2026-11-15'), rec(14200, 10100, 800, 0, undefined, '2026-11-02')])
  assert.equal(s.count, 2)
  assert.equal(s.total, 82200)
  assert.equal(s.insurance, 59100)
  assert.equal(s.commercial, 800)
  assert.equal(s.self, 19000 + 3300)
})

test('缺结构化字段不计入汇总，只计缺失数', () => {
  const s = app.expenseSummary([{ kind: 'expense', date: '2026-01-01', title: '自由文本' }])
  assert.equal(s.missing, 1)
  assert.equal(s.total, 0)
})

test('私密费用记录被过滤（三出口一致）', () => {
  const p = { entries: [{ kind: 'expense', private: true, data: { total: 1 } }, { kind: 'expense', private: false, data: { total: 100, selfPay: 50 } }] }
  assert.equal(app.expenseSummary(app.expenseRecords(p)).total, 100)
})
