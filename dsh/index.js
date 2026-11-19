/**
 * 包入口：DSH 插件服务端。宿主加载本文件，需要 name / inject / Config / apply。
 * config 是 apply 的第二个参数（不是 ctx.config：Cordis 服务访问守卫要求 inject 'config'，
 * 而 config 本来不走服务通道；2026-10-25 装机实测踩过）。
 */
import Schema from '@deepseek-ai/schemastery'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Workbench } from './workbench.js'
import { createHandler } from './server.js'
import { createServices } from './services.js'
import { PUBLIC_DIR } from './paths.js'
import { PLUGIN_ID, API_PREFIX, HOME_DIR, DB_FILE, UI_ENTRY } from '../lib/identity.js'
import { version, displayVersion } from '../lib/version.js'

export { Workbench, validateDataDir } from './workbench.js'
export { createHandler, resolveStatic, injectTokens } from './server.js'
export { createServices } from './services.js'
export { readBootstrap } from './readmodels.js'
export { openStore, closeStore, migrate } from './store.js'
export { seedDemoData, loadDemoData } from './demo.js'
export { PLUGIN_ID, API_PREFIX, HOME_DIR, DB_FILE, UI_ENTRY } from '../lib/identity.js'
export { PANEL, AGENT_PANE, assertPanelConfig } from '../lib/layout.js'

export const name = PLUGIN_ID
export const inject = ['webServer', 'connection']

export const API_BASE_HOSTED = `/api/${API_PREFIX}`

export function createHostHandler(ctx, workbench) {
  const inner = createHandler({ apiBase: API_BASE_HOSTED, publicDir: PUBLIC_DIR, services: createServices(workbench) })
  return (req, res) => {
    if (ctx) {
      const send = (status, body) => {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify(body))
      }
      if (typeof ctx.connection?.requestRejection !== 'function') return send(503, { error: 'connection authentication capability unavailable' })
      const rejection = ctx.connection.requestRejection(req)
      if (rejection !== undefined) return send(rejection, { error: 'Authentication required' })
    }
    return inner(req, res)
  }
}

export function apply(ctx, config = {}) {
  if (!ctx.webServer?.register) throw new Error('Desktop webServer.register is unavailable')
  const root = config?.root
  if (typeof root !== 'string' || root.trim() === '') {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact', path: `${API_BASE_HOSTED}/api/health`,
      handler(req, res) {
        res.writeHead(503, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ error: 'root 未配置', detail: "cordis.patch.yml 需要 config.root: !!js dshHomePath('cancer-policy')" }))
      },
    }), 'cancer-policy health (unconfigured)')
    return
  }
  const workbench = new Workbench({ root })
  workbench.open()
  ctx.effect(() => workbench.close(), 'cancer-policy store close')
  const handler = createHostHandler(ctx, workbench)
  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: API_BASE_HOSTED, handler }), 'cancer-policy api')
  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: '/' + API_PREFIX, handler }), 'cancer-policy ui')
}

export function uiReady() {
  return existsSync(join(PUBLIC_DIR, 'index.html'))
}

export const Config = Schema.object({
  root: Schema.string().required(),
})
