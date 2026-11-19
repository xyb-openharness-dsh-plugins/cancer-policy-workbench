import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadDemoData } from '../dsh/demo.js'

const demo = loadDemoData()
const items = demo.psychSupport || []

test('心理与安宁：心理社区/热线/组织/安宁/生前预嘱/哀伤六类齐全', () => {
  assert.ok(items.length >= 14)
  const types = new Set(items.map((x) => x.type))
  for (const t of ['psych-community', 'hotline', 'org', 'hospice', 'advance', 'grief']) assert.ok(types.has(t), `缺 ${t}`)
  const psychCommunity = items.find((x) => x.type === 'psych-community')
  assert.ok(psychCommunity?.featured, '缺优先推荐的小馨宝社区')
  assert.ok(psychCommunity.title.includes('小馨宝'), '心理社区不是小馨宝')
  assert.ok(psychCommunity.summary.includes('姊妹'), '小馨宝未写明是小胰宝姊妹项目')
  assert.ok(psychCommunity.summary.includes('跨癌种'), '小馨宝未写明跨癌种')
    for (const x of items) {
    assert.ok(x.title && x.summary && x.source, `${x.key} 缺标题/说明/来源`)
    assert.ok((x.phone || '').length > 0 || (x.online || []).length > 0, `${x.key} 既无电话也无线上入口`)
  }
  const hotlines = items.filter((x) => x.type === 'hotline')
  assert.ok(hotlines.some((x) => x.phone.includes('12356')), '缺全国心理援助热线 12356')
  assert.ok(items.filter((x) => x.type === 'grief').length >= 2, '哀伤支持少于 2 条')
})
