/**
 * 读模型：把 sqlite 行还原成 prototypes/v0.2/demo-data.js 的同一形状（parity 验收）。
 * 规则：列表按 rowid 或显式 sort_order；派生匹配值不落库；私密随行返回，三出口由前端统一过滤。
 */
import { version, displayVersion, build } from '../lib/version.js'

function parse(text, fallback) {
  if (!text) return fallback
  try { const v = JSON.parse(text); return v == null ? fallback : v } catch { return fallback }
}

function readSetting(db, key, fallback) {
  const row = db.prepare('SELECT setting_value FROM app_setting WHERE setting_key = ?').get(key)
  return row ? parse(row.setting_value, fallback) : fallback
}

function readPrograms(db) {
  return db.prepare('SELECT * FROM program ORDER BY sort_order, rowid').all().map((p) => ({
    key: p.program_key,
    targetType: p.target_type,
    title: p.title,
    category: p.category || 'fund',
    level: p.level || '',
    authority: p.authority || '',
    funder: p.funder || '',
    kind: p.aid_kind || '',
    regionScope: parse(p.region_scope, []),
    cancerScope: parse(p.cancer_scope, []),
    summary: p.summary || '',
    why: p.why || '',
    eligibility: parse(p.eligibility_json, []),
    materials: parse(p.materials_json, []),
    steps: parse(p.steps_json, []),
    amount: p.amount_text || '',
    deadline: p.deadline_text || '',
    source: {
      title: p.source_title || '',
      url: p.source_url || '',
      kind: p.source_kind || '',
      verified: p.source_verified || '',
      note: p.source_note || '',
    },
    tags: parse(p.tags, []),
    handling: parse(p.handling_json, null),
  }))
}

function readDrugs(db) {
  return db.prepare('SELECT * FROM drug ORDER BY sort_order, rowid').all().map((d) => ({
    key: d.drug_key, generic: d.generic_name, brand: d.brand_name || '',
    catalog: d.catalog || '', cancerScope: parse(d.cancer_scope, []),
    indication: d.indication || '', note: d.pay_note || '', pap: d.pap_text || '', source: d.source_url || '',
  }))
}

function readRules(db) {
  return db.prepare('SELECT * FROM insurance_rule ORDER BY sort_order, rowid').all().map((r) => ({
    key: r.rule_key, region: r.region, category: r.category || '', title: r.title,
    summary: r.summary || '', detail: r.detail || '', source: r.source_url || '',
  }))
}

function readProfiles(db) {
  const profiles = {}
  const order = []
  for (const s of db.prepare('SELECT * FROM subjects ORDER BY is_demo DESC, rowid').all()) {
    order.push(s.profile_key)
    const facts = {}
    for (const f of db.prepare('SELECT * FROM subject_fact WHERE profile_key = ? ORDER BY rowid').all(s.profile_key)) {
      facts[f.fact_key] = f.fact_value
    }
    const applications = db.prepare('SELECT * FROM application WHERE profile_key = ? ORDER BY rowid').all(s.profile_key).map((a) => ({
      id: a.id, targetKey: a.target_key, targetType: a.target_type, title: a.title,
      status: a.status, startedOn: a.started_on, dueOn: a.due_on, note: a.note || '', private: !!a.is_private,
    }))
    const entries = db.prepare('SELECT * FROM entry WHERE profile_key = ? ORDER BY entry_date DESC, rowid DESC').all(s.profile_key).map((e) => ({
      id: e.id, kind: e.kind, date: e.entry_date, title: e.title, text: e.text || '', private: !!e.is_private, source: e.source_note || '本人记录', data: parse(e.data_json, null),
    }))
    const savedPolicies = db.prepare("SELECT saved_key FROM saved WHERE profile_key = ? AND kind = 'policy' ORDER BY rowid").all(s.profile_key).map((r) => r.saved_key)
    const savedTrials = db.prepare("SELECT saved_key FROM saved WHERE profile_key = ? AND kind = 'trial' ORDER BY rowid").all(s.profile_key).map((r) => r.saved_key)
    profiles[s.profile_key] = {
      key: s.profile_key, isDemo: !!s.is_demo, name: s.name, tag: s.tag || '', headline: s.headline || '',
      meta: s.meta || '', actionPlan: s.action_plan || '', facts, applications, entries, savedPolicies, savedTrials,
    }
  }
  return { profiles, order }
}

export function readBootstrap(db, { dataDir = '', currentProfile = null } = {}) {
  const { profiles, order } = readProfiles(db)
  const meta = readSetting(db, 'meta', {})
  const factDefs = readSetting(db, 'factDefs', [])
  const categories = readSetting(db, 'categories', [])
  const psychSupport = readSetting(db, 'psychSupport', [])
  const patientCommunities = readSetting(db, 'patientCommunities', [])
  const regionHubs = readSetting(db, 'regionHubs', [])
  const regionCityProvince = readSetting(db, 'regionCityProvince', {})
  return {
    version: 'db-v1',
    meta: { ...meta, version: meta.version || version, generatedAt: meta.generatedAt || build, displayVersion },
    factDefs,
    categories,
    policies: readPrograms(db).filter((p) => p.targetType === 'policy'),
    aidPrograms: readPrograms(db).filter((p) => p.targetType === 'aid'),
    drugs: readDrugs(db),
    insuranceRules: readRules(db),
    psychSupport,
    patientCommunities,
    regionHubs,
    regionCityProvince,
    profiles,
    order,
    currentProfile: currentProfile || order[0] || null,
    settings: { dataDir },
  }
}
