import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadDemoData } from '../dsh/demo.js'

const demo = loadDemoData()
const items = demo.patientCommunities || []

test('病友社区：独立列表 6 个，小胰宝优先', () => {
  assert.equal(items.length, 6)
  const first = items[0]
  assert.ok(first.featured, '小胰宝未标记优先推荐')
  assert.ok(first.title.includes('小胰宝'), '首位不是小胰宝')
  assert.equal(first.joinCopy, '加群')
  assert.ok((first.joinGuide || []).join('').includes('小胰宝助手'))
  for (const name of ['熊猫和朋友们', '086社区', '四叶草', '肺腾', '妍康']) {
    assert.ok(items.some((x) => x.title.includes(name)), `缺病友社区：${name}`)
  }
  for (const x of items) {
    assert.ok((x.cancerScope || []).length > 0, `${x.key} 缺癌种`)
    assert.ok(x.summary && x.org, `${x.key} 缺说明/机构`)
  }
})
