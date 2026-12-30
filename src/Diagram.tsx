import { edgeLabel, reads, writes, isExpression } from './state.ts'
import { recoveryLinks, policyText } from './controls.ts'
import { t, useLocale } from './i18n.ts'
import { memo, type CSSProperties } from 'react'
import {
  BaseEdge,
  getSmoothStepPath,
  ViewportPortal,
  EdgeLabelRenderer,
  Handle,
  Position,
  useStore,
  type EdgeProps,
  type NodeProps,
} from '@xyflow/react'
import type { Guides } from './snap.ts'
import { Remark } from './Remark.tsx'
import {
  type ImageLine,
  annotatedLayout,
  remarkHeight,
  remarkLineHeight,
  roundedPath,
} from './imageLayout.ts'
import { ShieldAlert, Ellipsis, ChevronUp, ChevronDown, MessageSquareText } from 'lucide-react'
import {
  catalog,
  agentsOf,
  dispatchMode,
  handoffCaption,
  isAgent,
  returnOffset,
  nodeWidth,
  subtitle,
  terminal,
  title,
  type Step,
  type Kind,
  type Project,
  type Block,
  type Link,
} from './model.ts'

export function Glyph({ kind, pixels = 21 }: { kind: Kind; pixels?: number }) {
  const Icon = catalog[kind].icon
  return (
    <Icon
      size={terminal(kind) ? pixels * 0.78 : pixels}
      strokeWidth={2.15}
      fill={terminal(kind) ? 'currentColor' : 'none'}
      className={kind === 'branch' ? 'split-icon' : ''}
    />
  )
}

export function Badge({ kind, vivid = false }: { kind: Kind; vivid?: boolean }) {
  const info = catalog[kind]
  const style = { '--tint': info.light, '--ink': info.color } as CSSProperties
  return (
    <span className={'badge' + (vivid ? ' vivid' : '')} style={style}>
      <Glyph kind={kind} pixels={vivid ? 23 : 20} />
    </span>
  )
}

export function AlignmentLines({ guides, zoom }: { guides: Guides; zoom: number }) {
  return (
    <ViewportPortal>
      {guides.x && (
        <span
          className="snap-line"
          style={{
            left: guides.x.at,
            top: guides.x.from,
            width: 1 / zoom,
            height: guides.x.to - guides.x.from,
          }}
        />
      )}
      {guides.y && (
        <span
          className="snap-line"
          style={{
            top: guides.y.at,
            left: guides.y.from,
            height: 1 / zoom,
            width: guides.y.to - guides.y.from,
          }}
        />
      )}
    </ViewportPortal>
  )
}

function Ports({ kind }: { kind: Kind }) {
  const sideType = kind === 'end' ? 'target' : 'source'
  return (
    <>
      {kind !== 'start' && <Handle id="top" type="target" position={Position.Top} aria-label={t('输入端')} />}
      {kind !== 'end' && (
        <Handle id="bottom" type="source" position={Position.Bottom} aria-label={t('输出端')} />
      )}
      <Handle id="left" type={sideType} position={Position.Left} aria-label={t('左侧连接点')} />
      <Handle id="right" type={sideType} position={Position.Right} aria-label={t('右侧连接点')} />
    </>
  )
}

type IO = { ins: string[]; outs: string[]; height: number }
function ioProject(graph: Project, visible: boolean) {
  const edges = [...graph.edges, ...recoveryLinks(graph)]
  const rows = new Map<string, IO>()
  const nodes = visible
    ? graph.nodes.map((n) => {
        if (isAgent(n) || n.hidden) return n
        const data = n.data
        const inputs = new Set(reads(data))
        if (data.kind === 'branch')
          for (const e of graph.edges) {
            const r = e.data?.rule
            if (e.source === n.id && isExpression(r))
              for (const test of r!.tests) if (test.variable) inputs.add(test.variable)
          }
        const output = writes(data)
        const incoming =
          [...inputs].join(' · ') ||
          (data.kind === 'start' ? t('用户输入') : data.kind === 'join' ? t('各路径结果') : t('流程上下文'))
        const outgoing =
          output.join(' · ') ||
          (data.kind === 'end'
            ? t('最终结果')
            : data.kind === 'branch'
              ? t('选中路径')
              : data.kind === 'parallel'
                ? t('所有路径')
                : data.kind === 'join'
                  ? t('各路径结果')
                  : data.kind === 'start'
                    ? t('流程上下文')
                    : t('节点结果'))
        const ins = wrapText(incoming, nodeWidth - 95, 500).rows
        const outs = wrapText(outgoing, nodeWidth - 95, 500).rows
        const io = { ins, outs, height: (ins.length + outs.length) * 21 + 21 }
        rows.set(n.id, io)
        return { ...n, width: nodeWidth, height: n.height! + io.height, data: { ...n.data, viewIO: io } }
      })
    : graph.nodes
  return { project: { ...graph, nodes, edges }, rows }
}
const measureCards = { label: captionBox, remark: (text: string) => wrapText(text, nodeWidth - 58, 400).rows }
export function canvasView(graph: Project, show: boolean): Project {
  const { project } = ioProject(graph, show)
  if (!show || !graph.nodes.length) return project
  const scene = annotatedLayout(project, { ...measureCards, remark: () => [] }, false)
  const lines = new Map(scene.lines.map((line) => [line.id, line]))
  const nodes = [
    ...scene.nodes.map((n) => ({ ...n, measured: { width: n.width, height: n.height } })),
    ...project.nodes.filter((n) => n.hidden),
  ]
  const edges = project.edges.map((e) =>
    lines.has(e.id) ? { ...e, data: { ...e.data!, viewLine: lines.get(e.id) } } : e,
  )
  return { ...project, nodes, edges }
}

const BlockView = memo(function BlockView({ data, id, selected }: NodeProps<Block>) {
  useLocale()
  const { kind } = data
  const count = useStore((s) =>
    kind === 'branch' || kind === 'parallel' ? s.edges.filter((e) => e.source === id).length : 0,
  )
  const members = useStore((s) =>
    kind === 'agent' ? s.nodes.filter((n) => n.data.agentId === id).length : 0,
  )
  if (kind === 'agent') {
    const Toggle = data.folded ? ChevronDown : ChevronUp
    return (
      <div className={'agent-box' + (selected ? ' chosen' : '') + (data.folded ? ' folded' : '')}>
        <div className="agent-bar" title={title(data)}>
          <Badge kind="agent" vivid />
          <div className="agent-meta">
            <strong>{title(data)}</strong>
            <small>{data.note.trim() || t('{count} 个节点', { count: members })}</small>
          </div>
          {data.note.trim() && <Remark text={data.note} agent />}
          <button
            data-fold
            className="icon-btn nodrag"
            title={data.folded ? t('展开 Agent') : t('折叠 Agent')}
          >
            <Toggle />
          </button>
        </div>
        <Ports kind={kind} />
      </div>
    )
  }
  const compact = terminal(kind)
  const io = (data as Step & { viewIO?: IO }).viewIO
  return (
    <div
      className={
        'block' + (compact ? ' terminal' : '') + (selected ? ' chosen' : '') + (io ? ' io-card' : '')
      }
      style={io ? { paddingBottom: io.height } : undefined}
      title={title(data)}
    >
      <Ports kind={kind} />
      <Badge kind={kind} vivid />
      <div className="block-text">
        <strong>{title(data)}</strong>
        {!compact && <span>{subtitle(data, count)}</span>}
      </div>
      {!compact && (
        <span className="block-edit nodrag" title={t('编辑节点')}>
          <Ellipsis size={18} />
        </span>
      )}
      {io && (
        <div className="visible-io" style={{ height: io.height }}>
          <div>
            <b>{t('输入')}</b>
            <span>{io.ins.join('\n')}</span>
          </div>
          <div>
            <b>{t('输出')}</b>
            <span>{io.outs.join('\n')}</span>
          </div>
        </div>
      )}
      {data.failure && (
        <span className="fault-badge" title={policyText(data.failure)}>
          <ShieldAlert size={15} />
        </span>
      )}
      {data.remark?.trim() && <Remark text={data.remark} />}
    </div>
  )
})

// The editor and the image exporter share the same connector geometry.
function route(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  branch: boolean,
  sourcePosition = Position.Bottom,
  targetPosition = Position.Top,
) {
  if (sourcePosition !== Position.Bottom || targetPosition !== Position.Top) {
    const [d, x, y] = getSmoothStepPath({
      sourceX: sx,
      sourceY: sy,
      targetX: tx,
      targetY: ty,
      sourcePosition,
      targetPosition,
      borderRadius: 16,
      offset: 24,
    })
    return { d, x, y, extra: null }
  }
  const dx = tx - sx,
    dy = ty - sy
  const split = branch && dy >= 60
  const midY = split ? sy + Math.min(dy * 0.25, 36) : (sy + ty) / 2,
    midX = (sx + tx) / 2
  const dir = dx < 0 ? -1 : 1
  const straight = Math.abs(dx) < 1
  const r = Math.min(split ? 14 : 24, Math.abs(dx) / 2, midY - sy)
  let x = midX,
    y = midY
  let d = 'M' + sx + ',' + sy
  let extra = null
  if (dy >= 28) {
    if (!straight) {
      d += ' V' + (midY - r) + ' q0,' + r + ' ' + dir * r + ',' + r
      d += ' H' + (tx - dir * r) + ' q' + dir * r + ',0 ' + dir * r + ',' + r
      x = sx + dx * 0.62
    }
    d += ' V' + ty
    if (split) {
      x = tx
      y = (midY + ty) / 2
    }
  } else {
    const bend = 18
    x = Math.abs(dx) >= returnOffset * 2 ? midX : Math.max(sx, tx) + returnOffset
    const a = Math.sign(x - sx),
      b = Math.sign(tx - x)
    const low = sy + 40,
      high = ty - 40
    d += ' V' + (low - bend) + ' q0,18 ' + 18 * a + ',18 H' + (x - 18 * a)
    d += ' q' + 18 * a + ',0 ' + 18 * a + ',-18 V' + (high + bend)
    d += ' q0,-18 ' + 18 * b + ',-18 H' + (tx - 18 * b) + ' q' + 18 * b + ',0 ' + 18 * b + ',18 V' + ty
    extra = { x, low, high }
  }
  return { d, x, y, extra }
}
function Arrow({ x, y, side = Position.Top }: { x: number; y: number; side?: Position }) {
  return (
    <path
      d={'M' + (x - 4.5) + ',' + (y - 8) + ' l4.5,8 4.5,-8z'}
      transform={
        'rotate(' +
        (side === Position.Left ? -90 : side === Position.Right ? 90 : 0) +
        ' ' +
        x +
        ' ' +
        y +
        ')'
      }
      fill="currentColor"
      strokeLinejoin="round"
      stroke="currentColor"
      strokeWidth={1}
    />
  )
}

const font = 'Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'
let ruler: CanvasRenderingContext2D | null
function measure(value: string, px: number, weight: number, limit: number) {
  ruler ??= document.createElement('canvas').getContext('2d')!
  ruler.font = weight + ' ' + px + 'px ' + font
  let text = value
  const chars = [...text]
  while (ruler.measureText(text).width > limit && chars.length) {
    chars.pop()
    text = chars.join('') + '…'
  }
  return { text, width: Math.ceil(ruler.measureText(text).width) }
}

// Share wrapping and dimensions across the canvas, the PNG export and fit-to-view.
function captionBox(value: string, gap?: number) {
  // On Agent links, wrap text within the gap between frames if possible.
  const limit = gap === undefined ? 264 : Math.max(76, Math.min(264, Math.floor(gap) - 62))
  const { rows, max } = wrapText(value, limit, 500)
  return { rows, width: Math.ceil(max) + 26, height: rows.length * 18 + 10 }
}

function wrapText(value: string, limit: number, weight: number) {
  ruler ??= document.createElement('canvas').getContext('2d')!
  ruler.font = weight + ' 13px ' + font
  const rows: string[] = []
  let text = ''
  let max = 0
  const commit = () => {
    rows.push(text)
    max = Math.max(max, ruler!.measureText(text).width)
    text = ''
  }
  for (const char of value.trim().replace(/\r\n?/g, '\n')) {
    if (char === '\n') {
      commit()
      continue
    }
    if (ruler.measureText(text + char).width > limit) commit()
    text += char
  }
  commit()
  return { rows, max }
}

// Prefer a wider label before wrapping. Shift long labels off short segments
// so the arrow and the input port stay accessible.
function captionPosition(
  x: number,
  y: number,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  side: Position,
  box: ReturnType<typeof captionBox>,
) {
  const { width, height } = box
  if (side === Position.Left || side === Position.Right) {
    if (Math.abs(tx - sx) < width + 34 && Math.abs(ty - sy) < height + 28)
      y = Math.min(sy, ty) - height / 2 - 58
  } else if (ty > sy && ty - y < height / 2 + 11) {
    if (ty - sy >= height + 16) y = ty - height / 2 - 11
    else if (Math.abs(tx - x) < width / 2 + nodeWidth / 2) x = tx + width / 2 + nodeWidth / 2 + 16
  }
  return { x, y }
}

function Label({ x, y, box }: { x: number; y: number; box: ReturnType<typeof captionBox> }) {
  const { rows, width, height } = box
  return (
    <g transform={'translate(' + x + ',' + y + ')'} className="edge-label">
      <rect
        x={-width / 2}
        y={-height / 2}
        height={height}
        width={width}
        rx="8"
        fill="white"
        stroke="#d9dfea"
      />
      {rows.map((row, i) => (
        <text
          key={i}
          y={-height / 2 + 19 + i * 18}
          textAnchor="middle"
          fontWeight="500"
          fontSize="13"
          fill="#4b5a71"
        >
          {row}
        </text>
      ))}
    </g>
  )
}

function LinkView({
  id,
  source,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<Link>) {
  useLocale()
  const kind = useStore((s) => s.nodeLookup.get(source)?.data.kind)
  const branch = kind === 'branch'
  const mode = useStore((s) =>
    kind === 'agent' ? dispatchMode(s.edges.filter((e) => e.source === source) as Link[]) : undefined,
  )
  const caption = mode ? handoffCaption(data, mode) : edgeLabel(data)
  const horizontal = targetPosition === Position.Left || targetPosition === Position.Right
  const line = (data as { viewLine?: ImageLine } | undefined)?.viewLine
  const end = line?.points.at(-1)
  const box = line
    ? line.label
    : caption
      ? captionBox(caption, mode && horizontal ? Math.abs(targetX - sourceX) : undefined)
      : null
  const path = route(sourceX, sourceY, targetX, targetY, branch, sourcePosition, targetPosition)
  const d = line ? roundedPath(line.points) : path.d
  const { x, y } =
    line ??
    (box && caption
      ? captionPosition(path.x, path.y, sourceX, sourceY, targetX, targetY, targetPosition, box)
      : path)
  return (
    <>
      <BaseEdge
        id={id}
        path={d}
        style={data?.recovery ? { stroke: '#d98024', strokeDasharray: '6 5' } : undefined}
        interactionWidth={22}
      />
      <Arrow x={end?.x ?? targetX} y={end?.y ?? targetY} side={line?.targetSide ?? targetPosition} />
      {box && caption && (
        <EdgeLabelRenderer>
          <button
            type="button"
            className={'edge-caption nodrag nopan' + (data?.recovery ? ' recovery' : '')}
            data-id={id}
            aria-pressed={selected}
            style={{ left: x, top: y, width: box.width, height: box.height }}
            title={[caption, data?.payload].filter(Boolean).join(' · ')}
          >
            {box.rows.map((row, i) => (
              <span key={i}>{row}</span>
            ))}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
export const nodeTypes = { block: BlockView }
export const edgeTypes = { link: LinkView }

function port(node: Block, side: Position) {
  const w = node.width!,
    h = node.height!
  const x = node.position.x,
    y = node.position.y
  if (side === Position.Left) return [x - 4, y + h / 2]
  if (side === Position.Right) return [x + w + 4, y + h / 2]
  return [x + w / 2, side === Position.Top ? y - 4 : y + h + 4]
}
function linesFor(graph: Project) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  return graph.edges
    .filter((e) => !e.hidden)
    .map((e) => {
      const from = byId.get(e.source)!,
        to = byId.get(e.target)!
      const sourceSide = (e.sourceHandle || 'bottom') as Position,
        targetSide = (e.targetHandle || 'top') as Position
      const [sx, sy] = port(from, sourceSide),
        [tx, ty] = port(to, targetSide)
      const path = route(sx, sy, tx, ty, from.data.kind === 'branch', sourceSide, targetSide)
      const caption = isAgent(from)
        ? handoffCaption(e.data, dispatchMode(graph.edges.filter((link) => link.source === e.source)))
        : edgeLabel(e.data)
      const horizontal = targetSide === Position.Left || targetSide === Position.Right
      const label = caption
        ? captionBox(caption, isAgent(from) && horizontal ? Math.abs(tx - sx) : undefined)
        : null
      return {
        ...path,
        ...(label ? captionPosition(path.x, path.y, sx, sy, tx, ty, targetSide, label) : {}),
        targetSide,
        tx,
        ty,
        id: e.id,
        label,
      }
    })
}

export function bounds(graph: Project) {
  if (!graph.nodes.length) return { x: 0, y: 0, width: 1, height: 1 }
  const xs: number[] = [],
    ys: number[] = []
  for (const n of graph.nodes) {
    if (n.hidden) continue
    const width = n.width!,
      height = n.height!
    xs.push(n.position.x, n.position.x + width)
    ys.push(n.position.y, n.position.y + height)
  }
  for (const line of linesFor(graph)) {
    if (line.extra) {
      xs.push(line.extra.x)
      ys.push(line.extra.high, line.extra.low)
    }
    if (line.label) {
      const { width, height } = line.label
      const half = width / 2
      ys.push(line.y - height / 2, line.y + height / 2)
      xs.push(line.x - half, line.x + half)
    }
  }
  const x = Math.min(...xs),
    y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

function AgentImage({ agent, count }: { agent: Block; count: number }) {
  const { data, position } = agent
  const w = agent.width!,
    h = agent.height!
  const middle = data.folded ? h / 2 : 34
  const Icon = catalog.agent.icon
  const description = data.note.trim().replace(/\s+/g, ' ') || t('{count} 个节点', { count })
  return (
    <g transform={`translate(${position.x} ${position.y})`} className="agent-image">
      <rect
        width={w}
        height={h}
        rx="18"
        fill={data.folded ? '#fff' : '#f1f5ff'}
        stroke="#95acf6"
        strokeWidth="1.6"
        strokeDasharray={data.folded ? undefined : '6 5'}
      />
      {!data.folded && (
        <path d={`M1 68 V18 Q1 1 18 1 H${w - 18} Q${w - 1} 1 ${w - 1} 18 V68Z`} fill="#e8efff" />
      )}
      <rect x="18" y={middle - 19} width="38" height="38" rx="11" fill={catalog.agent.color} />
      <Icon x="25" y={middle - 12} size={24} color="white" />
      <text x="68" y={middle - 3} fontSize="16" fontWeight="600" fill="#244786">
        {measure(title(data), 16, 600, w - 86).text}
      </text>
      <text x="68" y={middle + 17} fontSize="13" fill="#62789d">
        {measure(description, 13, 400, w - 86).text}
      </text>
      {[
        [0, h / 2],
        [w, h / 2],
        [w / 2, 0],
        [w / 2, h],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="5" fill="white" stroke="#507bf6" strokeWidth="1.7" />
      ))}
    </g>
  )
}

function PrintedRemark({ rows, y, width }: { rows: string[]; y: number; width: number }) {
  const height = remarkHeight(rows)
  return (
    <g className="printed-remark" transform={'translate(0 ' + y + ')'}>
      <path
        d={'M1 0 H' + (width - 1) + ' V' + (height - 14) + ' q0 13 -13 13 H14 q-13 0 -13 -13 Z'}
        fill="#f0f5ff"
      />
      <path d={'M1 0 H' + (width - 1)} stroke="#dce6f8" />
      <MessageSquareText x={15} y={13} size={15} color="#5377ca" strokeWidth={1.8} />
      {rows.map((row, i) => (
        <text key={i} x="39" y={25 + i * remarkLineHeight} fill="#42577b" fontSize="13" xmlSpace="preserve">
          {row}
        </text>
      ))}
    </g>
  )
}

export function DiagramImage({
  graph: original,
  showRemarks = false,
  showIO = false,
}: {
  graph: Project
  showRemarks?: boolean
  showIO?: boolean
}) {
  const { project, rows: ioRows } = ioProject(original, showIO)
  const scene = showRemarks || showIO ? annotatedLayout(project, measureCards, showRemarks) : null
  const graph = scene ? { ...project, nodes: scene.nodes } : project
  const box = scene ? { x: 0, y: 0, width: scene.width, height: scene.height } : bounds(graph)
  const width = box.width + 100,
    height = box.height + 100
  const lines = scene
    ? scene.lines.map((line) => {
        const end = line.points.at(-1)!
        return { ...line, d: roundedPath(line.points), tx: end.x, ty: end.y }
      })
    : linesFor(graph)
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={Math.ceil(width)}
      height={Math.ceil(height)}
      viewBox={`${box.x - 50} ${box.y - 50} ${width} ${height}`}
      fontFamily={font}
      className="diagram-preview"
    >
      <defs>
        <filter id="shadow" x="-20%" y="-40%" width="140%" height="180%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#33445f" floodOpacity=".07" />
        </filter>
      </defs>
      <rect x={box.x - 50} y={box.y - 50} width={width} height={height} fill="#f8faff" />
      {agentsOf(graph).map((agent) => (
        <AgentImage
          key={agent.id}
          agent={agent}
          count={original.nodes.filter((n) => n.data.agentId === agent.id).length}
        />
      ))}
      {lines.map(({ id, d, tx, ty, targetSide }) => (
        <g
          key={id}
          color={id.startsWith('failure:') ? '#d98024' : '#91a0b6'}
          className="image-link"
          strokeDasharray={id.startsWith('failure:') ? '6 5' : undefined}
        >
          <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" />
          <Arrow x={tx} y={ty} side={targetSide} />
        </g>
      ))}
      {lines.map(({ id, x, y, label }) => label && <Label key={id} x={x} y={y} box={label} />)}
      {graph.nodes
        .filter((n) => !isAgent(n) && !n.hidden)
        .map(({ id, position, data, width, height }) => {
          const { kind } = data,
            w = width!,
            h = height!
          const count = graph.edges.filter((e) => e.source === id).length
          const compact = terminal(kind)
          const rows = scene?.remarks.get(id)
          const io = ioRows.get(id)
          const bodyHeight = h - (rows ? remarkHeight(rows) : 0) - (io?.height ?? 0)
          const heading = measure(title(data), 16, 600, w - (compact ? 72 : 89))
          const sz = compact ? 30 : 40
          const left = compact ? (w - sz - 10 - heading.width) / 2 : 18
          const textX = left + sz + (compact ? 10 : 13)
          const Icon = catalog[kind].icon
          const iconSize = compact ? 15 : 23
          const margin = (sz - iconSize) / 2
          return (
            <g key={id} className="image-node" transform={`translate(${position.x} ${position.y})`}>
              <rect
                width={w}
                height={h}
                fill="white"
                stroke="#d3dbe9"
                rx={compact && !rows && !io ? 26 : 14}
                filter="url(#shadow)"
              />
              <g transform={`translate(${left} ${(bodyHeight - sz) / 2})`}>
                <rect width={sz} height={sz} fill={catalog[kind].color} rx={compact ? 15 : 11} />
                <g transform={kind === 'branch' ? 'rotate(180 20 20)' : undefined}>
                  <Icon
                    x={margin}
                    y={margin}
                    size={iconSize}
                    color="white"
                    fill={compact ? 'white' : 'none'}
                  />
                </g>
              </g>
              <text x={textX} y={compact ? 32 : 34} fontSize="16" fontWeight="600" fill="#182237">
                {heading.text}
              </text>
              {!compact && (
                <text x={textX} y="57" fontSize="13" fill="#69778c">
                  {measure(subtitle(data, count), 13, 400, w - 89).text}
                </text>
              )}
              {data.failure && (
                <g transform={`translate(${w - 29},12)`}>
                  <ShieldAlert size={16} color="#b36613" />
                </g>
              )}
              {io && (
                <g className="printed-io" transform={'translate(0 ' + bodyHeight + ')'}>
                  <path d={'M1 0 H' + (w - 1)} stroke="#dce6f8" />
                  {[io.ins, io.outs].map((lines, i) => (
                    <g key={i} transform={'translate(0 ' + (i ? io.ins.length * 21 + 3 : 0) + ')'}>
                      <text x={17} y={24} fill={i ? '#008467' : '#3864ca'} fontSize={12} fontWeight={600}>
                        {i ? t('输出') : t('输入')}
                      </text>
                      {lines.map((line, j) => (
                        <text key={j} x={74} y={24 + j * 21} fill="#385072" fontSize={13} fontWeight={500}>
                          {line}
                        </text>
                      ))}
                    </g>
                  ))}
                </g>
              )}
              {rows && <PrintedRemark rows={rows} y={bodyHeight + (io?.height ?? 0)} width={w} />}
              {[0, w].map((side) => (
                <circle
                  key={side}
                  cx={side}
                  cy={h / 2}
                  r={4}
                  fill="white"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                />
              ))}
              {kind !== 'start' && (
                <circle cx={w / 2} cy={0} r={4} fill="white" stroke="#94a3b8" strokeWidth={1.5} />
              )}
              {kind !== 'end' && (
                <circle cx={w / 2} cy={h} r={4} fill="white" stroke="#94a3b8" strokeWidth={1.5} />
              )}
            </g>
          )
        })}
    </svg>
  )
}

export async function toPNG(svg: SVGSVGElement) {
  const width = svg.width.baseVal.value,
    height = svg.height.baseVal.value
  const scale = Math.min(2, 8192 / Math.max(width, height), Math.sqrt(24000000 / (width * height)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(height * scale)
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.setAttribute('width', String(canvas.width))
  copy.setAttribute('height', String(canvas.height))
  const src = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' }),
  )
  try {
    const image = new Image()
    image.src = src
    await image.decode()
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject()), 'image/png'),
    )
  } finally {
    URL.revokeObjectURL(src)
  }
}
