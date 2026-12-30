import { canFail } from './controls.ts'
import { FailurePanel, JoinPanel } from './ControlPanel.tsx'
import { NodeIO, Prompt, RuleEditor } from './StatePanel.tsx'
import { edgeLabel, type Variable, type Rule } from './state.ts'
import { parallelExample, researchExample } from './research.ts'
import { t } from './i18n.ts'
import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowDown,
  Columns2,
  ScanLine,
  Split,
  Bot,
  Ungroup,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CodeXml,
  Copy,
  Download,
  FilePlus2,
  FileJson,
  GripVertical,
  Image,
  Link2,
  PanelLeftClose,
  Plus,
  Search,
  ZoomIn,
  Scan,
  Trash2,
  X,
  CircleHelp,
  Network,
  Info,
  MousePointer2,
  PencilLine,
  GitFork,
  Unplug,
  type LucideIcon,
} from 'lucide-react'
import {
  catalog,
  sameScope,
  appendAgent,
  agentsOf,
  isAgent,
  wrapProblem,
  wrapAgent,
  loose,
  basicFlow,
  exportScopes,
  serialize,
  dispatchModes,
  dispatchMode,
  type LinkData,
  type DispatchMode,
  checkGraph,
  groups,
  currentTemplates,
  terminal,
  title,
  type Kind,
  type Project,
  type Step,
} from './model.ts'
import { download, mermaid, mermaidDirection, pseudocode, type MermaidLayout } from './generate.ts'
import { Badge, DiagramImage, toPNG } from './Diagram.tsx'

export type ExportType = 'python' | 'png' | 'mermaid' | 'json'
export const formats: { id: ExportType; label: string; detail: string; icon: LucideIcon }[] = [
  {
    id: 'python',
    get label() {
      return t('伪代码')
    },
    detail: 'Python · .py',
    icon: CodeXml,
  },
  {
    id: 'png',
    get label() {
      return t('图片')
    },
    detail: 'PNG · .png',
    icon: Image,
  },
  {
    id: 'mermaid',
    label: 'Mermaid',
    get detail() {
      return t('流程图 · .mmd')
    },
    icon: Network,
  },
  {
    id: 'json',
    label: 'JSON',
    get detail() {
      return t('可编辑项目 · .json')
    },
    icon: FileJson,
  },
]

const logoUrl = new URL('./lite-langgrapher.svg', import.meta.url).href

export function Logo() {
  return (
    <div className="logo">
      <img src={logoUrl} width="34" height="34" alt="" draggable={false} />
      <span>
        Lite <b>LangGrapher</b>
      </span>
    </div>
  )
}

export function IconButton({
  label,
  children,
  active,
  disabled,
  onClick,
  extra = '',
}: {
  label: string
  children: ReactNode
  active?: boolean
  disabled?: boolean
  onClick: () => void
  extra?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={'icon-btn ' + extra + (active ? ' active' : '')}
    >
      {children}
    </button>
  )
}

export function Library({
  onClose,
  onAdd,
  onHelp,
}: {
  onClose: () => void
  onAdd: (kind: Kind) => void
  onHelp: () => void
}) {
  const [search, setSearch] = useState('')
  const [folded, setFolded] = useState<string[]>([])
  const query = search.trim().toLowerCase()
  const results = groups
    .map((g) => ({
      ...g,
      groupKey: g.kinds[0],
      kinds: g.kinds.filter((k) => {
        const c = catalog[k]
        return [c.title, c.hint, c.term, k, k === 'llm' ? t('大模型 大语言模型 AI') : '']
          .join(' ')
          .toLowerCase()
          .includes(query)
      }),
    }))
    .filter((g) => g.kinds.length > 0)
  return (
    <aside className="library">
      <div className="library-head">
        <h2>{t('组件库')}</h2>
        <IconButton label={t('收起组件库')} onClick={onClose}>
          <PanelLeftClose />
        </IconButton>
      </div>
      <label className="searchbar">
        <Search size={17} />
        <input
          type="text"
          placeholder={t('搜索组件')}
          aria-label={t('搜索组件')}
          id="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setSearch('')
              e.currentTarget.blur()
            }
            if (e.key === 'Enter' && results.length) onAdd(results[0].kinds[0])
          }}
        />
        {search ? (
          <IconButton label={t('清空搜索')} onClick={() => setSearch('')}>
            <X />
          </IconButton>
        ) : (
          <kbd>/</kbd>
        )}
      </label>
      <div className="library-list">
        {results.map(({ title: name, kinds, groupKey }) => {
          const collapsed = !query && folded.includes(groupKey)
          return (
            <section className="group" key={groupKey}>
              <button
                className="group-title"
                aria-expanded={!collapsed}
                onClick={() => {
                  setFolded(collapsed ? folded.filter((id) => id !== groupKey) : [...folded, groupKey])
                  if (query) setSearch('')
                }}
              >
                {name}
                <ChevronDown size={15} />
              </button>
              {!collapsed &&
                kinds.map((k) => (
                  <button
                    key={k}
                    className="tool-item"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-graph-component', k)
                      if (!terminal(k)) e.dataTransfer.setData('application/x-insertable', 'true')
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => onAdd(k)}
                    title={
                      catalog[k].term +
                      ' · ' +
                      catalog[k].detail +
                      t('\n点击追加步骤，或拖入画布') +
                      (!terminal(k) ? t('、连线') : '')
                    }
                  >
                    <Badge kind={k} />
                    <span className="tool-desc">
                      <strong>{catalog[k].title}</strong>
                      <small>{catalog[k].hint}</small>
                    </span>
                    <GripVertical className="grip" size={16} />
                    <Plus className="add-tool" size={17} />
                  </button>
                ))}
            </section>
          )
        })}
        {!results.length && (
          <div className="no-results">
            {t('没有找到匹配的组件')}
            <button className="text-btn" onClick={() => setSearch('')}>
              {t('显示全部')}
            </button>
          </div>
        )}
      </div>
      <button className="guide-link" onClick={onHelp}>
        <CircleHelp size={18} />
        {t('使用指南')}
        <kbd>?</kbd>
      </button>
    </aside>
  )
}

function CaptionField({
  value,
  placeholder,
  onChange,
}: {
  value: string
  placeholder: string
  onChange: (s: string) => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const field = ref.current!
    field.style.height = 'auto'
    field.style.height = field.scrollHeight + 2 + 'px'
  }, [value])
  return (
    <textarea
      className="caption-field"
      ref={ref}
      rows={1}
      maxLength={120}
      value={value}
      aria-label={placeholder === t('填写条件') ? t('分支条件') : undefined}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.replace(/[\r\n]+/g, ' '))}
    />
  )
}

export function Inspector({
  graph,
  active,
  close,
  update,
  bind,
  editEdge,
  connect,
  remove,
  duplicate,
  select,
  detach,
  fold,
}: {
  graph: Project
  active: string
  close: () => void
  update: (id: string, data: Partial<Step>) => void
  bind: (v: Variable, patch: Partial<Step>, rule?: Rule) => void
  editEdge: (id: string, patch: Partial<LinkData>) => void
  connect: (source: string, target: string) => void
  remove: (id: string) => void
  duplicate: (id: string) => void
  detach: (id: string) => void
  fold: (id: string) => void
  select: (id: string) => void
}) {
  const node = graph.nodes.find((n) => n.id === active),
    edge = graph.edges.find((e) => e.id === active)
  const get = (id: string) => graph.nodes.find((n) => n.id === id)!
  const data = node?.data,
    config = data && catalog[data.kind]
  if (!node && !edge) return null
  const agent = node && isAgent(node)
  const shared = data && { graph, data, edit: (patch: Partial<Step>) => update(active, patch), create: bind }
  const between = edge && isAgent(get(edge.source))
  const siblings = between ? graph.edges.filter((e) => e.source === edge.source) : []
  const mode = dispatchMode(siblings)
  const out = graph.edges.filter((e) => e.source === active)
  const targets = graph.nodes.filter(
    (n) =>
      node &&
      sameScope(n, node) &&
      n.id !== active &&
      n.data.kind !== 'start' &&
      !out.some((e) => e.target === n.id),
  )
  const branch = data?.kind === 'branch' || (edge && get(edge.source).data.kind === 'branch')
  return (
    <aside className="inspector floating" aria-label={node ? t('节点设置') : t('连线设置')}>
      <div className="panel-title">
        {data ? <Badge kind={data.kind} /> : <Link2 size={19} />}
        <h2>{agent ? t('Agent 分区') : config ? config.title : between ? t('Agent 连线') : t('连线设置')}</h2>
        <IconButton label={t('关闭设置')} onClick={close}>
          <X />
        </IconButton>
      </div>
      <div className="panel-content">
        {data && config && (
          <>
            <div className="explain">
              <strong>{config.term}</strong>
              {config.detail}
            </div>
            <label className="field">
              {agent ? t('Agent 名称') : t('节点名称')}
              <input
                maxLength={60}
                value={data.name}
                placeholder={config.title}
                onChange={(e) => update(active, { name: e.target.value })}
              />
            </label>
            {data.kind === 'llm' && (
              <label className="field">
                {t('模型名称')}
                <input
                  maxLength={60}
                  placeholder={t('输入模型名称')}
                  value={data.model}
                  onChange={(e) => update(active, { model: e.target.value })}
                />
              </label>
            )}
            {data.kind === 'llm' && shared ? (
              <Prompt {...shared} />
            ) : (
              <label className="field">
                {agent ? t('Agent 备注') : config.field}
                <textarea
                  rows={4}
                  maxLength={5000}
                  value={data.note}
                  placeholder={agent ? t('描述职责、交接内容或依赖…') : t('描述这个步骤的业务要求…')}
                  onChange={(e) => update(active, { note: e.target.value })}
                />
              </label>
            )}
            {!agent && (
              <label className="field">
                {t('节点备注')}
                <textarea
                  className="remark-field"
                  rows={2}
                  maxLength={5000}
                  value={data.remark ?? ''}
                  placeholder={t('记录设计思路或待确认事项（可选）')}
                  onChange={(e) => update(active, { remark: e.target.value || undefined })}
                />
              </label>
            )}
            {data.kind === 'join' && shared && <JoinPanel data={data} edit={shared.edit} />}
            {canFail(data.kind) && shared && (
              <FailurePanel
                data={data}
                edit={shared.edit}
                targets={graph.nodes.filter(
                  (n) =>
                    n.id !== active &&
                    n.data.agentId === data.agentId &&
                    !isAgent(n) &&
                    n.data.kind !== 'start' &&
                    !out.some((e) => e.target === n.id),
                )}
              />
            )}
            {!agent && data.kind !== 'branch' && shared && <NodeIO {...shared} />}
            {data.kind !== 'end' && (
              <div className="connections">
                <h3>
                  {agent ? t('后续 Agent') : branch ? t('分支条件') : t('后续节点')}
                  <span>{out.length}</span>
                </h3>
                {branch && !!out.length && (
                  <p className="rule-tip">{t('点击路径设置变量判断或默认路径。')}</p>
                )}
                {out.map((e) => (
                  <div className="connection-row" key={e.id}>
                    {branch &&
                      (e.data?.rule && e.data.rule.mode !== 'text' ? (
                        <button className="rule-link" title={edgeLabel(e.data)} onClick={() => select(e.id)}>
                          {edgeLabel(e.data)}
                        </button>
                      ) : (
                        <CaptionField
                          value={e.data?.caption ?? ''}
                          placeholder={t('填写条件')}
                          onChange={(v) => editEdge(e.id, { caption: v })}
                        />
                      ))}
                    {branch && (
                      <button
                        className="icon-btn rule-open"
                        title={t('判断方式')}
                        aria-label={t('判断方式') + ' · ' + title(get(e.target).data)}
                        onClick={() => select(e.id)}
                      >
                        <Split />
                      </button>
                    )}
                    <ArrowRight size={14} />
                    <button title={title(get(e.target).data)} onClick={() => select(e.id)}>
                      {title(get(e.target).data)}
                    </button>
                    <IconButton label={t('断开连线')} onClick={() => remove(e.id)}>
                      <Unplug />
                    </IconButton>
                  </div>
                ))}
                {!!targets.length && (
                  <label className="connect-select">
                    <Plus size={15} />
                    {agent ? t('连接到 Agent') : t('连接到节点')}
                    <select
                      aria-label={agent ? t('连接到 Agent') : t('连接到节点')}
                      value=""
                      onChange={(e) => {
                        if (e.target.value) connect(active, e.target.value)
                      }}
                    >
                      <option value="" disabled>
                        {t('选择后续节点')}
                      </option>
                      {targets.map((n) => (
                        <option value={n.id} key={n.id}>
                          {title(n.data)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {!agent && !branch && out.length > 1 && (
                  <p className="note">{t('多条出线将并行执行。如需选择其中一条，请使用条件分支。')}</p>
                )}
                {!out.length && !targets.length && (
                  <p className="note">
                    {agent
                      ? t('通过工具栏的「分区」可添加另一个 Agent。')
                      : t('添加其他组件后，从圆点拖出连线。')}
                  </p>
                )}
              </div>
            )}
          </>
        )}
        {edge && (
          <>
            <div className="edge-endpoints">
              <button onClick={() => select(edge.source)}>{title(get(edge.source).data)}</button>
              <ArrowRight size={16} />
              <button onClick={() => select(edge.target)}>{title(get(edge.target).data)}</button>
            </div>
            {between && (
              <>
                <div className="field">
                  {t('调度方式')}
                  <div role="group" aria-label={t('调度方式')} className="dispatch">
                    {(Object.keys(dispatchModes) as DispatchMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={m === 'sequence' && siblings.length > 1}
                        aria-pressed={m === mode}
                        onClick={() => editEdge(active, { mode: m })}
                      >
                        {dispatchModes[m]}
                      </button>
                    ))}
                  </div>
                  <small className="note">
                    {mode === 'conditional'
                      ? t('按创建顺序选择首个满足条件的 Agent，均不满足时结束。')
                      : mode === 'sequence'
                        ? t('当前 Agent 完成后，交给下一个 Agent。')
                        : t('所有满足条件的后续 Agent 同时开始。')}
                    {siblings.length > 1 && t('同一 Agent 的所有出线共用调度方式。')}
                  </small>
                </div>
                <label className="field">
                  <span>
                    {t('交接条件')}
                    {mode === 'conditional' && siblings.length > 1 && (
                      <span className="priority">
                        {t('第 {index} / {total} 条', {
                          index: siblings.findIndex((s) => s.id === active) + 1,
                          total: siblings.length,
                        })}
                      </span>
                    )}
                  </span>
                  <CaptionField
                    value={edge.data?.condition ?? ''}
                    placeholder={
                      mode === 'conditional' ? t('填写条件，例如，答复需要复核') : t('可选，留空则直接交接')
                    }
                    onChange={(condition) => editEdge(active, { condition })}
                  />
                </label>
                <label className="field">
                  {t('传递内容')}
                  <textarea
                    className="payload"
                    rows={3}
                    maxLength={1000}
                    value={edge.data?.payload ?? ''}
                    placeholder={t('例如，用户问题、答复初稿、引用资料')}
                    onChange={(event) => editEdge(active, { payload: event.target.value })}
                  />
                  <small className="note">{t('原始问题始终共享。留空时传递全部业务结果。')}</small>
                </label>
              </>
            )}
            {branch && (
              <RuleEditor
                graph={graph}
                hasDefault={graph.edges.some(
                  (e) => e.source === edge.source && e.id !== active && e.data?.rule?.mode === 'default',
                )}
                rule={edge.data?.rule}
                update={(rule) => editEdge(active, { rule })}
                create={(v, rule) => bind(v, {}, rule)}
              />
            )}
            {(!edge.data?.rule || edge.data.rule.mode === 'text') && (
              <>
                <label className="field">
                  {branch ? t('分支条件') : t('连线说明')}
                  <CaptionField
                    value={edge.data?.caption ?? ''}
                    placeholder={branch ? t('例如，用户需要人工服务') : t('可选，说明这条连线的含义')}
                    onChange={(v) => editEdge(active, { caption: v })}
                  />
                </label>
                <p className="note">
                  {between
                    ? t('说明显示在连线上，不参与条件判断。')
                    : branch
                      ? t('当条件满足时，流程将沿这条路径执行。')
                      : t('连线说明用于标注。若要按条件选择路径，请使用条件分支组件。')}
                </p>
              </>
            )}
            {!between && (
              <div className="explain insert-tip">
                {t('保持连线选中，点击组件库中的功能节点即可插入这一步。')}
              </div>
            )}
          </>
        )}
      </div>
      <div className="panel-actions">
        {agent && (
          <>
            <button
              className="btn bare"
              onClick={() => detach(active)}
              title={t('移除 Agent 外框和对外连线，保留内部流程')}
            >
              <Ungroup />
              {t('解除分区')}
            </button>
            <button className="btn bare" onClick={() => fold(active)}>
              {data?.folded ? t('展开') : t('折叠')}
            </button>
          </>
        )}
        {data && !agent && !terminal(data.kind) && (
          <IconButton label={t('复制节点')} onClick={() => duplicate(active)}>
            <Copy />
          </IconButton>
        )}
        {!agent && (
          <IconButton
            label={node ? t('删除节点') : t('删除连线')}
            extra="danger"
            onClick={() => remove(active)}
          >
            <Trash2 />
          </IconButton>
        )}
        <button className="btn primary" onClick={close}>
          <Check size={15} />
          {t('完成')}
        </button>
      </div>
    </aside>
  )
}

export function Modal({
  name,
  close,
  children,
  wide = false,
}: {
  name: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      onCancel={close}
      aria-label={name}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-inner">
        <div className="modal-title">
          <h2>{name}</h2>
          <IconButton label={t('关闭')} onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function AgentDialog({
  graph,
  close,
  create,
}: {
  graph: Project
  close: () => void
  create: (updated: Project) => void
}) {
  const templates = [...currentTemplates(), { graph: researchExample() }, { graph: parallelExample() }]
  const selected = graph.nodes.filter((n) => n.selected && !n.hidden)
  const all = graph.nodes.filter(loose)
  const options = [
    ...(selected.length > 1
      ? [{ value: 'selection', label: t('已圈选的 {count} 个节点', { count: selected.length }) }]
      : []),
    ...(all.length ? [{ value: 'draft', label: t('全部未分区节点（{count}）', { count: all.length }) }] : []),
    { value: 'new', label: t('新流程 · 开始 → 结束') },
    ...templates.map((item, i) => ({ value: String(i), label: t('从模板添加 · ') + item.graph.name })),
  ]
  const [source, setSource] = useState(options[0].value)
  const frames = agentsOf(graph)
  const [name, setName] = useState(
    frames.length === 0 && all.length > 0 && graph.name !== t('未命名流程')
      ? graph.name
      : 'Agent ' + (frames.length + 1),
  )
  const [note, setNote] = useState('')
  const members = source === 'selection' ? selected : source === 'draft' ? all : undefined
  const error = members ? wrapProblem(graph, members) : ''
  const valid = !!name.trim() && !error
  return (
    <Modal name={t('创建 Agent 分区')} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          if (members) create(wrapAgent(graph, members, name.trim(), note))
          else
            create(
              appendAgent(
                graph,
                source === 'new' ? basicFlow() : templates[Number(source)].graph,
                name.trim(),
                note,
              ),
            )
        }}
      >
        <label className="field">
          {t('流程来源')}
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {error ? (
          <p className="warning">{error}</p>
        ) : (
          <p className="explain">
            {members
              ? t('将所选流程包装为可折叠的 Agent，保留内部节点与连线。')
              : t('在当前画布旁添加独立流程，保留画布上的已有内容。')}
          </p>
        )}
        <label className="field">
          {t('Agent 名称')}
          <input
            required
            autoFocus
            maxLength={60}
            placeholder={t('例如，意图识别助手')}
            value={name}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="field">
          {t('Agent 备注')}
          <textarea
            maxLength={5000}
            rows={3}
            value={note}
            placeholder={t('说明 Agent 的职责与交接内容（可选）')}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={close}>
            {t('取消')}
          </button>
          <button className="btn primary" disabled={!valid}>
            <Bot />
            {t('创建 Agent')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ExportDialog({
  graph: project,
  initial,
  close,
}: {
  graph: Project
  initial: ExportType
  close: () => void
}) {
  const choices = exportScopes(project)
  const [id, setId] = useState('')
  const choice = choices.find((c) => c.id === id) ?? choices[0]
  const { graph } = choice
  const [format, setFormat] = useState(initial)
  const [layout, setLayout] = useState<MermaidLayout>('auto')
  const multi = agentsOf(graph).length > 1
  const direction = layout === 'mixed' && !multi ? 'auto' : layout
  const [showIO, setShowIO] = useState(false)
  const [showRemarks, setShowRemarks] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  const remarkCount = graph.nodes.filter((n) => !n.hidden && !isAgent(n) && n.data.remark?.trim()).length
  const hasDraft = project.nodes.some(loose)
  const scopeHint =
    id === '@draft'
      ? t('仅导出尚未打包的节点与内部连线。')
      : id
        ? t('仅导出所选 Agent，不含跨区连线。')
        : {
            python: hasDraft
              ? t('生成主图与子图。未分区的草稿不参与调度。')
              : t('主图负责调度，各 Agent 分别生成子图。'),
            png: t('保留画布上各 Agent 的展开或折叠状态。'),
            mermaid: t('展开各 Agent 的内部流程，保留跨区连线。'),
            json: t('包含所有分区、连线、交接设置和画布布局。'),
          }[format]
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const pane = preview.current
    if (!pane || format !== 'png') return
    pane.scrollLeft = zoomed ? (pane.scrollWidth - pane.clientWidth) / 2 : 0
    pane.scrollTop = 0
  }, [format, id, zoomed, showRemarks, showIO])
  const issues = checkGraph(graph)
  const output =
    format === 'python'
      ? pseudocode(graph)
      : format === 'json'
        ? serialize(choice.project)
        : format === 'mermaid'
          ? mermaid(graph, direction)
          : ''
  const ext = { python: '.py', png: '.png', mermaid: '.mmd', json: '.json' }[format]
  async function save() {
    setBusy(true)
    setError('')
    try {
      const content =
        format === 'png'
          ? await toPNG(preview.current!.querySelector('svg')!)
          : new Blob([output + '\n'], {
              type: format === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8',
            })
      download(graph.name + ext, content)
    } catch {
      setError(t('生成失败，请检查画布大小后重试。'))
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(output)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      const range = document.createRange()
      range.selectNodeContents(preview.current!.querySelector('code')!)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      setError(t('已选中内容，请按 ⌘ / Ctrl + C 复制。'))
    }
  }
  return (
    <Modal name={t('导出流程')} close={close} wide>
      {agentsOf(project).length > 0 && (
        <div className="export-scope">
          <label className="field">
            {t('导出范围')}
            <select
              aria-label={t('导出范围')}
              value={id}
              onChange={(e) => {
                setId(e.target.value)
                setZoomed(false)
                setCopied(false)
                setError('')
              }}
            >
              {choices.map((c, i) => (
                <option key={c.id} value={c.id}>
                  {!c.id
                    ? t('整体系统 · {count} 个 Agent', { count: agentsOf(project).length })
                    : c.id === '@draft'
                      ? t('未分区流程')
                      : i + ' · ' + c.graph.name}
                </option>
              ))}
            </select>
          </label>
          <p className="note">{scopeHint}</p>
        </div>
      )}
      <div className="tabs">
        {formats.map((f) => (
          <button
            key={f.id}
            aria-pressed={format === f.id}
            onClick={() => {
              setFormat(f.id)
              setZoomed(false)
              setCopied(false)
              setError('')
            }}
          >
            <f.icon size={17} />
            {f.label}
            {f.id === 'png' && ' PNG'}
          </button>
        ))}
      </div>
      {issues.length > 0 && (
        <p className="warning">
          <CircleAlert size={15} />
          {t('流程有 {count} 处待完善，可先导出草稿。', { count: issues.length })}
        </p>
      )}
      {format === 'png' && (
        <div className="png-settings">
          <label>
            <input type="checkbox" checked={showRemarks} onChange={(e) => setShowRemarks(e.target.checked)} />
            {t('显示节点备注')}
          </label>
          <label>
            <input type="checkbox" checked={showIO} onChange={(e) => setShowIO(e.target.checked)} />
            {t('显示输入输出')}
          </label>
          <span>
            {remarkCount ? t('{count} 个节点有备注', { count: remarkCount }) : t('当前范围暂无可见备注')}
          </span>
          <button type="button" onClick={() => setZoomed((v) => !v)}>
            {zoomed ? (
              <>
                <Scan size={15} />
                {t('适应窗口')}
              </>
            ) : (
              <>
                <ZoomIn size={15} />
                {t('放大预览')}
              </>
            )}
          </button>
        </div>
      )}
      {format === 'mermaid' && (
        <div className="mermaid-layout">
          <strong>{t('布局方向')}</strong>
          <div role="group" aria-label={t('布局方向')}>
            {(
              [
                ['auto', t('自动识别'), ScanLine],
                ['TD', t('从上到下'), ArrowDown],
                ['LR', t('从左到右'), ArrowRight],
                ['mixed', t('多 Agent 混合布局'), Columns2],
              ] as const
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                disabled={mode === 'mixed' && !multi}
                title={
                  mode === 'mixed'
                    ? multi
                      ? t('Agent 横向排列，内部流程从上到下')
                      : t('选择包含多个 Agent 的整体系统后可用')
                    : label
                }
                aria-pressed={direction === mode}
                onClick={() => {
                  setLayout(mode)
                  setCopied(false)
                  setError('')
                }}
              >
                <Icon size={15} />
                {label}
                {mode === 'auto' && direction === 'auto' && (
                  <small aria-hidden="true">{mermaidDirection(graph, 'auto')}</small>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
      <div
        ref={preview}
        className={'preview ' + format + (zoomed ? ' zoomed' : '')}
        key={format + id + (format === 'mermaid' ? direction : '')}
      >
        {format === 'png' ? (
          <DiagramImage graph={graph} showIO={showIO} showRemarks={showRemarks && remarkCount > 0} />
        ) : (
          <pre>
            <code>{output}</code>
          </pre>
        )}
      </div>
      <p className="note">
        {error ||
          (format === 'png'
            ? showRemarks && remarkCount
              ? t('备注显示在对应节点下方。图片已自动排版，画布布局保持不变。')
              : t('图片包含所选范围，自动隐藏画布工具与网格。')
            : format === 'python'
              ? t('基于 LangGraph 的 Python 伪代码，需补充业务函数后运行。')
              : format === 'json'
                ? t('从流程名称菜单选择「打开流程文件」，可继续编辑。')
                : direction === 'auto'
                  ? t('自动识别会参考节点位置和连线方向。具体排版由 Mermaid 决定。')
                  : direction === 'mixed'
                    ? t('Agent 横向排列，内部流程纵向排列。具体排版由 Mermaid 决定。')
                    : t('将代码粘贴至支持 Mermaid 的编辑器，即可渲染流程图。'))}
      </p>
      <div className="modal-footer">
        <span className="filename">{graph.name + ext}</span>
        {format !== 'png' && (
          <button className="btn" onClick={copy}>
            {copied ? <Check /> : <Copy />}
            {copied ? t('已复制') : t('复制代码')}
          </button>
        )}
        <button className="btn primary" disabled={busy || !graph.nodes.length} onClick={save}>
          <Download />
          {format === 'png' ? t('下载图片') : t('下载文件')}
        </button>
      </div>
    </Modal>
  )
}

export function Templates({ load, close }: { load: (p: Project) => void; close: () => void }) {
  const templates = currentTemplates()
  return (
    <Modal name={t('流程模板')} close={close}>
      <p className="note">{t('选择模板替换当前画布，可通过撤销恢复。')}</p>
      <div className="template-list">
        {templates.map((t) => (
          <button key={t.graph.name} onClick={() => load(t.graph)}>
            <Badge kind={t.icon} />
            <span>
              <strong>{t.graph.name}</strong>
              <small>{t.info}</small>
            </span>
            <ChevronRight size={17} />
          </button>
        ))}
        <button onClick={() => load(researchExample())}>
          <Badge kind="branch" />
          <span>
            <strong>{t('调研与准出判断')}</strong>
            <small>{t('用模型输出决定生成报告、补充调研或转人工。')}</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button onClick={() => load(parallelExample())}>
          <Badge kind="parallel" />
          <span>
            <strong>{t('并行调研与汇总')}</strong>
            <small>{t('同时检索两个来源，重试失败的请求，汇合后生成报告。')}</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button onClick={() => load({ name: t('未命名流程'), nodes: [], edges: [] })}>
          <span className="badge blank">
            <FilePlus2 size={20} />
          </span>
          <span>
            <strong>{t('空白流程')}</strong>
            <small>{t('从空白画布开始，自由添加组件。')}</small>
          </span>
          <ChevronRight size={17} />
        </button>
      </div>
    </Modal>
  )
}

export function CheckDialog({
  graph,
  close,
  select,
}: {
  graph: Project
  close: () => void
  select: (id: string) => void
}) {
  const issues = checkGraph(graph)
  return (
    <Modal name={t('流程检查')} close={close}>
      <div className="check-result">
        {issues.length ? <CircleAlert color="#dc8c0f" /> : <CircleCheck color="#0bb582" />}
        <div>
          <strong>
            {issues.length ? t('有 {count} 处需要完善', { count: issues.length }) : t('流程结构检查通过')}
          </strong>
          <p className="note">
            {t('{count} 个节点', { count: graph.nodes.length })} ·{' '}
            {t('{count} 条连线', { count: graph.edges.length })}
          </p>
        </div>
      </div>
      {issues.length ? (
        <div className="issues">
          {issues.map((item, i) => {
            const id = item.node || item.edge
            return (
              <button
                key={i}
                disabled={!id}
                onClick={() => {
                  if (id) {
                    close()
                    select(id)
                  }
                }}
              >
                {item.message}
                {id && <ChevronRight size={15} />}
              </button>
            )
          })}
        </div>
      ) : (
        <p className="note">
          {t('所有节点都能从入口到达并通往出口，分支条件已填写且没有重名。业务逻辑仍需在开发时验证。')}
        </p>
      )}
      <div className="modal-footer">
        <button className="btn primary" onClick={close}>
          {t('返回画布')}
        </button>
      </div>
    </Modal>
  )
}

export function Guide({ close }: { close: () => void }) {
  return (
    <Modal name={t('使用指南')} close={close}>
      <div className="tips">
        <div>
          <MousePointer2 />
          <p>
            <strong>{t('搭建流程')}</strong>
            {t(
              '连续点击组件可顺序添加并连线。也可以自由拖入组件，从下方或左右的圆点拖到下一节点上方或左右的圆点。把新步骤拖到连线上即可插入。',
            )}
          </p>
        </div>
        <div>
          <PencilLine />
          <p>
            <strong>{t('描述业务要求')}</strong>
            {t(
              '点击节点编辑名称和执行说明。填写节点备注后，悬停或点按节点上的气泡按钮即可查看。节点备注保存在项目中，不参与执行。',
            )}
          </p>
        </div>
        <div>
          <GitFork />
          <p>
            <strong>{t('选择路径或并行处理')}</strong>
            {t(
              '条件分支按条件选择一条路径。其他节点有多条出线时，后续步骤并行执行。回连上游节点可表达循环。',
            )}
          </p>
        </div>
        <div>
          <Bot />
          <p>
            <strong>{t('创建 Agent 分区')}</strong>
            {t(
              '在空白处拖动，圈选一段包含开始和结束的完整流程，点击「分区」。也可从模板追加 Agent。拖动标题可整体移动，通过边框圆点连接其他 Agent。点击跨区连线可配置调度方式、交接条件和传递内容。导出时可选择整体系统或单个 Agent。',
            )}
          </p>
        </div>
        <div>
          <Split />
          <p>
            <strong>{t('流程变量')}</strong>
            {t(
              '需要传递数据时，展开节点的「输入与输出」。在提示词中输入 {{ 插入变量，点击条件连线设置判断方式。可在模板库体验「调研与准出判断」。',
            )}
          </p>
        </div>
        <div>
          <Info />
          <p>
            <strong>{t('交付设计')}</strong>
            {t('检查流程后导出伪代码、PNG、Mermaid 或 JSON。要继续编辑，可从流程名称菜单打开 JSON 文件。')}
          </p>
        </div>
      </div>
      <div className="key-list">
        <span>{t('撤销 / 重做')}</span>
        <kbd>⌘ / Ctrl + Z / ⇧ Z</kbd>
        <span>{t('拖动画布')}</span>
        <kbd>{t('空格 + 拖动')}</kbd>
        <span>{t('删除选中项')}</span>
        <kbd>Delete</kbd>
        <span>{t('适应画布')}</span>
        <kbd>F</kbd>
      </div>
    </Modal>
  )
}
