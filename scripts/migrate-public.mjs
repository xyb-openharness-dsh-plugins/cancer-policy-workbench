#!/usr/bin/env node
/**
 * public/ 定点移植：复制原型 → 只替换白名单几处，不手抄。
 * 原型是唯一视觉基准；开发版与原型逐字符相同，除：
 *   1. <title> 加 noindex；
 *   2. 原型声明条改成开发版措辞（不再说“刷新重置/未接入”）；
 *   3. 其余文件逐字节复制。
 * 用法：node scripts/migrate-public.mjs [--check]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const SRC = join(ROOT, 'prototypes/v0.2')
const OUT = join(ROOT, 'public')
const CHECK = process.argv.includes('--check')
const FILES = ['index.html', 'app.js', 'style.css', 'demo-data.js', 'primer-data.js', 'primer.js', 'primer.css']

const TITLE_OLD = '<title>小保宝 · 肿瘤患者政策工作台</title>'
const TITLE_NEW = '<title>小保宝 · 肿瘤患者政策工作台</title>\n<meta name="robots" content="noindex,nofollow">'
const BAR_OLD = '<span><b>交互原型 v__VERSION_DISPLAY__</b> · 政策为公开信息整理，不是官方认定</span>\n  <span id="proto-mode">刷新重置 · 演示档案为合成示例</span>'
const BAR_NEW = '<span><b>开发版 v__VERSION_DISPLAY__</b> · 本机数据 · 不上传 · 政策为公开信息整理</span>\n  <span id="proto-mode">写入本机 sqlite · AI 面板由宿主提供</span>'

function migrateIndex(s) {
  return s.replace(TITLE_OLD, TITLE_NEW).replace(BAR_OLD, BAR_NEW)
}

function expected(name) {
  const src = readFileSync(join(SRC, name), 'utf8')
  return name === 'index.html' ? migrateIndex(src) : src
}

function check() {
  const problems = []
  for (const f of FILES) {
    let current = ''
    try { current = readFileSync(join(OUT, f), 'utf8') } catch { problems.push(`public/${f} 缺失（跑 npm run build:public）`); continue }
    if (current !== expected(f)) problems.push(`public/${f} 与原型定点移植产物不一致（跑 npm run build:public 后复核 diff）`)
  }
  if (problems.length) { console.error('✗ public/ 与 prototypes/v0.2 定点移植不一致：\n  ' + problems.join('\n  ')); process.exit(1) }
  console.log('✓ public/ 七件与 prototypes/v0.2 定点移植一致（仅 index.html 白名单替换，其余逐字节相同）')
}

function build() {
  mkdirSync(OUT, { recursive: true })
  for (const f of FILES) writeFileSync(join(OUT, f), expected(f))
  console.log(`✓ public/ 已从 prototypes/v0.2 定点移植（${FILES.length} 件）`)
}

if (CHECK) check()
else build()
