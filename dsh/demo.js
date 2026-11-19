/**
 * 演示数据播种：唯一源是 prototypes/v0.2/demo-data.js。
 * 用 vm 在沙箱里执行（该文件同时是浏览器经典脚本），不复制第二份数据。
 */
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const HERE = dirname(fileURLToPath(import.meta.url))
export const DEMO_FILE = join(HERE, '..', 'prototypes', 'v0.2', 'demo-data.js')

export function loadDemoData(file = DEMO_FILE) {
  if (!existsSync(file)) throw new Error('缺少演示数据源：' + file)
  const code = readFileSync(file, 'utf8')
  const sandbox = { console }
  sandbox.globalThis = sandbox
  vm.runInNewContext(code, sandbox, { filename: 'demo-data.js', timeout: 5000 })
  if (!sandbox.DEMO_DATA) throw new Error('demo-data.js 未导出 DEMO_DATA')
  return sandbox.DEMO_DATA
}

export function hasDemoData(db) {
  return db.prepare('SELECT COUNT(*) c FROM subjects WHERE is_demo = 1').get().c > 0
}

export function seedDemoData(db, { force = false, data = null } = {}) {
  if (!force && hasDemoData(db)) return { skipped: true, profiles: 0 }
  const demo = data || loadDemoData()
  const now = new Date().toISOString()

  const insertSetting = db.prepare('INSERT OR REPLACE INTO app_setting (setting_key, setting_value) VALUES (?,?)')
  insertSetting.run('meta', JSON.stringify(demo.meta))
  insertSetting.run('factDefs', JSON.stringify(demo.factDefs))
  insertSetting.run('categories', JSON.stringify(demo.categories))
  insertSetting.run('psychSupport', JSON.stringify(demo.psychSupport || []))
  insertSetting.run('patientCommunities', JSON.stringify(demo.patientCommunities || []))
  insertSetting.run('regionHubs', JSON.stringify(demo.regionHubs || []))
  insertSetting.run('regionCityProvince', JSON.stringify(demo.regionCityProvince || {}))

  const insertProgram = db.prepare(`INSERT OR REPLACE INTO program (
    program_key, target_type, title, category, level, authority, funder, aid_kind,
    region_scope, cancer_scope, summary, why, eligibility_json, materials_json, steps_json,
    amount_text, deadline_text, source_title, source_url, source_kind, source_verified, source_note,
    tags, sort_order, handling_json
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)

  const addProgram = (p, type, order) => insertProgram.run(
    p.key, type, p.title, p.category || 'fund', p.level || '全国', p.authority || p.funder || null,
    p.funder || null, p.kind || null,
    JSON.stringify(p.regionScope || []), JSON.stringify(p.cancerScope || []),
    p.summary || null, p.why || null,
    JSON.stringify(p.eligibility || []), JSON.stringify(p.materials || []), JSON.stringify(p.steps || []),
    p.amount || null, p.deadline || null,
    p.source?.title || null, p.source?.url || null, p.source?.kind || null, p.source?.verified || null, p.source?.note || null,
    JSON.stringify(p.tags || []), order, JSON.stringify(p.handling || null),
  )

  let order = 0
  for (const p of demo.policies || []) addProgram(p, 'policy', order++)
  for (const p of demo.aidPrograms || []) addProgram(p, 'aid', order++)

  const insertDrug = db.prepare(`INSERT OR REPLACE INTO drug (
    drug_key, generic_name, brand_name, catalog, cancer_scope, indication, pay_note, pap_text, source_url, sort_order
  ) VALUES (?,?,?,?,?,?,?,?,?,?)`)
  ;(demo.drugs || []).forEach((d, i) => insertDrug.run(
    d.key, d.generic, d.brand || null, d.catalog || null, JSON.stringify(d.cancerScope || []),
    d.indication || null, d.note || null, d.pap || null, d.source || null, i,
  ))

  const insertRule = db.prepare(`INSERT OR REPLACE INTO insurance_rule (
    rule_key, region, category, title, summary, detail, source_url, sort_order
  ) VALUES (?,?,?,?,?,?,?,?)`)
  ;(demo.insuranceRules || []).forEach((r, i) => insertRule.run(
    r.key, r.region, r.category || null, r.title, r.summary || null, r.detail || null, r.source || null, i,
  ))

  const insertSubject = db.prepare(`INSERT OR REPLACE INTO subjects
    (profile_key, name, tag, headline, meta, action_plan, is_demo, created_on, updated_on)
    VALUES (?,?,?,?,?,?,?,?,?)`)
  const insertFact = db.prepare(`INSERT OR REPLACE INTO subject_fact
    (profile_key, fact_key, fact_value, source_note, confirmed) VALUES (?,?,?,?,1)`)
  const insertApp = db.prepare(`INSERT OR REPLACE INTO application
    (id, profile_key, target_key, target_type, title, status, started_on, due_on, note, is_private)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
  const insertEntry = db.prepare(`INSERT OR REPLACE INTO entry
    (id, profile_key, kind, entry_date, title, text, source_note, is_private, data_json)
    VALUES (?,?,?,?,?,?,?,?,?)`)
  const insertSaved = db.prepare(`INSERT OR REPLACE INTO saved
    (profile_key, kind, saved_key, state, saved_on) VALUES (?,?,?,?,?)`)

  let profiles = 0
  for (const key of demo.order || Object.keys(demo.profiles || {})) {
    const p = demo.profiles[key]
    if (!p) continue
    insertSubject.run(key, p.name, p.tag || null, p.headline || null, p.meta || null, p.actionPlan || null, p.isDemo ? 1 : 0, now.slice(0, 10), now)
    for (const [factKey, value] of Object.entries(p.facts || {})) {
      if (value === undefined || value === null || value === '') continue
      insertFact.run(key, factKey, String(value), '合成示例')
    }
    for (const a of p.applications || []) {
      insertApp.run(a.id, key, a.targetKey || null, a.targetType || 'policy', a.title, a.status || '准备材料', a.startedOn || null, a.dueOn || null, a.note || null, a.private ? 1 : 0)
    }
    for (const e of p.entries || []) {
      insertEntry.run(e.id, key, e.kind, e.date || null, e.title, e.text || null, e.source || null, e.private ? 1 : 0, e.data ? JSON.stringify(e.data) : null)
    }
    for (const sk of p.savedPolicies || []) insertSaved.run(key, 'policy', sk, '收藏', now.slice(0, 10))
    for (const sk of p.savedTrials || []) insertSaved.run(key, 'trial', sk, '收藏', now.slice(0, 10))
    profiles++
  }

  return { skipped: false, profiles, programs: order, drugs: (demo.drugs || []).length, rules: (demo.insuranceRules || []).length }
}
