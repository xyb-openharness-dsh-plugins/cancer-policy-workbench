/* 由 scripts/build-client.mjs 从 src/client.js 生成，勿手改。 */
/* 面板参数来自 lib/layout.js，版本来自 lib/version.js（VERSION 派生）。 */
window.__ModuleLoader__.load({
  id: "@xyb-community/cancer-policy-workbench",
  factory(require) {
    const React = require('react')
    /* 注入点：与 lib/layout.js 同源，客户端不许另写一份 0.65 */
    const __PANEL_LAYOUT__ = {"customFrame":true,"businessSide":"left","businessWidth":0.65,"businessWidthMin":0.55,"businessWidthMax":0.7}
    /* 会话面板参数（默认/最小/最大/步进）同源于 lib/layout.js */
    const __AGENT_PANE__ = {"default":0.35,"min":0.25,"max":0.45,"hideable":true,"resizable":true}
    const __VERSION__ = "0.2.2"

    /* 小保宝 · 客户端外壳（A 家族 customFrame）
     *
     * 结构：语义 header → 业务 iframe → 1px splitter → 常挂载 aside。
     * 业务页在 public/（UI_ENTRY），AI 会话由宿主原生 conversation 提供；
     * 本文件只做外壳、面板宽度、目录选择、草稿桥与外链兜底。
     *
     * 不要直接改 lib/client.js：那是 npm run build:client 从本文件生成的产物。
     */
    const INJECT = ['desktopWorkbenches', 'sessions']

    const h = React.createElement

    const UI_ENTRY = '/cancer-policy/'
    const API_BASE = '/api/cancer-policy'

    const META = {
      title: '小保宝 · 肿瘤患者政策工作台',
      panelTitle: '小保宝',
      icon: '保',
      repository: 'https://github.com/xyb-openharness-dsh-plugins/cancer-policy-workbench',
      description: '面向肿瘤患者与家属的政策工作台：按癌种、参保地与家庭情况聚合医保异地就医、门诊慢特病、大病保险与医疗救助、残疾与护理补贴、基金会赠药与专项基金、医保目录药品、商业保险二次理赔，并把申请材料与进度记进本机台账。',
      audience: '肿瘤患者、家属照护者、病友志愿者',
      requirements: '本机资料目录；Node.js 22+（宿主提供）',
      author: '小 X 宝家族',
    }

    const WIDTH_KEY = 'cancer-policy.agentWidth'
    const DRAFT_KEY = 'cancer-policy.agentDraft'
    const NO_SESSION_CAPABILITY_NOTE = '宿主没有提供会话创建能力（service.newSession 不可用），AI 对话暂时打不开。'
    const FORBIDDEN_DIR = /(^\/Users\/[^/]+$|^\/home\/[^/]+$|^\/root$|^[A-Za-z]:\\Users\\[^\\]+$|(Desktop|桌面|Downloads?|下载(夹)?)$|^(\/tmp|\/private\/tmp|\/var\/tmp)(\/|$))/i

    function isForbiddenDir(dir) {
      if (!dir || typeof dir !== 'string') return true
      const p = dir.replace(/\\/g, '/').replace(/\/+$/, '')
      return FORBIDDEN_DIR.test(p) || p === '/' || /^[A-Za-z]:\/?$/.test(p)
    }

    function loadWidth() {
      try {
        const n = Number(localStorage.getItem(WIDTH_KEY))
        if (Number.isFinite(n) && n >= __AGENT_PANE__.min && n <= __AGENT_PANE__.max) return n
      } catch { /* 隐私模式 */ }
      return __AGENT_PANE__.default
    }
    function saveWidth(value) {
      try { localStorage.setItem(WIDTH_KEY, String(value)) } catch { /* 隐私模式 */ }
    }
    const round4 = (n) => Math.round(n * 10000) / 10000
    const snapWidth = (n) => Math.min(__AGENT_PANE__.max, Math.max(__AGENT_PANE__.min, n))

    function buildPanel(React, host) {
      const { useState, useEffect, useRef } = React
      const service = host?.desktopWorkbenches
      const uiWorkspace = host?.uiWorkspace

      /* ---------------- 会话归属（customFrame 下不能用 conversation prop 真值判断） ---------------- */
      function currentSession() {
        if (typeof service?.currentSession === 'function') return service.currentSession() || null
        const snapshot = host?.sessions?.list?.getSnapshot?.()
        return snapshot?.current || Object.keys(snapshot?.byId || {}).find((id) => (snapshot.byId[id]?.retainedBy?.mainView ?? 0) > 0) || null
      }
      function workbenchOwnsSession(sessionId) {
        if (!sessionId) return false
        return typeof service?.ownsSession === 'function' ? Boolean(service.ownsSession(sessionId)) : false
      }
      function ownedSession() {
        const id = currentSession()
        return workbenchOwnsSession(id) ? id : null
      }

      /* ---------------- 原生草稿：只填不发 ---------------- */
      function appendDraft(sessionId, prompt) {
        if (!sessionId || ownedSession() !== sessionId) throw new Error('会话已切换，请回到本工作台再操作')
        const scoped = host.sessions.scope?.(sessionId)
        const conversation = scoped?.get?.('conversation')
        if (!conversation) throw new Error('对话输入不可用')
        const input = conversation.input.for(scoped)
        const snapshot = input.state.getSnapshot()
        if (snapshot.occurrences?.length || (snapshot.phase && snapshot.phase !== 'plain')) {
          throw new Error('当前草稿含引用或正在提交，请先在原生会话里处理')
        }
        const current = snapshot.draft || ''
        input.setDraft(current.trim() ? `${current}\n\n${prompt}` : prompt)
      }

      let pendingDraft = null
      try {
        const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
        if (saved?.sessionId && saved?.prompt) pendingDraft = saved
      } catch { /* 隐私模式 */ }
      function rememberDraft(entry) {
        pendingDraft = entry
        try {
          if (entry) localStorage.setItem(DRAFT_KEY, JSON.stringify(entry))
          else localStorage.removeItem(DRAFT_KEY)
        } catch { /* 隐私模式 */ }
      }
      function flushDraft() {
        if (!pendingDraft) return false
        try {
          appendDraft(pendingDraft.sessionId, pendingDraft.prompt)
          rememberDraft(null)
          return true
        } catch { return false }
      }

      function onboardingPrompt() {
        return [
          `你正在协助我使用「${META.title}」。它只整理本机资料与公开政策入口，不做诊断、不给处置建议、不判断我能不能申请成功。`,
          '我的分工：你帮我按已记录的事实列缺口、把材料清单整理成待办；判断和申请由我和经办机构/基金会决定。',
          '没有记录的项请写“没有”，不要补写或推测；标了私密的内容不要复述；结论一律以经办机构/基金会最新答复为准。',
        ].join('\n')
      }

      /* ---------------- 样式 ---------------- */
      const rootStyle = { flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, background: '#f7f4ee' }
      const headerStyle = {
        display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '8px 14px',
        borderBottom: '1px solid #e5ded2', minHeight: 42,
        paddingInlineStart: 'var(--dsh-frame-leading-clearance, 12px)', background: '#fffdf8',
      }
      const brandStyle = { display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, color: '#8C3A18', whiteSpace: 'nowrap' }
      const verStyle = { fontSize: 11, color: '#756e63', background: '#f0eee9', borderRadius: 999, padding: '1px 8px' }
      const hintStyle = { flex: 1, minWidth: 160, color: '#756e63', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
      const bodyStyle = { position: 'relative', flex: 1, display: 'flex', minHeight: 0, minWidth: 0, overflow: 'hidden' }
      const businessStyle = { flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }
      const frameStyle = { flex: '1 1 auto', width: '100%', minHeight: 0, border: 0, display: 'block', background: '#f7f4ee' }
      const paneStyle = {
        position: 'relative', flex: '0 0 auto', display: 'flex', flexDirection: 'column',
        minHeight: 0, overflow: 'hidden', background: '#fff', borderLeft: '1px solid #e5ded2',
      }
      const drawerStyle = { position: 'absolute', inset: '0 0 0 auto', borderLeft: '1px solid #e5ded2', boxShadow: '-8px 0 24px rgba(0,0,0,.14)' }
      const splitterStyle = { position: 'absolute', top: 0, bottom: 0, width: 1, marginRight: -0.5, zIndex: 2, background: '#e5ded2', cursor: 'col-resize', touchAction: 'none' }
      const splitterHoverStyle = { ...splitterStyle, background: '#b95023', boxShadow: '0 0 6px rgba(185,80,35,.55)' }
      const splitterDragStyle = { ...splitterHoverStyle, boxShadow: '0 0 10px rgba(185,80,35,.8)' }
      const splitterHitStyle = { position: 'absolute', top: 0, bottom: 0, left: -5, width: 11, background: 'transparent', cursor: 'col-resize' }
      const dragShieldStyle = { position: 'absolute', inset: 0, zIndex: 4, cursor: 'col-resize', background: 'transparent', touchAction: 'none' }
      const buttonStyle = { minHeight: 30, border: 0, borderRadius: 999, padding: '5px 12px', whiteSpace: 'nowrap', background: '#b95023', color: '#fff', font: 'inherit', fontWeight: 700, cursor: 'pointer' }
      const ghostStyle = { ...buttonStyle, background: 'transparent', color: '#8C3A18', border: '1px solid #e5ded2' }
      const padStyle = { display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'center', padding: 20, color: '#756e63', fontSize: 12.5, lineHeight: 1.75 }

      return function Panel({ conversation }) {
        const [health, setHealth] = useState(null)
        const [error, setError] = useState('')
        const [width, setWidth] = useState(loadWidth)
        const [paneOpen, setPaneOpen] = useState(true)
        const [connecting, setConnecting] = useState(false)
        const [narrow, setNarrow] = useState(false)
        const [dragging, setDragging] = useState(false)
        const [hovering, setHovering] = useState(false)
        const [note, setNote] = useState('')
        const [dir, setDir] = useState('')
        const [dirNote, setDirNote] = useState('')
        const [, setSessionRevision] = useState(0)

        const dragHostRef = useRef(null)
        const frameRef = useRef(null)
        const creatingRef = useRef(false)

        // 会话归属：宿主即使没有会话也会传隐藏 conversation 容器，不能看 prop 真值。
        const activeSession = ownedSession()
        const hasConversation = Boolean(activeSession)
        const canOpenSession = typeof service?.newSession === 'function'

        useEffect(() => {
          const controller = new AbortController()
          fetch(`${API_BASE}/api/health`, { signal: controller.signal, credentials: 'same-origin' })
            .then(async (r) => {
              if (!r.ok) throw new Error(`服务连接失败 (${r.status})`)
              const data = await r.json()
              if (!controller.signal.aborted) setHealth(data)
            })
            .catch((e) => { if (!controller.signal.aborted) setError(e.message) })
          fetch(`${API_BASE}/api/data-dir`, { credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : null))
            .then((info) => { if (info?.dir) setDir(info.dir) })
            .catch(() => { /* 读不到不编路径 */ })
          return () => controller.abort()
        }, [])

        // 订阅必须写在 Panel 组件体内、任何 return 之前：否则新建/切换后界面不刷新。
        useEffect(() => {
          const interval = setInterval(() => { if (flushDraft()) setNote('草稿已填入会话，按回车发送') }, 500)
          const unsubscribe = service?.subscribe?.(() => {
            setSessionRevision((n) => n + 1)
            setNote('')
          })
          return () => { clearInterval(interval); unsubscribe?.() }
        }, [])

        useEffect(() => {
          const node = dragHostRef.current
          if (!node || typeof ResizeObserver !== 'function') return undefined
          const observer = new ResizeObserver((entries) => {
            const w = entries[0]?.contentRect?.width ?? 0
            setNarrow(w > 0 && w < 900)
          })
          observer.observe(node)
          return () => observer.disconnect()
        }, [])

        const applyWidth = (next) => { const snapped = round4(snapWidth(next)); setWidth(snapped); saveWidth(snapped) }
        const stopDrag = () => { dragHostRef.current = null; setDragging(false) }

        useEffect(() => {
          if (!dragging) return undefined
          const onMove = (event) => {
            const rect = dragHostRef.current?.getBoundingClientRect?.()
            if (!rect?.width) return
            applyWidth((rect.right - event.clientX) / rect.width)
          }
          document.addEventListener('pointermove', onMove)
          document.addEventListener('pointerup', stopDrag)
          document.addEventListener('pointercancel', stopDrag)
          return () => {
            document.removeEventListener('pointermove', onMove)
            document.removeEventListener('pointerup', stopDrag)
            document.removeEventListener('pointercancel', stopDrag)
          }
        }, [dragging])

        const onSplitterPointerDown = (event) => {
          event.preventDefault()
          try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* 旧宿主 */ }
          dragHostRef.current = dragHostRef.current || event.currentTarget.parentElement
          setDragging(true)
        }
        const onSplitterKeyDown = (event) => {
          const delta = { ArrowLeft: 0.02, ArrowRight: -0.02 }[event.key]
          if (delta !== undefined) { event.preventDefault(); applyWidth(width + delta); return }
          if (event.key === 'Home') { event.preventDefault(); applyWidth(__AGENT_PANE__.max); return }
          if (event.key === 'End') { event.preventDefault(); applyWidth(__AGENT_PANE__.min) }
        }

        /* ---- 打开 / 复用 AI 会话（只创建一次；不自动发送） ---- */
        async function openAgent(prompt = null) {
          setNote('')
          if (!canOpenSession) { setNote(NO_SESSION_CAPABILITY_NOTE); return }
          const existing = ownedSession()
          if (existing) {
            setPaneOpen(true)
            if (prompt) {
              rememberDraft({ sessionId: existing, prompt })
              setNote(flushDraft() ? '已填入会话草稿，按回车发送' : '会话输入框还没就绪；内容已暂存')
            }
            return
          }
          if (creatingRef.current) return
          creatingRef.current = true
          setConnecting(true)
          try {
            let workspaceId
            try { workspaceId = service.defaultWorkspace?.()?.workspaceId } catch { workspaceId = undefined }
            const id = await service.newSession(workspaceId)
            if (!id) {
              setNote('已取消资料目录选择，没有创建会话。可以再次点击「AI 对话」重试。')
              return
            }
            setPaneOpen(true)
            rememberDraft({ sessionId: id, prompt: prompt || onboardingPrompt() })
            setNote(flushDraft() ? '会话已就绪：草稿已填入右侧输入框，按回车发送' : '会话已就绪；输入框就绪后草稿会自动填入')
          } catch (e) {
            setNote(`没能调起会话：${e?.message ?? e}。可以再次点击「AI 对话」重试。`)
          } finally {
            creatingRef.current = false
            setConnecting(false)
          }
        }

        function onAgentClick() {
          if (!hasConversation) { void openAgent(); return }
          setPaneOpen((open) => !open)
          setNote('')
        }

        async function deliverContext(prompt) {
          const id = ownedSession()
          if (id) {
            setPaneOpen(true)
            rememberDraft({ sessionId: id, prompt })
            setNote(flushDraft() ? '已填入会话草稿，按回车发送' : '会话输入框还没就绪；内容已暂存')
            return
          }
          await openAgent(prompt)
        }

        /* ---- 资料目录：真调宿主选择器 → 客户端口径校验 → 服务端二次校验 → 回显 ---- */
        async function pickDataDir() {
          setDirNote('')
          if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') {
            setDirNote('当前 Desktop 没有提供目录选择能力（uiWorkspace.pickDirectory 不可用），无法更换资料目录。')
            return
          }
          let picked = ''
          try { picked = await uiWorkspace.pickDirectory() } catch (e) {
            setDirNote('没能打开目录选择器：' + ((e && e.message) || e))
            return
          }
          if (!picked) { setDirNote('已取消选择目录；当前资料目录没有更改。'); return }
          if (isForbiddenDir(picked)) {
            setDirNote('这个位置不能当资料目录（主目录本身 / 桌面 / 下载根目录 / tmp）。请在里面新建一个专用文件夹再选。')
            return
          }
          try {
            const rsp = await fetch(`${API_BASE}/api/data-dir`, {
              method: 'POST', credentials: 'same-origin',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ dir: picked }),
            })
            const body = await rsp.json().catch(() => ({}))
            if (!rsp.ok) { setDirNote(body.detail || body.error || '目录切换失败'); return }
            setDir(body.dir || picked)
            setDirNote('资料目录已切换到：' + (body.dir || picked) + '（旧目录数据不会自动搬迁）')
            try { frameRef.current?.contentWindow?.postMessage({ type: 'cancer-policy:dir-changed', dir: body.dir || picked }, location.origin) } catch { /* ignore */ }
          } catch (e) {
            setDirNote('目录切换失败：' + ((e && e.message) || e))
          }
        }

        // 业务页消息：只认自己 iframe + 同源。
        const deliverRef = useRef(null)
        deliverRef.current = deliverContext
        const pickRef = useRef(null)
        pickRef.current = pickDataDir
        useEffect(() => {
          function onMessage(event) {
            const data = event.data
            if (!data || typeof data !== 'object') return
            if (frameRef.current && event.source !== frameRef.current.contentWindow) return
            if (event.origin !== window.location.origin) return
            if (data.type === 'cancer-policy:pick-dir') { void pickRef.current?.(); return }
            if (data.type === 'cancer-policy:agent-open') { void openAgent(); return }
            if (data.type === 'cancer-policy:open-external' && typeof data.url === 'string') {
              const win = window.open(data.url, '_blank', 'noopener,noreferrer')
              if (!win) setNote('外链被浏览器拦截；请复制链接到浏览器打开。')
              return
            }
            if (data.type !== 'cancer-policy:agent-draft') return
            const prompt = typeof data.prompt === 'string' ? data.prompt.trim() : ''
            if (prompt) void deliverRef.current?.(prompt.slice(0, 8000))
          }
          window.addEventListener('message', onMessage)
          return () => window.removeEventListener('message', onMessage)
        }, [])

        const agentLabel = !canOpenSession
          ? 'AI 对话暂不可用'
          : connecting ? '正在连接…'
            : !hasConversation ? 'AI 对话'
              : paneOpen ? '收起 AI 对话' : '打开 AI 对话'
        const shownNote = dirNote || note || (canOpenSession ? '' : NO_SESSION_CAPABILITY_NOTE)
        const percent = Math.round(width * 100)
        const paneVisible = paneOpen && (hasConversation || connecting)

        return h('main', { style: rootStyle },
          h('header', { style: headerStyle },
            h('span', { style: brandStyle }, META.icon, ' ', META.panelTitle),
            h('span', { style: verStyle }, __VERSION__),
            h('span', { style: hintStyle, title: shownNote || '本机数据 · 政策以经办机构为准' },
              shownNote || (dir ? `资料目录：${dir}` : '本机数据 · 政策以经办机构为准')),
            h('button', {
              type: 'button', style: ghostStyle, onClick: pickDataDir,
              'aria-label': dir ? `配置目录：当前 ${dir}` : '配置资料目录',
              title: dir ? `当前资料目录：${dir}` : '选择本机资料目录',
            }, dir ? '配置目录 · 已设' : '配置目录'),
            h('button', {
              type: 'button', style: buttonStyle, onClick: onAgentClick,
              disabled: connecting || (!hasConversation && !canOpenSession),
              'aria-label': `AI 对话：${agentLabel}`,
            }, agentLabel),
            hasConversation && paneOpen && h('button', {
              type: 'button', style: ghostStyle, onClick: () => setPaneOpen(false), 'aria-label': '收起 AI 对话面板',
            }, '×')),
          h('div', { ref: dragHostRef, style: bodyStyle },
            h('div', { style: businessStyle },
              h('iframe', {
                key: 'business',
                ref: frameRef,
                src: UI_ENTRY,
                title: META.title,
                style: frameStyle,
                allow: 'clipboard-write',
              })),
            !narrow && paneVisible && h('div', {
              role: 'separator', 'aria-orientation': 'vertical', 'aria-label': '调整 AI 对话面板宽度',
              'aria-valuemin': Math.round(__AGENT_PANE__.min * 100),
              'aria-valuemax': Math.round(__AGENT_PANE__.max * 100),
              'aria-valuenow': percent,
              tabIndex: 0,
              style: { ...(dragging ? splitterDragStyle : hovering ? splitterHoverStyle : splitterStyle), right: `${percent}%` },
              onPointerDown: onSplitterPointerDown,
              onPointerEnter: () => setHovering(true),
              onPointerLeave: () => setHovering(false),
              onKeyDown: onSplitterKeyDown,
            }, h('span', { style: splitterHitStyle, 'aria-hidden': 'true' })),
            // 原生会话始终挂载：隐藏走 display，不卸载（否则丢输入框与草稿状态）。
            h('aside', {
              style: {
                ...paneStyle,
                ...(narrow ? drawerStyle : null),
                width: narrow ? 'min(92%, 420px)' : `${percent}%`,
                display: paneVisible ? 'flex' : 'none',
              },
              'aria-label': 'AI 对话',
              'aria-hidden': paneVisible ? undefined : 'true',
            }, hasConversation && conversation ? conversation : h('div', { style: padStyle },
              h('b', null, connecting ? '正在准备 AI 对话' : 'AI 对话还没开始'),
              h('span', null, connecting ? '宿主正在恢复会话或等待你选择资料目录。' : '点顶栏「AI 对话」创建或打开本工作台的原生会话。'),
              h('span', null, '没有会话也不影响查政策与记台账。'))),
            dragging && !narrow && h('div', { 'aria-hidden': 'true', style: dragShieldStyle })),
          error ? h('div', { style: { padding: '4px 12px', color: '#a33a2c', fontSize: 12 } }, error) : null)
      }
    }

    function apply(ctx) {
      const Panel = buildPanel(React, ctx)
      ctx.effect(() => ctx.desktopWorkbenches.register({
        title: META.title,
        panelTitle: META.panelTitle,
        icon: META.icon,
        repository: META.repository,
        description: META.description,
        audience: META.audience,
        requirements: META.requirements,
        initialization: 'empty',
        embedded: true,
        version: __VERSION__,
        author: META.author,
        layout: { businessSide: __PANEL_LAYOUT__.businessSide, businessWidth: __PANEL_LAYOUT__.businessWidth },
        customFrame: __PANEL_LAYOUT__.customFrame,
      }, Panel))
    }


    return { apply, inject: INJECT }
  }
})
