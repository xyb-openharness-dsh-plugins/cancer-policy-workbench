import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadDemoData } from '../dsh/demo.js'

const demo = loadDemoData()
const hubs = demo.regionHubs || []

test('地区入口：国家 + 8 个城市，链接可按组打开', () => {
  assert.equal(hubs.length, 9)
  assert.equal(hubs[0].key, 'national')
  const names = hubs.map((h) => h.name)
  for (const city of ['上海', '北京', '广州', '深圳', '成都', '武汉', '太原', '西安']) {
    assert.ok(names.includes(city), `缺 ${city}`)
  }
  for (const hub of hubs) {
    assert.ok((hub.portals || []).length >= 4, `${hub.name} 入口少于 4 个`)
    for (const portal of hub.portals) {
      assert.match(portal.url, /^https?:\/\//, `${hub.name}/${portal.title} 不是 http(s) 链接`)
      assert.ok(portal.title && portal.category, `${hub.name} 入口缺标题/类别`)
    }
    assert.ok((hub.keywords || []).length > 0, `${hub.name} 缺站内检索关键词`)
    assert.ok((hub.hotlines || []).length >= 3, `${hub.name} 缺政策窗口电话`)
    assert.ok((hub.onlineConsult || []).length >= 1, `${hub.name} 缺线上咨询入口`)
  }
})

test('城市到省份映射：广州/深圳→广东，成都→四川，武汉→湖北，太原→山西，西安→陕西', () => {
  const map = demo.regionCityProvince || {}
  assert.equal(map['广州'], '广东')
  assert.equal(map['深圳'], '广东')
  assert.equal(map['成都'], '四川')
  assert.equal(map['武汉'], '湖北')
  assert.equal(map['太原'], '山西')
  assert.equal(map['西安'], '陕西')
})
