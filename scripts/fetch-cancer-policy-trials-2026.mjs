#!/usr/bin/env node
/**
 * 采集跨癌种临床试验快照（政策工作台用）。
 * 唯一入口：unified-trial-mcp（MCP stdio），不自己拼 URL。
 *
 * 用法：
 *   node scripts/fetch-cancer-policy-trials-2026.mjs --dry-run
 *   node scripts/fetch-cancer-policy-trials-2026.mjs
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const UTS_CLI = process.env.UNIFIED_TRIAL_CLI ?? '/Users/qinxiaoqiang/Downloads/unified_search_trials/dist/src/cli/main.js'
const OUT_DIR = join(ROOT, 'research', 'cancer-policy')
const DRY = process.argv.includes('--dry-run')
const SNAPSHOT_DATE = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

const QUERIES = [
  { keyword: '胰腺癌', note: '小胰宝主病种；离线包覆盖' },
  { keyword: '肺癌', note: '常见实体瘤' },
  { keyword: '乳腺癌', note: '常见实体瘤' },
  { keyword: '结直肠癌', note: '常见实体瘤' },
  { keyword: '儿童肿瘤', note: '儿童专项基金场景' },
  { keyword: '神经母细胞瘤', note: '儿童罕见肿瘤' },
]
const PER_SOURCE_LIMIT = 100

class McpClient {
  constructor() {
    this.nextId = 1
    this.pending = new Map()
    this.buf = ''
    this.child = spawn(process.execPath, [UTS_CLI, 'serve'], { stdio: ['pipe', 'pipe', 'pipe'] })
    this.child.stdout.setEncoding('utf8')
    this.child.stdout.on('data', (c) => this.#onChunk(c))
    this.child.stderr.setEncoding('utf8')
    this.child.stderr.on('data', (c) => process.stderr.write(c.length > 500 ? c.slice(0, 500) + '…\n' : c))
  }
  #onChunk(chunk) {
    this.buf += chunk
    let idx
    while ((idx = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, idx).trim()
      this.buf = this.buf.slice(idx + 1)
      if (!line) continue
      try {
        const msg = JSON.parse(line)
        if (msg.id !== undefined && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id)
          this.pending.delete(msg.id)
          if (msg.error) reject(new Error(`${msg.error.code} ${msg.error.message}`))
          else resolve(msg.result)
        }
      } catch { /* banner 行忽略 */ }
    }
  }
  send(obj) { this.child.stdin.write(JSON.stringify(obj) + '\n') }
  request(method, params, timeoutMs = 180000) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`MCP timeout: ${method}`)) }, timeoutMs)
      this.pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v) }, reject: (e) => { clearTimeout(timer); reject(e) } })
      this.send({ jsonrpc: '2.0', id, method, params })
    })
  }
  notify(method, params) { this.send({ jsonrpc: '2.0', method, params }) }
  async init() {
    await this.request('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'cancer-policy-fetch', version: '0.1.0' } }, 30000)
    this.notify('notifications/initialized', {})
  }
  callTool(name, args) {
    return this.request('tools/call', { name, arguments: args }).then((r) => JSON.parse((r.content ?? []).map((c) => c.text ?? '').join('\n') || '{}'))
  }
  close() { try { this.child.stdin.end() } catch { /* closed */ } this.child.kill('SIGTERM') }
}

function registryKeys(rec) {
  const keys = []
  for (const rn of rec.registryNumbers ?? []) {
    const v = rn?.value?.trim?.()
    if (v) keys.push(`${rn.registry}:${v}`.toUpperCase())
  }
  return keys.filter((v, i, a) => a.indexOf(v) === i)
}
const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')

function relevantOf(title, queries) {
  const t = String(title || '')
  return queries.some((q) => t.includes(q))
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true })
  const cli = new McpClient()
  await cli.init()
  const statusSnapshot = await cli.callTool('get_source_status', {})
  if (DRY) {
    console.log('[dry-run] 计划：', JSON.stringify({ UTS_CLI, QUERIES, PER_SOURCE_LIMIT, SNAPSHOT_DATE }))
    console.log('[dry-run] 来源状态：', JSON.stringify((statusSnapshot.sources ?? statusSnapshot), null, 2).slice(0, 4000))
    cli.close()
    return
  }

  const allRecords = new Map()
  const perQuery = []
  for (const q of QUERIES) {
    process.stdout.write(`检索 "${q.keyword}" … `)
    let res
    try {
      res = await cli.callTool('search_trials', { keyword: q.keyword, limit: PER_SOURCE_LIMIT })
    } catch (e) {
      perQuery.push({ query: q.keyword, error: String(e.message).slice(0, 200), statuses: [] })
      console.log('失败：' + e.message)
      continue
    }
    perQuery.push({
      query: q.keyword,
      statuses: (res.statuses ?? []).map((s) => ({ sourceId: s.sourceId ?? null, state: s.state ?? null, reasonCode: s.reasonCode ?? null, explanation: s.explanation ?? null })),
      coverage: res.coverage ?? null,
      completeness: res.completeness ?? null,
      totalRecords: res.totalRecords ?? null,
    })
    for (const r of res.records ?? []) {
      if (!r.recordId) continue
      const prev = allRecords.get(r.recordId)
      if (prev) prev.queries.push(q.keyword)
      else allRecords.set(r.recordId, { rec: r, queries: [q.keyword] })
    }
    console.log(`${(res.records ?? []).length} 条；终态 ${(res.statuses ?? []).map((s) => `${s.sourceId}:${s.state}`).join(' ')}`)
  }
  cli.close()

  const byKey = new Map()
  const entries = []
  for (const [rid, { rec, queries }] of allRecords) {
    const keys = registryKeys(rec)
    const hit = keys.map((k) => byKey.get(k)).find(Boolean)
    if (hit) {
      hit.mergedSources.push(rid)
      hit.queries = [...new Set([...hit.queries, ...queries])]
      for (const k of keys) byKey.set(k, hit)
    } else {
      const entry = { recordId: rid, mergedSources: [rid], rec, queries }
      entries.push(entry)
      for (const k of keys) byKey.set(k, entry)
    }
  }
  const merged = [...new Map(entries.map((e) => [e.recordId, e])).values()]
  merged.sort((a, b) => String(a.recordId).localeCompare(String(b.recordId)))

  const lines = merged.map(({ recordId, mergedSources, rec, queries }) => JSON.stringify({
    recordId,
    mergedSources,
    sourceId: rec.source?.id ?? recordId.split(':')[0] ?? null,
    title: rec.title ?? null,
    studyType: rec.studyType ?? null,
    sponsor: rec.sponsorOrInstitution ?? null,
    registryNumbers: rec.registryNumbers ?? null,
    dates: rec.dates ?? null,
    sourceUrl: rec.sourceUrl ?? null,
    retrievedAt: rec.provenance?.retrievedAt ?? null,
    statusNote: '登记状态，未核实',
    snapshotDate: SNAPSHOT_DATE,
    cancerScope: queries,
  }))
  const jsonlPath = join(OUT_DIR, 'trials-2026.jsonl')
  writeFileSync(jsonlPath, lines.length ? lines.join('\n') + '\n' : '')

  const dbPath = join(OUT_DIR, 'cancer-policy_trials_2026.sqlite')
  if (existsSync(dbPath)) rmSync(dbPath)
  const db = new DatabaseSync(dbPath)
  db.exec(`CREATE TABLE trials (
    record_id TEXT PRIMARY KEY,
    merged_sources TEXT NOT NULL,
    source_id TEXT NOT NULL,
    title TEXT,
    study_type TEXT,
    sponsors TEXT,
    registry_numbers TEXT,
    dates TEXT,
    source_url TEXT,
    retrieved_at TEXT,
    status_note TEXT NOT NULL DEFAULT '登记状态，未核实',
    snapshot_date TEXT NOT NULL,
    cancer_scope TEXT
  );
  CREATE INDEX idx_trials_source ON trials(source_id);
  CREATE TABLE source_statuses (
    query TEXT NOT NULL,
    source_id TEXT,
    state TEXT,
    reason_code TEXT,
    explanation TEXT,
    coverage TEXT,
    completeness TEXT,
    total_records INTEGER
  );`)
  const insTrial = db.prepare('INSERT INTO trials (record_id, merged_sources, source_id, title, study_type, sponsors, registry_numbers, dates, source_url, retrieved_at, status_note, snapshot_date, cancer_scope) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
  const insStatus = db.prepare('INSERT INTO source_statuses (query, source_id, state, reason_code, explanation, coverage, completeness, total_records) VALUES (?,?,?,?,?,?,?,?)')
  for (const l of lines) {
    const r = JSON.parse(l)
    insTrial.run(r.recordId, JSON.stringify(r.mergedSources), r.sourceId, r.title, r.studyType, r.sponsor ? JSON.stringify(r.sponsor) : null, r.registryNumbers ? JSON.stringify(r.registryNumbers) : null, r.dates ? JSON.stringify(r.dates) : null, r.sourceUrl, r.retrievedAt, r.statusNote, r.snapshotDate, JSON.stringify(r.cancerScope))
  }
  for (const qs of perQuery) {
    for (const s of qs.statuses) insStatus.run(qs.query, s.sourceId, s.state, s.reasonCode, s.explanation, qs.coverage ? JSON.stringify(qs.coverage) : null, qs.completeness ? JSON.stringify(qs.completeness) : null, qs.totalRecords ?? null)
    if (qs.error) insStatus.run(qs.query, null, 'ERROR', null, qs.error, null, null, null)
  }
  const dbCount = db.prepare('SELECT COUNT(*) AS n FROM trials').get().n
  const statusCount = db.prepare('SELECT COUNT(*) AS n FROM source_statuses').get().n
  db.close()

  const relevant = merged.filter((m) => relevantOf(m.rec.title, m.queries)).length
  const bySource = {}
  for (const m of merged) { const s = m.rec.source?.id ?? m.recordId.split(':')[0]; bySource[s] = (bySource[s] ?? 0) + 1 }

  const stateRank = { SUCCESS: 0, NO_RESULTS: 1, NEEDS_SETUP: 2, TIMEOUT: 3, FAILED: 4 }
  const channelMap = new Map()
  for (const qs of perQuery) {
    for (const s of qs.statuses) {
      const prev = channelMap.get(s.sourceId)
      const next = { id: s.sourceId, state: s.state, reasonCode: s.reasonCode, note: s.explanation || '' }
      if (!prev || (stateRank[s.state] ?? 9) > (stateRank[prev.state] ?? 9)) channelMap.set(s.sourceId, next)
    }
  }
  const channels = [...channelMap.values()].map((c) => ({ ...c, count: bySource[c.id] ?? 0 }))

  const manifest = {
    topic: 'cancer-policy',
    year: '2026',
    snapshotDate: SNAPSHOT_DATE,
    tool: `unified-trial-mcp @ ${UTS_CLI}`,
    queries: QUERIES,
    perSourceLimit: PER_SOURCE_LIMIT,
    recordCount: lines.length,
    dbCount,
    relevant,
    sourceStatusRows: statusCount,
    channels,
    honesty: {
      scope: '跨癌种抽样，不是全库扫描；检索词命中才进池，通道召回有限。',
      statusWording: '登记 ≠ 有效 ≠ 安全 ≠ 可入组；状态一律“登记状态，未核实”。',
      mergeRule: '仅同一登记号（NCT/ChiCTR/CTR 等）合并，其余并排保留来源。',
      relevantRule: 'relevant = 标题包含任一检索词的条数；不是临床相关性判定。',
    },
    files: {},
  }
  manifest.files['trials-2026.jsonl'] = { sha256: sha256(jsonlPath) }
  manifest.files['cancer-policy_trials_2026.sqlite'] = { sha256: sha256(dbPath) }
  writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2))

  if (manifest.recordCount !== lines.length || dbCount !== lines.length) {
    console.error(`一致性断言失败：manifest=${manifest.recordCount} jsonl=${lines.length} sqlite=${dbCount}`)
    process.exit(1)
  }
  console.log(`完成：${lines.length} 条（合并前 ${allRecords.size} 条）· 相关 ${relevant} 条 · bySource=${JSON.stringify(bySource)}`)
  console.log(`快照：${OUT_DIR}`)
}

main().catch((e) => { console.error(e); process.exit(1) })
