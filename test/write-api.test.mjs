import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { Workbench, validateDataDir } from '../dsh/workbench.js'
import { createHandler } from '../dsh/server.js'
import { createServices } from '../dsh/services.js'

function tempRoot() {
  return mkdtempSync(join(tmpdir(), 'cancer-policy-test-'))
}

test('目录口径：拒绝主目录/桌面/下载/tmp，接受专用目录', () => {
  const root = tempRoot()
  try {
    assert.equal(validateDataDir(homedir()).ok, false)
    assert.equal(validateDataDir(join(homedir(), 'Desktop')).ok, false)
    assert.equal(validateDataDir(join(homedir(), 'Downloads')).ok, false)
    assert.equal(validateDataDir('/tmp').ok, false)
    assert.equal(validateDataDir(root).ok, true)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('写入闭环：新建档案/8 类记录/私密/收藏/申请，重开仍在', () => {
  const root = tempRoot()
  try {
    const wb = new Workbench({ root })
    wb.open()
    const boot = wb.bootstrap()
    assert.equal(boot.order.length, 2, '两套演示档案')
    assert.ok(boot.policies.length >= 20)
    assert.ok(boot.aidPrograms.length >= 10)

    const { profileKey } = wb.createProfile({ name: '测试档案', facts: { cancerType: '肺癌', region: '河南', insurance: '城乡居民医保', age: 58 } })
    assert.ok(profileKey.startsWith('p-'))

    const kinds = ['application', 'document', 'question', 'note', 'expense', 'contact', 'timeline', 'mind']
    const ids = []
    for (const kind of kinds) {
      const data = kind === 'expense' ? { total: 68000, insurancePay: 49000, commercialPay: 0, fundPay: 0, selfPay: 19000, hospital: '测试医院', year: 2026 } : undefined
      ids.push(wb.addEntry(profileKey, kind, { title: kind + ' 记录', text: '内容', date: '2026-11-19', data }).id)
    }
    wb.updateFacts(profileKey, { hospital: '测试医院', residence: '异地长期居住' })
    const app = wb.addApplication(profileKey, { targetKey: 'yidi-longterm', targetType: 'policy', title: '异地备案', status: '准备材料', dueOn: '2026-12-01' })
    wb.setPrivacy(profileKey, 'entry', ids[0], true)
    wb.setSaved(profileKey, 'policy', 'yidi-longterm', true)
    wb.updateApplication(app.id, { status: '审核中', note: '街道已受理' })

    const after = wb.bootstrap()
    const p = after.profiles[profileKey]
    assert.equal(p.isDemo, false)
    assert.equal(p.entries.length, 8)
    assert.equal(p.facts.hospital, '测试医院')
    assert.equal(p.facts.residence, '异地长期居住')
    assert.equal(p.entries.find((e) => e.id === ids[0]).private, true)
    assert.equal(p.applications[0].status, '审核中')
    assert.deepEqual(p.savedPolicies, ['yidi-longterm'])
    assert.equal(after.order.length, 3, 'demo + 自建共存')
    wb.close()

    const reopened = new Workbench({ root })
    reopened.open()
    const again = reopened.bootstrap()
    assert.ok(again.profiles[profileKey], '重开仍在')
    assert.equal(again.profiles[profileKey].entries.length, 8)
    reopened.close()
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('HTTP API：POST /subjects、entries、privacy、applications；同形回读', async () => {
  const root = tempRoot()
  const wb = new Workbench({ root })
  wb.open()
  const handler = createHandler({ apiBase: '', publicDir: join(process.cwd(), 'public'), services: createServices(wb) })
  const server = createServer(handler)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const base = `http://127.0.0.1:${port}`
  try {
    const created = await fetch(base + '/api/subjects', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'HTTP 档案', facts: { cancerType: '乳腺癌', region: '浙江', insurance: '职工医保' } }),
    }).then((r) => r.json())
    assert.ok(created.profileKey)

    const entry = await fetch(`${base}/api/subjects/${created.profileKey}/entries`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'question', title: '要问医保办', text: '异地备案', private: false }),
    }).then((r) => r.json())
    assert.ok(entry.id)

    const priv = await fetch(base + '/api/privacy', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ profileKey: created.profileKey, kind: 'entry', id: entry.id, private: true }),
    }).then((r) => r.json())
    assert.equal(priv.private, true)

    const app = await fetch(`${base}/api/subjects/${created.profileKey}/applications`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetKey: 'yidi-longterm', title: '异地备案', status: '准备材料' }),
    }).then((r) => r.json())
    assert.ok(app.id)

    const boot = await fetch(base + '/api/bootstrap').then((r) => r.json())
    const p = boot.profiles[created.profileKey]
    assert.equal(p.entries[0].private, true)
    assert.equal(p.applications[0].title, '异地备案')

    const bad = await fetch(base + '/api/privacy', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad json',
    })
    assert.equal(bad.status, 400, 'JSON 解析失败必须 400 可读错误')
  } finally {
    server.close()
    wb.close()
    rmSync(root, { recursive: true, force: true })
  }
})
