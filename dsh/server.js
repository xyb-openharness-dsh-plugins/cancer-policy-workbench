/**
 * HTTP 层：API + 静态资源 + 路径穿越拦截。
 * 边界：API 前缀由调用方给（宿主 `/api/cancer-policy`，独立启动空串）；
 * 静态只从 public/ 出；错误一律 JSON 或纯文本，不裸 throw 白屏。
 */
import { readFileSync, existsSync, realpathSync, statSync } from 'node:fs'
import { extname, join, normalize, relative, resolve, sep } from 'node:path'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
}

export function resolveStatic(root, urlPath) {
  const clean = decodeURIComponent(String(urlPath).split('?')[0].split('#')[0])
  if (clean.includes('\0')) return null
  const rel = normalize(clean).replace(/^([/\\])+/, '')
  if (rel.split(/[/\\]/).includes('..')) return null
  const abs = resolve(root, rel === '' ? 'index.html' : rel)
  const rootReal = realpathSync(root)
  let absReal
  try { absReal = realpathSync(abs) } catch { return null }
  const r = relative(rootReal, absReal)
  if (r === '' || r.startsWith('..' + sep) || r === '..' || r.startsWith(sep)) return null
  try { if (!statSync(absReal).isFile()) return null } catch { return null }
  return absReal
}

export function contentType(file) {
  return MIME[extname(file).toLowerCase()] || 'application/octet-stream'
}

export function injectTokens(text, { apiBase = '', version = '', displayVersion = '', buildDate = '' } = {}) {
  return text
    .replace(/__VERSION_DISPLAY__/g, displayVersion)
    .replace(/__VERSION__/g, version)
    .replace(/__BUILD_DATE__/g, buildDate)
}

const UI_MOUNTS = ['/cancer-policy', '/api/cancer-policy']

function stripMount(pathname) {
  for (const m of UI_MOUNTS) {
    if (pathname === m) return '/'
    if (pathname.startsWith(m + '/')) return pathname.slice(m.length)
  }
  return pathname
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolvePromise, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) { reject(new Error('请求体超过 64KB')); req.destroy(); return }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      if (!text.trim()) return resolvePromise({})
      try { resolvePromise(JSON.parse(text)) } catch { reject(new Error('JSON 解析失败')) }
    })
    req.on('error', reject)
  })
}

export function createHandler({ apiBase = '', publicDir, services }) {
  const sendJson = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const apiPrefix = apiBase === '' ? '/api' : apiBase + '/api'

  return async function handle(req, res) {
    let url
    try { url = new URL(req.url, 'http://localhost') } catch { return sendJson(res, 400, { error: 'Bad request' }) }
    const pathname = url.pathname

    /* ---------- API ---------- */
    if (pathname === apiPrefix + '/health' || pathname === apiPrefix + '/bootstrap' || pathname === apiPrefix + '/data-dir') {
      if (req.method === 'GET') {
        try {
          if (pathname.endsWith('/health')) return sendJson(res, 200, { ok: true, version: services.version, apiVersion: 'v1', capabilities: services.capabilities })
          if (pathname.endsWith('/data-dir')) return sendJson(res, 200, { dir: services.dataDir() })
          return sendJson(res, 200, services.bootstrap())
        } catch (error) {
          return sendJson(res, 500, { error: 'bootstrap failed', detail: String(error.message || error) })
        }
      }
      if (req.method === 'POST' && pathname.endsWith('/data-dir')) {
        try {
          const body = await readBody(req)
          return sendJson(res, 200, services.switchDataDir(body.dir))
        } catch (error) {
          return sendJson(res, 400, { error: 'data-dir failed', detail: String(error.message || error) })
        }
      }
      return sendJson(res, 405, { error: 'Method not allowed' })
    }

    if (pathname === apiPrefix + '/trials' && req.method === 'GET') {
      try {
        return sendJson(res, 200, services.trialMatch(url.searchParams.get('keyword') || ''))
      } catch (error) {
        return sendJson(res, 500, { error: 'trials failed', detail: String(error.message || error) })
      }
    }

    if (pathname === apiPrefix + '/subjects' && req.method === 'POST') {
      try {
        const body = await readBody(req)
        return sendJson(res, 200, services.createProfile(body))
      } catch (error) {
        return sendJson(res, 400, { error: 'create profile failed', detail: String(error.message || error) })
      }
    }

    let m
    if ((m = pathname.match(new RegExp('^' + apiPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/subjects/([^/]+)/facts$'))) && req.method === 'POST') {
      try {
        const body = await readBody(req)
        return sendJson(res, 200, services.updateFacts(decodeURIComponent(m[1]), body.facts || {}))
      } catch (error) { return sendJson(res, 400, { error: 'update facts failed', detail: String(error.message || error) }) }
    }
    if ((m = pathname.match(new RegExp('^' + apiPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/subjects/([^/]+)/entries$'))) && req.method === 'POST') {
      try {
        const body = await readBody(req)
        return sendJson(res, 200, services.addEntry(decodeURIComponent(m[1]), body.kind, body))
      } catch (error) { return sendJson(res, 400, { error: 'add entry failed', detail: String(error.message || error) }) }
    }
    if ((m = pathname.match(new RegExp('^' + apiPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/subjects/([^/]+)/applications$'))) && req.method === 'POST') {
      try {
        const body = await readBody(req)
        return sendJson(res, 200, services.addApplication(decodeURIComponent(m[1]), body))
      } catch (error) { return sendJson(res, 400, { error: 'add application failed', detail: String(error.message || error) }) }
    }
    if ((m = pathname.match(new RegExp('^' + apiPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/applications/([^/]+)$'))) && req.method === 'POST') {
      try {
        const body = await readBody(req)
        return sendJson(res, 200, services.updateApplication(decodeURIComponent(m[1]), body))
      } catch (error) { return sendJson(res, 400, { error: 'update application failed', detail: String(error.message || error) }) }
    }
    if (pathname === apiPrefix + '/privacy' && req.method === 'POST') {
      try {
        const body = await readBody(req)
        return sendJson(res, 200, services.setPrivacy(body.profileKey, body.kind, body.id, !!body.private))
      } catch (error) { return sendJson(res, 400, { error: 'privacy failed', detail: String(error.message || error) }) }
    }
    if (pathname === apiPrefix + '/saved' && req.method === 'POST') {
      try {
        const body = await readBody(req)
        return sendJson(res, 200, services.setSaved(body.profileKey, body.kind, body.key, !!body.saved))
      } catch (error) { return sendJson(res, 400, { error: 'saved failed', detail: String(error.message || error) }) }
    }

    if (pathname.startsWith(apiPrefix + '/')) return sendJson(res, 404, { error: 'Unknown API route' })

    /* ---------- 静态 ---------- */
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed' })
    if (!publicDir || !existsSync(publicDir)) { res.writeHead(500); return res.end('public dir missing') }
    const staticPath = apiBase === '' ? pathname : stripMount(pathname)
    const file = resolveStatic(publicDir, staticPath === '/' ? '/index.html' : staticPath)
    const inject = (text) => injectTokens(text, { apiBase, version: services.version, displayVersion: services.displayVersion, buildDate: services.buildDate })
    if (!file) {
      const index = resolveStatic(publicDir, '/index.html')
      if (!index) { res.writeHead(404); return res.end('Not found') }
      res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' })
      return res.end(inject(readFileSync(index, 'utf8')))
    }
    res.writeHead(200, { 'content-type': contentType(file), 'cache-control': 'no-store' })
    if (req.method === 'HEAD') return res.end()
    const raw = readFileSync(file, 'utf8')
    const injectJs = (text) => text.replace(/__API_BASE__/g, apiBase)
    res.end(/\.html$/.test(file) ? inject(raw) : /\.(?:js|mjs)$/.test(file) ? injectJs(raw) : raw)
  }
}

export function serveStandalone({ port, host = '127.0.0.1', handler }) {
  return import('node:http').then(({ createServer }) => new Promise((resolvePromise) => {
    const server = createServer(handler)
    server.listen(port, host, () => resolvePromise(server))
  }))
}
