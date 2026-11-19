#!/usr/bin/env node
/**
 * check-inject.mjs — 客户端 INJECT 服务声明断言
 *
 * 来源：2026-11-20 cancer-policy-workbench 装机实测。INJECT 只声明 desktopWorkbenches，
 * Panel 渲染时 currentSession() 回退路径读 ctx.sessions —— Cordis 守卫对未声明服务直接抛错，
 * 表现为 "web boot: 1 entry did not activate"（且无插件名归属行，难以定位）。
 * 家族基线：INJECT = ['desktopWorkbenches', 'sessions']（cervical/takayasu/cidp 一致）。 // leftover-allow：家族基线沿革引用仓名，非底本残留
 *
 * 用法：
 *   node scripts/check-inject.mjs [项目根]
 *   node scripts/check-inject.mjs --self-test
 * 退出码：0 通过 / 1 失败 / 2 环境（self-test 失败）
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const SELF_TEST = process.argv.includes('--self-test')
const ROOT = resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '.')

export function audit({ inject, usesSessions, usesUiWorkspace }) {
  const fails = []
  const oks = []
  const set = new Set(inject || [])
  if (!set.has('desktopWorkbenches')) fails.push('INJECT 缺 desktopWorkbenches（register 无法调用）')
  if (usesSessions && !set.has('sessions')) fails.push('客户端读了 ctx.sessions / host.sessions，但 INJECT 未声明 sessions（Cordis 守卫会在激活期抛错）')
  if (set.has('sessions')) oks.push('INJECT 已声明 sessions')
  if (usesUiWorkspace && !set.has('uiWorkspace')) oks.push('uiWorkspace 为懒访问（未声明，仅在交互回调读取）——请在真机点一次「配置目录」验证')
  if (!fails.length) oks.push('INJECT 服务声明与用法一致')
  return { fails, oks }
}

function extract(src) {
  const injectMatch = src.match(/INJECT\s*=\s*\[([^\]]*)\]/)
  const inject = injectMatch ? [...injectMatch[1].matchAll(/['"]([a-zA-Z0-9-]+)['"]/g)].map((m) => m[1]) : []
  const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => (/^\s*(\/\/|\*)/.test(l) ? '' : l)).join('\n')
  const usesSessions = /(?:host|ctx|bridge)(\?\.)?\.?sessions\b/.test(stripped) || /sessions\.scope\b/.test(stripped)
  const usesUiWorkspace = /(?:host|ctx|bridge)(\?\.)?\.?uiWorkspace\b/.test(stripped)
  return { inject, usesSessions, usesUiWorkspace }
}

const GOOD = "export const INJECT = ['desktopWorkbenches', 'sessions']\nconst s = bridge.sessions.scope(1)"
const BAD = "export const INJECT = ['desktopWorkbenches']\nconst s = ctx.sessions.list"

if (SELF_TEST) {
  const good = audit(extract(GOOD))
  const bad = audit(extract(BAD))
  const ok = good.fails.length === 0 && bad.fails.some((f) => f.includes('sessions'))
  console.log(`${ok ? 'PASS' : 'FAIL'}  self-test：正例通过，反例抓到未声明 sessions`)
  if (!ok) console.log(JSON.stringify({ good, bad }, null, 2))
  process.exit(ok ? 0 : 2)
}

const clientPath = (() => {
  if (existsSync(join(ROOT, 'src/client.js'))) return join(ROOT, 'src/client.js')
  if (existsSync(join(ROOT, 'lib/client.js'))) return join(ROOT, 'lib/client.js')
  const pd = join(ROOT, 'prototypes')
  return null
})()

if (!clientPath) {
  console.log(JSON.stringify({ pass: true, skipped: true, reason: '没有 src/client.js / lib/client.js（骨架阶段），本检查暂不启用。' }, null, 2))
  process.exit(0)
}

const src = readFileSync(clientPath, 'utf8')
const result = audit(extract(src))
for (const o of result.oks) console.log(`✓ ${o}`)
for (const f of result.fails) console.error(`✗ ${f}`)
if (result.fails.length) {
  console.error(`\n✗ INJECT 服务声明不一致：${clientPath.replace(ROOT + '/', '')}`)
  process.exit(1)
}
console.log(`\n✓ INJECT 服务声明检查通过（${clientPath.replace(ROOT + '/', '')}）`)
