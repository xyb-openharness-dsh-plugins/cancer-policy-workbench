#!/usr/bin/env node
/**
 * 独立启动（与宿主形态共用同一份 handler）：
 *   npm start -- --root ~/Documents/小保宝资料 --port 7799
 * 不传 root 时用 ~/Documents/小保宝资料（仅本地调试；宿主里 root 由 cordis.patch.yml 提供）。
 */
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Workbench } from '../dsh/workbench.js'
import { createHandler } from '../dsh/server.js'
import { createServices } from '../dsh/services.js'
import { PUBLIC_DIR } from '../dsh/paths.js'
import { DEV_PORT } from '../lib/identity.js'

const args = process.argv.slice(2)
const getArg = (name, fallback) => {
  const i = args.indexOf('--' + name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const port = Number(getArg('port', DEV_PORT))
const root = getArg('root', join(homedir(), 'Documents', '小保宝资料'))
const host = getArg('host', '127.0.0.1')

mkdirSync(root, { recursive: true })
const workbench = new Workbench({ root })
workbench.open()
const handler = createHandler({ apiBase: '', publicDir: PUBLIC_DIR, services: createServices(workbench) })
const { createServer } = await import('node:http')
createServer(handler).listen(port, host, () => {
  console.log(`小保宝 dev server: http://${host}:${port}/`)
  console.log(`资料目录: ${workbench.dataDir}`)
  console.log(`健康检查: http://${host}:${port}/api/health`)
})
