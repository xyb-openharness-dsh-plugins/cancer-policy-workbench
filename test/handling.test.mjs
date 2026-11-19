import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadDemoData } from '../dsh/demo.js'

const demo = loadDemoData()
const all = [...(demo.policies || []), ...(demo.aidPrograms || [])]

test('每条政策/援助都有办理对象与线上线下路径', () => {
  assert.ok(all.length >= 38)
  for (const p of all) {
    assert.ok(p.handling, `${p.key} 缺 handling`)
    assert.ok(p.handling.target, `${p.key} 缺办理对象`)
    assert.ok(p.handling.mode, `${p.key} 缺办理方式`)
    assert.ok(Array.isArray(p.handling.online) && Array.isArray(p.handling.offline), `${p.key} 线上线下路径不是数组`)
    assert.ok((p.handling.online.length + p.handling.offline.length) > 0, `${p.key} 没有任何入口`)
  }
})

test('上海：多数医保/救助/补贴事项标记为可社区办', () => {
  const community = all.filter((p) => p.handling.community)
  assert.ok(community.length >= 12, `可社区办条目只有 ${community.length}`)
  for (const p of community) {
    assert.ok(p.handling.shanghaiNote || p.handling.target.includes('社区'), `${p.key} 可社区办但缺说明`)
  }
})
