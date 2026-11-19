import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

/* 在 vm 里跑原型 app.js（经典 IIFE），只取纯匹配函数；不渲染 DOM。 */
function loadApp() {
  const code = readFileSync(new URL('../prototypes/v0.2/app.js', import.meta.url), 'utf8')
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    URL,
    Blob: class Blob {},
    fetch: async () => ({ ok: false, json: async () => ({}) }),
    history: { pushState() {}, replaceState() {}, back() {} },
    location: { hash: '', origin: 'http://localhost', protocol: 'http:' },
    localStorage: { getItem() { return null }, setItem() {}, removeItem() {} },
    document: {
      readyState: 'loading',
      title: '',
      addEventListener() {},
      querySelector() { return null },
      querySelectorAll() { return [] },
      createElement() { return { style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, setAttribute() {} } },
      body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild() {} },
      documentElement: { classList: { add() {}, remove() {} } },
    },
  }
  sandbox.window = sandbox
  sandbox.parent = sandbox
  sandbox.globalThis = sandbox
  vm.runInNewContext(code, sandbox, { filename: 'app.js' })
  return sandbox.CANCER_POLICY_APP
}

const app = loadApp()
const profile = (facts) => ({ key: 'p', facts })

test('匹配：全部条件对得上 → 100% / all', () => {
  const target = {
    key: 't1', title: '测试政策', authority: '测试',
    eligibility: [
      { fact: 'insurance', op: 'in', value: ['职工医保'], hard: true, label: '已参保' },
      { fact: 'age', op: 'lte', value: 60, hard: true, label: '年龄 ≤60' },
    ],
    regionScope: ['全国'], cancerScope: ['全部'],
  }
  const m = app.matchTarget(target, profile({ insurance: '职工医保', age: 46 }))
  assert.equal(m.met, 2)
  assert.equal(m.compared, 2)
  assert.equal(m.pct, 100)
  assert.equal(m.tier, 'all')
})

test('匹配：待确认按 0 计，且分层=需补充信息', () => {
  const target = {
    key: 't2', title: '测试政策', authority: '测试',
    eligibility: [
      { fact: 'insurance', op: 'in', value: ['职工医保'], hard: true, label: '已参保' },
      { fact: 'disability', op: 'in', value: ['一级', '二级'], hard: true, label: '残疾等级' },
    ],
  }
  const m = app.matchTarget(target, profile({ insurance: '职工医保', disability: '未评定' }))
  assert.equal(m.met, 1)
  assert.equal(m.unknown, 1)
  assert.equal(m.pct, 50, '待确认按 0 计：1/2=50')
  assert.equal(m.tier, 'need')
})

test('匹配：硬性条件不满足 → fail，且百分数不被抬高', () => {
  const target = {
    key: 't3', title: '测试政策', authority: '测试',
    eligibility: [
      { fact: 'insurance', op: 'in', value: ['职工医保'], hard: true, label: '已参保' },
      { fact: 'age', op: 'lte', value: 18, hard: true, label: '儿童' },
    ],
  }
  const m = app.matchTarget(target, profile({ insurance: '职工医保', age: 46 }))
  assert.equal(m.hardFail, true)
  assert.equal(m.tier, 'fail')
  assert.equal(m.pct, 50)
})

test('匹配：可对照项 <2 不给百分数', () => {
  const target = { key: 't4', title: '测试', authority: '测试', eligibility: [{ fact: 'insurance', op: 'in', value: ['职工医保'], hard: true, label: '已参保' }] }
  const m = app.matchTarget(target, profile({ insurance: '职工医保' }))
  assert.equal(m.pct, null)
})

test('匹配：地区范围不匹配 → 硬性 miss', () => {
  const target = { key: 't5', title: '地方政策', authority: '测试', eligibility: [], regionScope: ['北京'], cancerScope: ['全部'] }
  const m = app.matchTarget(target, profile({ region: '上海' }))
  assert.equal(m.hardFail, true)
  assert.equal(m.tier, 'fail')
})

test('目录口径：主目录/桌面/下载/tmp 必须拒绝', () => {
  assert.equal(app.isForbiddenDir('/Users/alice'), true)
  assert.equal(app.isForbiddenDir('/Users/alice/Desktop'), true)
  assert.equal(app.isForbiddenDir('/Users/alice/Downloads'), true)
  assert.equal(app.isForbiddenDir('/tmp'), true)
  assert.equal(app.isForbiddenDir('/Users/alice/Documents/小保宝资料'), false)
})

test('匹配前置：7 项必填齐全才开放', () => {
  const complete = { key: 'p', facts: { cancerType: '肺癌', age: 58, insurance: '职工医保', region: '河南', residence: '异地长期居住', treatment: '门诊放化疗', hospital: '某医院' } }
  assert.equal(app.requiredMissing(complete).join(','), '')
  assert.equal(app.isMatchReady(complete), true)
})

test('匹配前置：缺治疗医院/居住地时锁定，并给出缺项名', () => {
  const partial = { key: 'p', facts: { cancerType: '肺癌', age: 58, insurance: '职工医保', region: '河南', treatment: '门诊放化疗' } }
  assert.equal(app.requiredMissing(partial).join(','), 'residence,hospital')
  assert.equal(app.isMatchReady(partial), false)
})
