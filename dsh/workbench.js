/**
 * 领域服务：数据根 → 开库 → 播种 → 读写 → 读模型。
 * 入口 dsh/index.js 只做宿主 wiring；这里零宿主依赖，可单测。
 */
import { join, dirname, resolve, sep } from 'node:path'
import { existsSync, readFileSync, writeFileSync, statSync, realpathSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

import { openStore, closeStore, migrate } from './store.js'
import { seedDemoData, hasDemoData, loadDemoData } from './demo.js'
import { readBootstrap } from './readmodels.js'
import { DB_FILE, HOME_DIR } from '../lib/identity.js'
import { version, displayVersion, build as buildDate } from '../lib/version.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const PACKAGE_ROOT = resolve(HERE, '..')
const ROOT_POINTER = 'data-root.json'
const ENTRY_KINDS = new Set(['application', 'document', 'question', 'note', 'expense', 'contact', 'timeline', 'mind'])
const APP_STATUSES = new Set(['准备材料', '已提交', '审核中', '需补材料', '已通过', '已到账', '已放弃'])

/** 目录口径：主目录本身、桌面、下载根、tmp、文件系统根、源码目录都不许当资料目录。 */
export function validateDataDir(dir) {
  if (typeof dir !== 'string' || !dir.trim()) return { ok: false, reason: '目录不能为空' }
  if (!dir.startsWith('/') && !/^[A-Za-z]:[\\/]/.test(dir)) return { ok: false, reason: '必须是绝对路径' }
  let real
  try { real = realpathSync(dir) } catch { return { ok: false, reason: '目录不存在或不可访问' } }
  let st
  try { st = statSync(real) } catch { return { ok: false, reason: '目录不可访问' } }
  if (!st.isDirectory()) return { ok: false, reason: '不是文件夹' }
  try { writeFileSync(join(real, '.dsh-write-test'), ''); } catch { return { ok: false, reason: '目录不可写' } }
  try { unlinkSync(join(real, '.dsh-write-test')) } catch { /* 不影响判定 */ }

  const home = homedir()
  const normalized = real.replace(/\\/g, '/').replace(/\/+$/, '')
  const forbiddenExact = new Set([
    home.replace(/\\/g, '/').replace(/\/+$/, ''),
    join(home, 'Desktop').replace(/\\/g, '/'),
    join(home, 'Downloads').replace(/\\/g, '/'),
    join(home, '桌面').replace(/\\/g, '/'),
    join(home, '下载').replace(/\\/g, '/'),
    '/tmp', '/private/tmp', '/var/tmp',
  ].map((p) => p.replace(/\/+$/, '')))
  if (forbiddenExact.has(normalized)) return { ok: false, reason: '主目录本身 / 桌面 / 下载根目录 / tmp 不能作为资料目录' }
  if (normalized === '/' || /^[A-Za-z]:\/?$/.test(normalized)) return { ok: false, reason: '不能使用文件系统根目录' }
  if (normalized === PACKAGE_ROOT.replace(/\\/g, '/') || normalized.startsWith(PACKAGE_ROOT.replace(/\\/g, '/') + '/')) {
    return { ok: false, reason: '源码目录不能作为资料目录' }
  }
  return { ok: true, dir: real }
}

function genId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export class Workbench {
  constructor({ root, seedDemo = true } = {}) {
    if (typeof root !== 'string' || root.trim() === '') throw new Error('Workbench 需要 root（用户资料目录）')
    this.configuredRoot = resolve(root)
    this.root = this.#resolveRoot(this.configuredRoot)
    this.dbFile = join(this.root, DB_FILE)
    this.db = null
    this.seedDemo = seedDemo
  }

  #resolveRoot(configured) {
    try {
      const pointer = join(configured, ROOT_POINTER)
      if (existsSync(pointer)) {
        const saved = JSON.parse(readFileSync(pointer, 'utf8'))
        if (saved && typeof saved.dir === 'string') {
          const checked = validateDataDir(saved.dir)
          if (checked.ok) return checked.dir
        }
      }
    } catch { /* 坏指针忽略，回落到配置根 */ }
    return configured
  }

  open() {
    if (this.db) return this
    this.db = openStore(this.dbFile)
    this.migrations = migrate(this.db)
    this.seeded = this.seedDemo ? seedDemoData(this.db) : { skipped: true, profiles: 0 }
    return this
  }

  close() {
    if (this.db) { closeStore(this.db); this.db = null }
  }

  get dataDir() { return this.root }

  get stats() {
    if (!this.db) return null
    const subjects = this.db.prepare('SELECT COUNT(*) c FROM subjects').get().c
    const programs = this.db.prepare('SELECT COUNT(*) c FROM program').get().c
    const entries = this.db.prepare('SELECT COUNT(*) c FROM entry').get().c
    const apps = this.db.prepare('SELECT COUNT(*) c FROM application').get().c
    return { profiles: subjects, programs, entries, applications: apps, hasDemo: subjects > 0 }
  }

  bootstrap() {
    this.open()
    return readBootstrap(this.db, { trials: this.readTrials(), dataDir: this.root })
  }

  status() {
    return {
      version, displayVersion, buildDate,
      homeDir: HOME_DIR,
      dbFile: DB_FILE,
      root: this.root,
      configuredRoot: this.configuredRoot,
      capabilities: ['bootstrap', 'profile', 'health', 'write', 'trials'],
      stats: this.stats,
      seeded: this.seeded ?? null,
      migrations: this.migrations ?? null,
    }
  }

  listProfiles() {
    this.open()
    return this.db.prepare('SELECT profile_key, name, is_demo, tag FROM subjects ORDER BY is_demo DESC, rowid').all().map((r) => ({
      profileKey: r.profile_key, name: r.name, isDemo: !!r.is_demo, tag: r.tag,
    }))
  }

  createProfile({ name, facts = {}, tag = '我自己的档案' } = {}) {
    this.open()
    const cleanName = String(name || '').trim()
    if (!cleanName) throw new Error('档案名称不能为空')
    const profileKey = genId('p')
    this.db.prepare(`INSERT INTO subjects (profile_key, name, tag, is_demo, created_on, updated_on)
      VALUES (?,?,?,?,date('now'),datetime('now'))`).run(profileKey, cleanName.slice(0, 60), tag, 0)
    const stmt = this.db.prepare(`INSERT OR REPLACE INTO subject_fact
      (profile_key, fact_key, fact_value, source_note, confirmed) VALUES (?,?,?,?,1)`)
    for (const [k, v] of Object.entries(facts || {})) {
      if (v === undefined || v === null || v === '') continue
      stmt.run(profileKey, String(k), String(v), '本人填写')
    }
    return { profileKey }
  }

  updateFacts(profileKey, facts = {}) {
    this.open()
    const exists = this.db.prepare('SELECT 1 FROM subjects WHERE profile_key = ?').get(profileKey)
    if (!exists) throw new Error('档案不存在')
    const stmt = this.db.prepare(`INSERT INTO subject_fact
      (profile_key, fact_key, fact_value, source_note, confirmed) VALUES (?,?,?,?,1)
      ON CONFLICT(profile_key, fact_key) DO UPDATE SET fact_value = excluded.fact_value, source_note = excluded.source_note`)
    this.db.exec('BEGIN')
    try {
      for (const [k, v] of Object.entries(facts || {})) {
        if (v === undefined || v === null || v === '') continue
        stmt.run(profileKey, String(k), String(v), '本人修改', 1)
      }
      this.db.prepare("UPDATE subjects SET updated_on = datetime('now') WHERE profile_key = ?").run(profileKey)
      this.db.exec('COMMIT')
    } catch (error) { this.db.exec('ROLLBACK'); throw error }
    return { profileKey, updated: Object.keys(facts || {}).length }
  }

  addEntry(profileKey, kind, data = {}) {
    this.open()
    if (!ENTRY_KINDS.has(kind)) throw new Error('不支持的记录类型：' + kind)
    const exists = this.db.prepare('SELECT 1 FROM subjects WHERE profile_key = ?').get(profileKey)
    if (!exists) throw new Error('档案不存在')
    const title = String(data.title || '').trim()
    if (!title) throw new Error('记录标题不能为空')
    const id = genId('entry')
    this.db.prepare(`INSERT INTO entry (id, profile_key, kind, entry_date, title, text, source_note, is_private)
      VALUES (?,?,?,?,?,?,?,?)`).run(id, profileKey, kind, data.date || null, title.slice(0, 120), data.text || null, data.source || '本人记录', data.private ? 1 : 0)
    return { id }
  }

  addApplication(profileKey, data = {}) {
    this.open()
    const exists = this.db.prepare('SELECT 1 FROM subjects WHERE profile_key = ?').get(profileKey)
    if (!exists) throw new Error('档案不存在')
    const id = genId('app')
    const status = APP_STATUSES.has(data.status) ? data.status : '准备材料'
    this.db.prepare(`INSERT INTO application (id, profile_key, target_key, target_type, title, status, started_on, due_on, note, is_private)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(id, profileKey, data.targetKey || null, data.targetType === 'aid' ? 'aid' : 'policy',
      String(data.title || '未命名申请').slice(0, 120), status, data.startedOn || null, data.dueOn || null, data.note || null, data.private ? 1 : 0)
    return { id }
  }

  updateApplication(id, patch = {}) {
    this.open()
    const row = this.db.prepare('SELECT * FROM application WHERE id = ?').get(id)
    if (!row) throw new Error('申请不存在')
    const status = patch.status && APP_STATUSES.has(patch.status) ? patch.status : row.status
    this.db.prepare(`UPDATE application SET status = ?, due_on = ?, note = ?, is_private = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(status, patch.dueOn === undefined ? row.due_on : patch.dueOn || null, patch.note === undefined ? row.note : patch.note || null,
        patch.private === undefined ? row.is_private : (patch.private ? 1 : 0), id)
    return { id, status }
  }

  setPrivacy(profileKey, kind, id, isPrivate) {
    this.open()
    const table = kind === 'application' ? 'application' : kind === 'entry' ? 'entry' : null
    if (!table) throw new Error('不支持的隐私对象：' + kind)
    const row = this.db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id)
    if (!row) throw new Error('记录不存在')
    if (row.profile_key !== profileKey) throw new Error('记录不属于当前档案')
    this.db.prepare(`UPDATE ${table} SET is_private = ? WHERE id = ?`).run(isPrivate ? 1 : 0, id)
    return { id, private: !!isPrivate }
  }

  setSaved(profileKey, kind, key, saved) {
    this.open()
    if (!['policy', 'trial'].includes(kind)) throw new Error('不支持的收藏类型：' + kind)
    const exists = this.db.prepare('SELECT 1 FROM subjects WHERE profile_key = ?').get(profileKey)
    if (!exists) throw new Error('档案不存在')
    if (saved) {
      this.db.prepare(`INSERT INTO saved (profile_key, kind, saved_key, state, saved_on)
        VALUES (?,?,?,?,date('now')) ON CONFLICT(profile_key, kind, saved_key) DO NOTHING`).run(profileKey, kind, key, '收藏')
    } else {
      this.db.prepare('DELETE FROM saved WHERE profile_key = ? AND kind = ? AND saved_key = ?').run(profileKey, kind, key)
    }
    return { profileKey, kind, key, saved: !!saved }
  }

  switchRoot(dir) {
    const checked = validateDataDir(dir)
    if (!checked.ok) throw new Error(checked.reason)
    const oldRoot = this.root
    try {
      writeFileSync(join(this.configuredRoot, ROOT_POINTER), JSON.stringify({ dir: checked.dir, updatedAt: new Date().toISOString() }, null, 2))
    } catch (error) {
      throw new Error('无法写入资料目录指针：' + error.message)
    }
    this.close()
    this.root = checked.dir
    this.dbFile = join(this.root, DB_FILE)
    this.open()
    return { dir: this.root, previous: oldRoot }
  }

  /** 临床试验快照。双形态：包内 research/ → 包外开发布局。 */
  #snapshotPaths() {
    return [
      join(HERE, '..', 'research', 'cancer-policy'),
      join(PACKAGE_ROOT, 'research', 'cancer-policy'),
    ]
  }

  readTrials() {
    const demo = (() => { try { return loadDemoData().trials } catch { return { fictional: [], realSample: [], snapshotMeta: {} } } })()
    for (const dir of this.#snapshotPaths()) {
      const dbPath = join(dir, 'cancer-policy_trials_2026.sqlite')
      const manifestPath = join(dir, 'manifest.json')
      if (!existsSync(dbPath)) continue
      try {
        const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {}
        const rdb = new DatabaseSync(dbPath, { readOnly: true })
        const rows = rdb.prepare('SELECT * FROM trials ORDER BY rowid LIMIT 200').all()
        rdb.close()
        const realSample = rows.map((r) => ({
          recordId: r.record_id, title: r.title, studyType: r.study_type,
          sponsor: r.sponsors ? safeJson(r.sponsors)[0] || '' : '',
          registryNumbers: safeJson(r.registry_numbers),
          sourceUrl: r.source_url, statusNote: r.status_note || '登记状态，未核实',
          snapshotDate: r.snapshot_date || manifest.snapshotDate || '',
          cancerScope: safeJson(r.cancer_scope),
          fictional: false,
        }))
        return {
          fictional: demo.fictional || [],
          realSample,
          snapshotMeta: {
            snapshotDate: manifest.snapshotDate || realSample[0]?.snapshotDate || '',
            total: manifest.recordCount ?? rows.length,
            relevant: manifest.relevant ?? null,
            channels: manifest.channels || manifest.sourceStatusRows || [],
            note: `快照 ${manifest.recordCount ?? rows.length} 条 · 相关 ${manifest.relevant ?? '未计算'} 条 · 登记状态未核实`,
          },
        }
      } catch (error) {
        return { fictional: demo.fictional || [], realSample: [], snapshotMeta: { ...(demo.snapshotMeta || {}), note: '快照读取失败：' + error.message } }
      }
    }
    return { ...demo, snapshotMeta: demo.snapshotMeta || {} }
  }

  trialMatch(keyword) {
    const kw = String(keyword || '').trim()
    for (const dir of this.#snapshotPaths()) {
      const dbPath = join(dir, 'cancer-policy_trials_2026.sqlite')
      if (!existsSync(dbPath)) continue
      const rdb = new DatabaseSync(dbPath, { readOnly: true })
      const total = rdb.prepare('SELECT COUNT(*) c FROM trials').get().c
      const rows = kw
        ? rdb.prepare('SELECT * FROM trials WHERE title LIKE ? ORDER BY rowid LIMIT 50').all('%' + kw + '%')
        : rdb.prepare('SELECT * FROM trials ORDER BY rowid LIMIT 50').all()
      rdb.close()
      return {
        available: true, total, snapshotDate: rows[0]?.snapshot_date || null,
        honestyNote: '登记状态未核实；登记不等于有效、安全或可入组；快照会过期。',
        records: rows.map((r) => ({
          recordId: r.record_id, title: r.title, studyType: r.study_type,
          sponsors: safeJson(r.sponsors), registryNumbers: safeJson(r.registry_numbers),
          sourceUrl: r.source_url, statusNote: r.status_note, snapshotDate: r.snapshot_date,
        })),
      }
    }
    return { available: false, reason: 'research/cancer-policy 快照不可用（M4 未采集或未随包发出）', records: [] }
  }
}

function safeJson(text) {
  if (!text) return []
  try { const v = JSON.parse(text); return Array.isArray(v) ? v : [v] } catch { return [] }
}

export { hasDemoData, loadDemoData, readBootstrap, openStore, closeStore, migrate }
