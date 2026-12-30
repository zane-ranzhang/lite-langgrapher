import { Workspace, useWorkspace, type Snapshot } from './Workspace.tsx'
import { handleRemovedTargets, redirect } from './controls.ts'
import { VariablesPanel } from './StatePanel.tsx'
import { saveVariable } from './state.ts'
import { t, useLocale, setLocale } from './i18n.ts'
import { useMemo, useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  ReactFlowProvider,
  MiniMap,
  useReactFlow,
  applyNodeChanges,
  applyEdgeChanges,
  ConnectionLineType,
  ConnectionMode,
  type XYPosition,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type Viewport,
} from '@xyflow/react'
import {
  ListTree,
  Variable as VariableIcon,
  History,
  ExternalLink,
  ChevronDown,
  Languages,
  CheckCheck,
  CircleCheck,
  Download,
  Undo2,
  Redo2,
  LayoutGrid,
  Hand,
  MousePointer2,
  Maximize,
  Minus,
  Plus,
  PanelLeftOpen,
  Map as MapIcon,
  FilePlus2,
  FileDown,
  FolderOpen,
  Pencil,
  Network,
  CircleHelp,
  Workflow,
  Check,
  TriangleAlert,
  Scan,
} from 'lucide-react'
import {
  legacyJSON,
  catalog,
  agentsOf,
  isAgent,
  sameScope,
  dispatchMode,
  editLink,
  editBlock,
  syncAgents,
  detachAgent,
  toggleFold,
  size,
  layout,
  title,
  terminal,
  link,
  block,
  uid,
  parseProject,
  serialize,
  freePosition,
  insertOnLink,
  type Kind,
  type Project,
  type Block,
  type Link,
  type Step,
} from './model.ts'
import { snapMoves, translateChildren, type Guides } from './snap.ts'
import { canvasView, AlignmentLines, bounds, edgeTypes, nodeTypes } from './Diagram.tsx'
import { download } from './generate.ts'
import { useProject } from './history.ts'
import {
  CheckDialog,
  AgentDialog,
  ExportDialog,
  formats,
  Guide,
  IconButton,
  Inspector,
  Library,
  Logo,
  Modal,
  Templates,
  type ExportType,
} from './Panels.tsx'
import '@xyflow/react/dist/style.css'
import './style.css'

type Dialog =
  'variables' | 'previous' | 'agent' | 'templates' | 'guide' | 'check' | 'new' | 'rename' | ExportType
const narrow = () => window.innerWidth < 800
const minZoom = 0.03
const edgeAt = (target: EventTarget) =>
  (target as Element).closest<HTMLElement>('.react-flow__edge,.edge-caption')?.dataset.id

function App({ initial }: { initial?: Snapshot }) {
  const locale = useLocale()
  useEffect(() => {
    document.documentElement.lang = locale
    document.title = 'Lite LangGrapher · ' + t('智能体流程设计')
  }, [locale])
  const {
    graph,
    change: apply,
    step,
    saved: offlineSaved,
    canUndo,
    canRedo,
    refreshLanguage,
  } = useProject(initial?.graph)
  const workspace = useWorkspace(initial, graph)
  const saved = initial ? !workspace.error : offlineSaved
  const change = useCallback<typeof apply>(
    (edit, group, transient) => {
      if (!workspace.locked || transient) apply(edit, group, transient)
    },
    [apply, workspace.locked],
  )
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [menu, setMenu] = useState<'project' | 'export' | 'language' | null>(null)
  const [name, setName] = useState('')
  const [active, setActive] = useState<string | null>(null)
  const [showLibrary, setShowLibrary] = useState(() => !narrow())
  const [showMap, setShowMap] = useState(() => window.innerWidth >= 1000)
  const [pan, setPan] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [message, setMessage] = useState('')
  const [hoverLink, setHoverLink] = useState<string>()
  const restoreView = useRef<Viewport | null>(null)
  const toastTimer = useRef(0)
  const board = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const flow = useReactFlow<Block, Link>()
  const drag = useRef(0)
  const [guides, setGuides] = useState<Guides>({})
  const locked = useRef<Guides>({})
  const frames = agentsOf(graph)
  const selectedCount = graph.nodes.filter((n) => n.selected && !n.hidden).length
  const activeFrame = graph.nodes.find((n) => n.id === active)
  const preferred = activeFrame && isAgent(activeFrame) ? activeFrame.id : activeFrame?.data.agentId
  const interAgent = (id?: string) => {
    const e = graph.edges.find((e) => e.id === id)
    return !!e && frames.some((n) => n.id === e.source)
  }
  const [showIO, setShowIO] = useState(false)
  const shown = useMemo(() => canvasView(graph, showIO), [graph, showIO, locale])
  const shownRef = useRef(shown)
  shownRef.current = shown
  const graphRef = useRef(graph)
  graphRef.current = graph

  function toast(message: string) {
    setMessage(message)
    clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setMessage(''), 2600)
  }

  function open(which: Dialog) {
    setMenu(null)
    if (which === 'new') setName(t('未命名流程'))
    if (which === 'rename') setName(graph.name)
    setDialog(which)
  }
  const close = () => setDialog(null)
  const fit = useCallback(
    (target = shownRef.current, duration = 250) => {
      if (!board.current) return
      restoreView.current = null
      const { width: w, height: h } = board.current.getBoundingClientRect()
      const box = bounds(target)
      const small = w < 760
      const top = w < 1140 || agentsOf(target).length ? 84 : 32
      const bottom = small ? 82 : 36
      const factor = Math.max(
        minZoom,
        Math.min(1.12, (w - (small ? 36 : 92)) / box.width, (h - top - bottom) / box.height),
      )
      const z = target.nodes.length ? (Math.abs(factor - 1) < 0.025 ? 1 : Math.floor(factor * 100) / 100) : 1
      flow.setViewport(
        {
          x: w / 2 - (box.x + box.width / 2) * z,
          y: (h + top - bottom) / 2 - (box.y + box.height / 2) * z,
          zoom: z,
        },
        { duration },
      )
    },
    [flow],
  )
  const priorView = useRef<Viewport | null>(null)
  function toggleIO() {
    restoreView.current = null
    if (!showIO) priorView.current = flow.getViewport()
    setShowIO((v) => !v)
    requestAnimationFrame(() => {
      if (showIO && priorView.current) flow.setViewport(priorView.current, { duration: 180 })
      else fit()
    })
  }
  useEffect(() => {
    const observer = new ResizeObserver(() => fit(undefined, 0))
    observer.observe(board.current!)
    return () => observer.disconnect()
  }, [fit])
  useEffect(() => {
    if (!active && restoreView.current) {
      flow.setViewport(restoreView.current, { duration: 200 })
      restoreView.current = null
    }
  }, [active, flow])
  useEffect(() => {
    const media = matchMedia('(max-width:799px)')
    const adapt = () => {
      setShowLibrary(!media.matches)
      if (media.matches) setShowMap(false)
    }
    media.addEventListener('change', adapt)
    return () => media.removeEventListener('change', adapt)
  }, [])
  useEffect(() => {
    const listener = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('[data-popup]')) setMenu(null)
    }
    window.addEventListener('pointerdown', listener, true)
    return () => window.removeEventListener('pointerdown', listener, true)
  }, [])

  function mark(id?: string) {
    change(
      (p) => ({
        ...p,
        nodes: p.nodes.map((n) => (!!n.selected === (n.id === id) ? n : { ...n, selected: n.id === id })),
        edges: p.edges.map((e) => (!!e.selected === (e.id === id) ? e : { ...e, selected: e.id === id })),
      }),
      undefined,
      true,
    )
  }
  function deselect() {
    setActive(null)
    mark()
  }
  function select(id: string) {
    if (id.startsWith('failure:')) id = id.slice(8)
    setActive(id)
    mark(id)
    if (narrow()) {
      setShowLibrary(false)
      return
    }
    const edge = graph.edges.find((e) => e.id === id)
    const node = shown.nodes.find((n) => n.id === (edge?.source ?? id))
    if (!node || !board.current) return
    const view = flow.getViewport()
    const w = board.current.clientWidth - 352,
      h = board.current.clientHeight
    const width = node.width!,
      height = isAgent(node) ? 72 : node.height!
    const x = node.position.x * view.zoom + view.x,
      y = node.position.y * view.zoom + view.y
    const dx = Math.max(16 - x, Math.min(0, w - width * view.zoom - x))
    const dy = Math.max(16 - y, Math.min(0, h - height * view.zoom - y - 16))
    if (dx || dy) {
      restoreView.current ??= view
      flow.setViewport({ ...view, x: view.x + dx, y: view.y + dy }, { duration: 200 })
    }
  }
  function history(redo: boolean) {
    if (workspace.locked || (redo ? !canRedo : !canUndo)) return
    setActive(null)
    const snapshot = step(redo)
    if (showIO) requestAnimationFrame(() => fit())
    else if (snapshot?.reframe) fit(snapshot.graph, 160)
  }
  function load(p: Project) {
    setShowIO(false)
    change(() => p, 'layout')
    setActive(null)
    setMenu(null)
    close()
    if (narrow()) setShowLibrary(false)
    requestAnimationFrame(() => fit(p))
  }
  async function readFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      load(parseProject(await f.text()))
      toast(t('已打开流程，可撤销恢复原画布'))
    } catch {
      toast(t('无法读取，请选择 Lite LangGrapher 保存的 JSON 流程文件'))
    }
  }

  function fold(id: string) {
    const updated = toggleFold(graph, id)
    change(() => updated, 'layout')
    deselect()
    requestAnimationFrame(() => fit(undefined, 230))
  }
  function detach(id: string) {
    change((p) => detachAgent(p, id), 'layout')
    deselect()
    toast(t('已解除分区并保留内部流程，可撤销恢复'))
  }
  function add(kind: Kind, point?: XYPosition, copy?: Step, dropLink?: string) {
    if (workspace.locked || kind === 'agent') return
    if (showIO && point) {
      toast(t('关闭输入输出视图后即可拖放组件'))
      return
    }
    setPan(false)
    if (showIO) requestAnimationFrame(() => fit())
    if (interAgent(dropLink)) {
      toast(t('Agent 之间的连线仅表示交接关系，请在分区内部添加步骤'))
      return
    }
    const rect = board.current!.getBoundingClientRect()
    const selected = graph.nodes.filter((n) => n.selected)
    const source =
      !point &&
      !copy &&
      kind !== 'start' &&
      selected.length === 1 &&
      !isAgent(selected[0]) &&
      selected[0].data.kind !== 'end' &&
      !graph.edges.some((e) => e.source === selected[0].id)
        ? selected[0]
        : undefined
    const frame = point
      ? frames.find(
          (n) =>
            !n.data.folded &&
            point.x >= n.position.x &&
            point.x <= n.position.x + n.width! &&
            point.y >= n.position.y &&
            point.y <= n.position.y + n.height!,
        )
      : undefined
    const agentId = point ? frame?.id : (copy?.agentId ?? source?.data.agentId ?? preferred)
    const existing = graph.nodes.find((n) => n.data.kind === kind && n.data.agentId === agentId)
    if (agentId && existing && terminal(kind)) {
      toast(t('这个 Agent 已有「{name}」节点', { name: catalog[kind].title }))
      return
    }
    const bridge =
      !terminal(kind) &&
      !copy &&
      !interAgent(point ? dropLink : (active ?? undefined)) &&
      graph.edges.find((e) => e.id === (point ? dropLink : active))
    const nodeName = copy
      ? (title(copy) + t(' 副本')).slice(0, 60)
      : existing
        ? catalog[kind].title + ' ' + (graph.nodes.filter((n) => n.data.kind === kind).length + 1)
        : catalog[kind].title
    const { width, height } = size(kind, nodeName)
    const center =
      point ??
      (source
        ? {
            x: source.position.x + source.width! / 2,
            y: source.position.y + source.height! + 74 + height / 2,
          }
        : flow.screenToFlowPosition({
            x: rect.left + rect.width / 2,
            y:
              rect.top +
              (!graph.nodes.length && kind === 'start' ? Math.min(144, rect.height * 0.3) : rect.height / 2),
          }))
    const origin = { x: Math.round(center.x - width / 2), y: Math.round(center.y - height / 2) }
    const owner = frames.find((n) => n.id === agentId)
    if (owner?.data.folded) {
      toast(t('请先展开 Agent 再添加节点'))
      return
    }
    const startPoint =
      owner && !point && !source
        ? { x: owner.position.x + owner.width! / 2 - width / 2, y: owner.position.y + owner.height! + 10 }
        : origin
    const position = point
      ? origin
      : freePosition(
          graph.nodes.filter((n) => n.id !== agentId && !n.hidden),
          kind,
          startPoint,
          nodeName,
        )
    const node = block(uid(), kind, position, nodeName)
    if (copy) node.data = { ...copy, name: nodeName }
    if (agentId) node.data.agentId = agentId
    if (point && !bridge) {
      const aligned = snapMoves([...graph.nodes, node], [{ type: 'position', id: node.id, position }], zoom)
      const first = aligned.changes[0]
      if (first.type === 'position' && first.position) node.position = first.position
    }
    const added = source && link(source.id, node.id)
    const updated = bridge
      ? insertOnLink(graph, node, bridge)
      : syncAgents({
          ...graph,
          nodes: [...graph.nodes, node],
          edges: added ? [...graph.edges, added] : graph.edges,
        })
    change(() => updated, bridge ? 'layout' : undefined)
    setActive(null)
    mark(node.id)
    if (narrow()) setShowLibrary(false)
    const screen = flow.flowToScreenPosition(position)
    if (bridge) {
      fit(updated)
      toast(t('已插入节点并自动布局'))
    } else if (
      !point &&
      (screen.x < rect.left + 8 ||
        screen.x + width * zoom > rect.right ||
        screen.y < rect.top ||
        screen.y + height * zoom > rect.bottom - 16)
    ) {
      fit(updated)
    }
  }
  function connect(source: string, target: string, from?: string | null, to?: string | null) {
    const a = graph.nodes.find((n) => n.id === source),
      b = graph.nodes.find((n) => n.id === target)
    if (!a || !b) return
    if (!sameScope(a, b)) {
      toast(t('跨分区请连接两个 Agent 边框上的圆点'))
      return
    }
    if (a.data.kind === 'end' || b.data.kind === 'start' || from === 'top' || to === 'bottom') {
      toast(t('请从输出端拖向输入端'))
      return
    }
    if (source === target) {
      toast(t('请连接两个不同的节点'))
      return
    }
    if (redirect(a.data) === target || graph.edges.some((e) => e.source === source && e.target === target)) {
      toast(t('两个节点已连接'))
      return
    }
    const edge = link(source, target)
    if (isAgent(a) && !from && !to) {
      const forwards = a.position.x <= b.position.x
      from = forwards ? 'right' : 'left'
      to = forwards ? 'left' : 'right'
    }
    if (from) edge.sourceHandle = from
    if (to) edge.targetHandle = to
    const branch = graph.nodes.find((n) => n.id === source)?.data.kind === 'branch'
    change((p) => {
      const next = { ...p, edges: [...p.edges, edge] }
      if (!isAgent(a)) return next
      const out = next.edges.filter((e) => e.source === source)
      return editLink(next, edge.id, { mode: dispatchMode(out) })
    })
    if (isAgent(a)) toast(t('点击连线可设置调度方式和传递内容'))
    if (branch) {
      select(source)
      toast(t('请填写新路径的分支条件'))
    }
  }
  function edit(id: string, data: Partial<Step>) {
    change(
      (p) =>
        syncAgents({
          ...p,
          nodes: p.nodes.map((n) => (n.id === id ? editBlock(n, data) : n)),
        }),
      id + Object.keys(data)[0],
    )
  }
  function remove(...ids: string[]) {
    const set = new Set(ids)
    if (!set.size) return
    if (frames.some((a) => set.has(a.id))) {
      toast(t('请在 Agent 设置中解除分区，内部流程会保留'))
      return
    }
    change((p) =>
      syncAgents({
        ...p,
        nodes: handleRemovedTargets(
          p.nodes.filter((n) => !set.has(n.id)),
          set,
        ),
        edges: p.edges.filter((e) => !set.has(e.id) && !set.has(e.source) && !set.has(e.target)),
      }),
    )
    if (active && set.has(active)) setActive(null)
  }
  const nodeChanges = useCallback(
    (changes: NodeChange<Block>[]) => {
      const moved = changes.some((c) => c.type === 'position')
      let adjusted = changes
      if (moved) {
        const result = snapMoves(graphRef.current.nodes, changes, flow.getZoom(), locked.current)
        adjusted = result.changes
        locked.current = changes.some((c) => c.type === 'position' && c.dragging) ? result.guides : {}
        setGuides(locked.current)
      }
      change(
        (p) => {
          const nodes = applyNodeChanges(adjusted, p.nodes)
          return moved ? syncAgents({ ...p, nodes: translateChildren(p.nodes, nodes) }) : { ...p, nodes }
        },
        moved ? 'drag' + drag.current : undefined,
        !moved,
      )
    },
    [change, flow],
  )
  const edgeChanges = useCallback(
    (changes: EdgeChange<Link>[]) => {
      change((p) => ({ ...p, edges: applyEdgeChanges(changes, p.edges) }), undefined, true)
    },
    [change],
  )
  function autoLayout() {
    if (showIO || workspace.locked) return
    const arranged = layout(graph)
    change(() => arranged, 'layout')
    deselect()
    fit(arranged, 320)
    toast(t('已自动排列节点'))
  }

  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      if (dialog || workspace.locked || e.isComposing) return
      if ((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')) return
      const mod = e.ctrlKey || e.metaKey,
        key = e.key.toLowerCase()
      if (mod && (key === 'z' || key === 'y')) {
        e.preventDefault()
        history(key === 'y' || e.shiftKey)
      } else if (mod && key === 's') {
        e.preventDefault()
        download(graph.name + '.json', new Blob([serialize(graph)], { type: 'application/json' }))
      } else if (key === 'delete' || key === 'backspace') {
        e.preventDefault()
        remove(...[...graph.nodes, ...graph.edges].filter((x) => x.selected).map((x) => x.id))
      } else if (key === 'escape') {
        if (menu) setMenu(null)
        else if (narrow() && showLibrary) setShowLibrary(false)
        else deselect()
      } else if (!mod) {
        if (key === 'f') {
          deselect()
          fit()
        }
        if (key === 'g') open('agent')
        if (key === 'v') setPan(false)
        if (key === 'h') setPan(true)
        if (key === '?') open('guide')
        if (key === '/') {
          e.preventDefault()
          setShowLibrary(true)
          requestAnimationFrame(() => document.getElementById('search')?.focus())
        }
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })
  const toggleMenu = (value: typeof menu) => setMenu(menu === value ? null : value)

  return (
    <>
      <header>
        <Logo />
        <span className="divider" />
        <div data-popup className="project-switch">
          <button className="project-name" title={t('流程菜单')} onClick={() => toggleMenu('project')}>
            <span>{graph.name}</span>
            <ChevronDown size={16} />
          </button>
          {menu === 'project' && (
            <div className="popover project-menu">
              <button onClick={() => open('rename')}>
                <Pencil />
                {t('重命名')}
              </button>
              <button onClick={() => open('new')}>
                <FilePlus2 />
                {t('新建流程')}
              </button>
              <button onClick={() => open('previous')}>
                <History />
                {t('打开上一版')}
              </button>
              <hr />
              <button
                onClick={() => {
                  setMenu(null)
                  fileInput.current?.click()
                }}
              >
                <FolderOpen />
                {t('打开流程文件')}
              </button>
              <button
                onClick={() => {
                  setMenu(null)
                  download(graph.name + '.json', new Blob([serialize(graph)], { type: 'application/json' }))
                }}
              >
                <FileDown />
                {t('另存为 JSON')}
              </button>
            </div>
          )}
          <input hidden ref={fileInput} type="file" accept=".json,application/json" onChange={readFile} />
        </div>
        <span
          className={saved ? 'saved' : 'saved offline'}
          title={saved ? (initial ? t('本地工作区') : t('保存在当前浏览器本地')) : t('请手动保存 JSON 文件')}
        >
          {saved ? <CheckCheck size={16} /> : <TriangleAlert size={15} />}
          {saved
            ? initial
              ? workspace.dirty
                ? t('保存中…')
                : t('本地工作区') + ' · v' + workspace.version
              : t('已自动保存')
            : t('本地保存不可用')}
        </span>
        <div className="actions">
          <div data-popup>
            <button
              type="button"
              className="btn bare language-switch"
              aria-label="语言 / Language"
              title="语言 / Language"
              aria-expanded={menu === 'language'}
              onClick={() => toggleMenu('language')}
            >
              <Languages />
              <span>{locale === 'en' ? 'English' : '简体中文'}</span>
              <ChevronDown />
            </button>
            {menu === 'language' && (
              <div className="popover language-options">
                {(['en', 'zh-CN'] as const).map((lang) => (
                  <button
                    key={lang}
                    lang={lang}
                    aria-pressed={lang === locale}
                    onClick={() => {
                      setMenu(null)
                      if (lang === locale) return
                      setMessage('')
                      setLocale(lang)
                      refreshLanguage()
                    }}
                  >
                    {lang === 'en' ? 'English' : '简体中文'}
                    {locale === lang && <Check />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className="btn bare" title={t('模板库')} onClick={() => open('templates')}>
            <LayoutGrid />
            <span>{t('模板库')}</span>
          </button>
          <button className="btn" title={t('检查流程')} onClick={() => open('check')}>
            <CircleCheck />
            <span>{t('检查流程')}</span>
          </button>
          <div data-popup>
            <button
              className="btn primary export"
              disabled={!graph.nodes.length}
              onClick={() => toggleMenu('export')}
            >
              <Download />
              <span>{t('导出')}</span>
              <ChevronDown size={14} />
            </button>
            {menu === 'export' && (
              <div className="popover export-menu">
                {formats.map((f) => (
                  <button key={f.id} onClick={() => open(f.id)}>
                    <f.icon />
                    <span>{f.label}</span>
                    <small>{f.detail}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>
      <main onDragEnd={() => setHoverLink(undefined)}>
        {showLibrary && (
          <>
            <button
              className="mobile-scrim"
              aria-label={t('关闭组件库')}
              onClick={() => setShowLibrary(false)}
            />
            <Library
              onClose={() => setShowLibrary(false)}
              onAdd={(k) => add(k)}
              onHelp={() => open('guide')}
            />
          </>
        )}
        <div
          className="board"
          ref={board}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('application/x-graph-component')) {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'copy'
              setHoverLink(
                e.dataTransfer.types.includes('application/x-insertable') ? edgeAt(e.target) : undefined,
              )
            }
          }}
          onDragLeave={(e) => {
            if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
              setHoverLink(undefined)
          }}
          onDrop={(e) => {
            e.preventDefault()
            setHoverLink(undefined)
            const kind = e.dataTransfer.getData('application/x-graph-component') as Kind
            if (Object.hasOwn(catalog, kind))
              add(
                kind,
                flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }),
                undefined,
                edgeAt(e.target),
              )
          }}
        >
          <ReactFlow<Block, Link>
            nodes={shown.nodes}
            edges={
              hoverLink
                ? shown.edges.map((e) => (e.id === hoverLink ? { ...e, selected: true } : e))
                : shown.edges
            }
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={
              showIO
                ? (changes) => {
                    const selection = changes.filter((c) => c.type === 'select')
                    if (selection.length) nodeChanges(selection)
                  }
                : nodeChanges
            }
            onEdgesChange={edgeChanges}
            onInit={() => fit(undefined, 0)}
            onMove={(_, v) => setZoom(v.zoom)}
            onMoveStart={(e) => {
              if (e) restoreView.current = null
            }}
            connectionMode={ConnectionMode.Loose}
            onConnect={({ source, target, sourceHandle, targetHandle }: Connection) =>
              connect(source, target, sourceHandle, targetHandle)
            }
            onSelectionStart={() => setActive(null)}
            elevateNodesOnSelect={false}
            onNodeDragStart={() => {
              drag.current++
              setActive(null)
            }}
            onSelectionDragStart={() => {
              drag.current++
              setActive(null)
            }}
            onPaneClick={() => setActive(null)}
            onNodeClick={(e, n) => {
              if (isAgent(n) && (e.target as Element).closest('[data-fold]')) {
                fold(n.id)
                return
              }
              if (!e.shiftKey && !e.metaKey && !e.ctrlKey && !pan) select(n.id)
            }}
            onEdgeClick={(_, e) => {
              if (!pan) select(e.id)
            }}
            minZoom={minZoom}
            maxZoom={2.5}
            nodesDraggable={!pan && !showIO && !workspace.locked}
            nodesConnectable={!pan && !workspace.locked}
            elementsSelectable={!pan}
            panOnDrag={pan ? true : [1, 2]}
            selectionOnDrag={!pan}
            panActivationKeyCode="Space"
            multiSelectionKeyCode="Shift"
            deleteKeyCode={null}
            connectionLineType={ConnectionLineType.SmoothStep}
            connectionLineStyle={{ stroke: '#3266f6', strokeWidth: 2 }}
            proOptions={{ hideAttribution: true }}
            connectionRadius={28}
            nodeDragThreshold={0}
          >
            <AlignmentLines guides={guides} zoom={zoom} />
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.15} color="#cdd5e3" />
            {showMap && !active && !!graph.nodes.length && (
              <MiniMap<Block>
                className="overview"
                nodeColor={(n) => catalog[n.data.kind].color}
                nodeBorderRadius={22}
                pannable
                zoomable
                bgColor="#fff"
                maskColor="#e7ecf580"
                maskStrokeColor="#b5cafa"
                maskStrokeWidth={1.6}
                ariaLabel={t('流程缩略图')}
                style={{ width: 164, height: 114 }}
                offsetScale={8}
              />
            )}
          </ReactFlow>
          <div className="toolbar top floating">
            {!showLibrary && (
              <>
                <IconButton
                  label={t('打开组件库')}
                  onClick={() => {
                    setShowLibrary(true)
                    deselect()
                  }}
                >
                  <PanelLeftOpen />
                </IconButton>
                <span className="divider" />
              </>
            )}
            <IconButton label={t('选择 (V)')} active={!pan} onClick={() => setPan(false)}>
              <MousePointer2 fill={!pan ? 'currentColor' : 'none'} />
            </IconButton>
            <IconButton
              label={t('拖动画布 (H)')}
              active={pan}
              onClick={() => {
                setPan(true)
                deselect()
              }}
            >
              <Hand />
            </IconButton>
            <span className="divider" />
            <IconButton label={t('撤销 (⌘ / Ctrl Z)')} disabled={!canUndo} onClick={() => history(false)}>
              <Undo2 />
            </IconButton>
            <IconButton label={t('重做 (⌘ / Ctrl ⇧ Z)')} disabled={!canRedo} onClick={() => history(true)}>
              <Redo2 />
            </IconButton>
            <span className="divider" />
            <button
              className="arrange"
              disabled={!graph.nodes.length || showIO || workspace.locked}
              title={t('自动布局')}
              onClick={autoLayout}
            >
              <Network size={17} />
              <span>{t('自动布局')}</span>
            </button>
            <span className="divider" />
            <button
              className="arrange vars-open"
              aria-label={t('流程变量')}
              title={t('流程变量')}
              onClick={() => open('variables')}
            >
              <VariableIcon size={18} />
              <span>{t('流程变量')}</span>
              {!!graph.variables?.length && <small>{graph.variables.length}</small>}
            </button>
            <button
              type="button"
              className="arrange view-io"
              aria-pressed={showIO}
              title={showIO ? t('隐藏输入输出，恢复自由拖放') : t('显示输入输出')}
              aria-label={t('显示输入输出')}
              onClick={toggleIO}
            >
              <ListTree size={17} />
              <span>{t('输入输出')}</span>
            </button>
          </div>
          {!active && (
            <div className="toolbar partition floating">
              <button
                className={'arrange' + (selectedCount > 1 ? ' ready' : '')}
                title={t('圈选流程，创建 Agent 分区 (G)')}
                onClick={() => open('agent')}
              >
                <Scan size={17} />
                {selectedCount > 1 ? t('打包为 Agent') : t('分区')}
                {frames.length > 0 && selectedCount < 2 && <small aria-hidden="true">{frames.length}</small>}
              </button>
            </div>
          )}
          <div className="toolbar bottom floating">
            <IconButton
              label={t('缩小')}
              disabled={zoom <= minZoom}
              onClick={() => flow.zoomOut({ duration: 170 })}
            >
              <Minus />
            </IconButton>
            <button
              className="scale"
              title={t('重置至 100%')}
              onClick={() => flow.zoomTo(1, { duration: 200 })}
            >
              {Math.round(zoom * 100)}%
            </button>
            <IconButton
              label={t('放大')}
              disabled={zoom >= 2.5}
              onClick={() => flow.zoomIn({ duration: 170 })}
            >
              <Plus />
            </IconButton>
            <span className="divider" />
            <IconButton
              label={t('适应画布 (F)')}
              onClick={() => {
                deselect()
                fit()
              }}
            >
              <Maximize />
            </IconButton>
            <IconButton
              label={showMap ? t('隐藏缩略图') : t('显示缩略图')}
              onClick={() => {
                setActive(null)
                setShowMap(!showMap)
              }}
            >
              <MapIcon />
            </IconButton>
            {!showLibrary && (
              <IconButton label={t('使用指南')} onClick={() => open('guide')}>
                <CircleHelp />
              </IconButton>
            )}
          </div>
          {!graph.nodes.length && (
            <div className="empty">
              <Workflow size={38} />
              <h2>{t('从第一个组件开始')}</h2>
              <p>{t('拖入或点击「开始」，再添加下一步')}</p>
              <div>
                <button className="btn primary" onClick={() => add('start')}>
                  <Plus />
                  {t('添加开始节点')}
                </button>
                <button className="btn" onClick={() => open('templates')}>
                  {t('选择模板')}
                </button>
              </div>
            </div>
          )}
          {active && (
            <Inspector
              key={active}
              active={active}
              graph={graph}
              close={deselect}
              update={edit}
              bind={(v, patch, rule) =>
                change((p) => {
                  const next = saveVariable(p, v)
                  if (rule) return editLink(next, active, { rule })
                  return {
                    ...next,
                    nodes: next.nodes.map((n) => (n.id === active ? editBlock(n, patch) : n)),
                  }
                })
              }
              select={select}
              remove={remove}
              detach={detach}
              fold={fold}
              editEdge={(id, patch) => change((p) => editLink(p, id, patch), id + Object.keys(patch)[0])}
              connect={connect}
              duplicate={(id) => {
                const n = graph.nodes.find((n) => n.id === id)!
                add(n.data.kind, undefined, n.data)
              }}
            />
          )}
        </div>
      </main>
      {workspace.panel}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
      {dialog === 'variables' && (
        <Modal wide name={t('流程变量')} close={close}>
          <VariablesPanel graph={graph} commit={(next) => change(() => next)} close={close} />
        </Modal>
      )}
      {dialog === 'previous' && (
        <Modal name={t('打开上一版')} close={close}>
          <p className="note">{t('上一版会在新标签页打开，两版的自动保存相互独立。新版画布会保留。')}</p>
          <p className="explain rollback-note">
            {t(
              '想把当前流程带回上一版？下载兼容副本，在上一版中打开它。变量绑定会移除，判断规则转为文字，长条件最多保留 120 个字符。',
            )}
          </p>
          <div className="modal-footer rollback-actions">
            <button
              className="btn"
              onClick={() =>
                download(graph.name + '-v4.json', new Blob([legacyJSON(graph)], { type: 'application/json' }))
              }
            >
              <Download />
              {t('下载兼容副本')}
            </button>
            <a className="btn primary" href="./previous.html" target="_blank" rel="noopener" onClick={close}>
              <ExternalLink />
              {t('打开上一版')}
            </a>
          </div>
        </Modal>
      )}
      {dialog === 'agent' && (
        <AgentDialog
          graph={graph}
          close={close}
          create={(updated) => {
            load(updated)
            setPan(false)
            mark()
            toast(t('Agent 分区已创建，拖动标题可整体移动'))
          }}
        />
      )}
      {dialog === 'guide' && <Guide close={close} />}
      {dialog === 'templates' && <Templates load={load} close={close} />}
      {dialog === 'check' && <CheckDialog graph={graph} close={close} select={select} />}
      {(dialog === 'new' || dialog === 'rename') && (
        <Modal name={dialog === 'new' ? t('新建流程') : t('重命名流程')} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim()) return
              if (dialog === 'new') load({ name: name.trim(), nodes: [], edges: [] })
              else {
                change((p) => ({ ...p, name: name.trim() }))
                close()
              }
            }}
          >
            <label className="field">
              {t('流程名称')}
              <input
                autoFocus
                onFocus={(e) => e.target.select()}
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {dialog === 'new' && (
              <p className="note">{t('新流程会替换当前画布。可撤销恢复，或先另存为 JSON。')}</p>
            )}
            <div className="modal-footer">
              <button className="btn" type="button" onClick={close}>
                {t('取消')}
              </button>
              <button className="btn primary" disabled={!name.trim()}>
                <Check />
                {t('确定')}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {(dialog === 'python' || dialog === 'png' || dialog === 'mermaid' || dialog === 'json') && (
        <ExportDialog initial={dialog} graph={graph} close={close} />
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <Workspace
    render={(initial) => (
      <ReactFlowProvider>
        <App initial={initial} />
      </ReactFlowProvider>
    )}
  />,
)
