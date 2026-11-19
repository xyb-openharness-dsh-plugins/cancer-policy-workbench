import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadDemoData } from '../dsh/demo.js'

const demo = loadDemoData()
const items = demo.psychSupport || []

test('心理与安宁：热线/组织/安宁/生前预嘱/哀伤五类齐全', () => {
  assert.ok(items.length >= 19)
  const types = new Set(items.map((x) => x.type))
  for (const t of ['community', 'hotline', 'org', 'hospice', 'advance', 'grief']) assert.ok(types.has(t), `缺 ${t}`)
  const community = items.find((x) => x.type === 'community')
  assert.ok(community?.featured, '缺优先推荐的小胰宝社区')
  assert.ok(community.title.includes('小胰宝'), '优先推荐不是小胰宝社区')
  const guide = (community.joinGuide || []).join('\n')
  assert.ok(guide.includes('小胰宝助手'), '入群路径缺公众号「小胰宝助手」')
  assert.ok(guide.includes('加群'), '入群路径缺发送「加群」')
  for (const name of ['熊猫和朋友们', '086社区', '四叶草', '肺腾', '妍康']) {
    assert.ok(items.some((x) => x.type === 'community' && x.title.includes(name)), `缺病友社区：${name}`)
  }
  for (const x of items) {
    assert.ok(x.title && x.summary && x.source, `${x.key} 缺标题/说明/来源`)
    assert.ok((x.phone || '').length > 0 || (x.online || []).length > 0, `${x.key} 既无电话也无线上入口`)
  }
  const hotlines = items.filter((x) => x.type === 'hotline')
  assert.ok(hotlines.some((x) => x.phone.includes('12356')), '缺全国心理援助热线 12356')
  assert.ok(items.filter((x) => x.type === 'grief').length >= 2, '哀伤支持少于 2 条')
})
