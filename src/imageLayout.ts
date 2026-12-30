import { edgeLabel } from './state.ts'
import dagre from '@dagrejs/dagre'
import { Position } from '@xyflow/react'
import {
  dispatchMode,
  handoffCaption,
  isAgent,
  nodeWidth,
  type Block,
  type Link,
  type Project,
} from './model.ts'

type Point = { x: number; y: number }
type LabelBox = { width: number; height: number; rows: string[] }
export type ImageLine = Point & {
  id: string
  points: Point[]
  targetSide: Position
  label: LabelBox | null
}
type Group = { nodes: Block[]; lines: ImageLine[]; width: number; height: number }
type Measure = {
  label: (text: string) => LabelBox
  remark: (text: string) => string[]
}

export const remarkLineHeight = 21
export const remarkHeight = (rows: string[]) => rows.length * remarkLineHeight + 20

function translate(group: Group, dx: number, dy: number): Group {
  if (!dx && !dy) return group
  const offset = ({ x, y }: Point) => ({ x: x + dx, y: y + dy })
  return {
    ...group,
    nodes: group.nodes.map((n) => ({ ...n, position: offset(n.position) })),
    lines: group.lines.map((line) => ({ ...line, ...offset(line), points: line.points.map(offset) })),
  }
}

// Disconnected cards have no ranks. Retain the user's rows, expanding each
// row by the height of its tallest card.
function grid(nodes: Block[]): Group {
  const rows: Block[][] = []
  for (const n of [...nodes].sort((a, b) => a.position.y - b.position.y)) {
    const row = rows.at(-1)
    if (!row || n.position.y - row[0].position.y > 42) rows.push([n])
    else row.push(n)
  }
  let width = 0,
    y = 0
  const placed: Block[] = []
  for (const row of rows) {
    let x = 0
    for (const node of row.sort((a, b) => a.position.x - b.position.x)) {
      placed.push({ ...node, position: { x, y } })
      width = Math.max(width, x + node.width!)
      x += node.width! + 64
    }
    y += Math.max(...row.map((n) => n.height!)) + 64
  }
  return { nodes: placed, lines: [], width, height: Math.max(0, y - 64) }
}

// Dagre reserves a slot for each card, label and intermediate waypoint.
// Turn only in the empty strips between ranks, so a long remark in a
// parallel branch cannot be crossed by a shortcut or a returning edge.
function arrange(nodes: Block[], edges: Link[], measure: Measure): Group {
  if (!edges.length) return grid(nodes)
  const right = edges.filter((e) => e.sourceHandle === 'right').length
  const left = edges.filter((e) => e.sourceHandle === 'left').length
  const horizontal = right + left > edges.length / 2
  const reverse = horizontal && left > right
  const main = horizontal ? 'x' : 'y'
  const cross = horizontal ? 'y' : 'x'
  const depth = horizontal ? 'width' : 'height'
  const breadth = horizontal ? 'height' : 'width'
  const point = (along: number, across: number): Point =>
    horizontal ? { x: along, y: across } : { x: across, y: along }
  const graph = new dagre.graphlib.Graph()
  graph.setGraph({
    rankdir: horizontal ? (reverse ? 'RL' : 'LR') : 'TB',
    ranksep: 84,
    nodesep: 68,
    edgesep: 64,
  })
  const labels = new Map<string, LabelBox>()
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const n of nodes) graph.setNode(n.id, { width: n.width!, height: n.height! })
  for (const e of edges) {
    const from = byId.get(e.source)!
    const text = isAgent(from)
      ? handoffCaption(e.data, dispatchMode(edges.filter((link) => link.source === e.source)))
      : edgeLabel(e.data)
    const label = text ? measure.label(text) : null
    if (label) labels.set(e.id, label)
    graph.setEdge(
      e.source,
      e.target,
      label ? { width: label.width, height: label.height, labelpos: 'c' } : {},
    )
  }
  dagre.layout(graph)
  const span = new Map<number, number>()
  function reserve(at: number, length: number) {
    span.set(at, Math.max(span.get(at) ?? 0, length / 2))
  }
  for (const n of nodes) {
    const cell = graph.node(n.id)
    reserve(cell[main], cell[depth])
  }
  for (const e of edges) {
    const label = labels.get(e.id)
    if (label) reserve(graph.edge(e.source, e.target)[main], label[depth])
  }
  const placed = nodes.map((n) => {
    const cell = graph.node(n.id)
    const position = {
      x: cell.x - cell.width / 2,
      y: cell.y - (horizontal ? cell.height / 2 : span.get(cell.y)!),
    }
    return { ...n, position }
  })
  const positions = new Map(placed.map((n) => [n.id, n]))
  const lines = edges.map((e): ImageLine => {
    const source = graph.node(e.source),
      target = graph.node(e.target)
    const edge = graph.edge(e.source, e.target)
    const stops = [source, ...edge.points.slice(1, -1), target]
    const sign = Math.sign(target[main] - source[main])
    const returning = sign !== (reverse ? -1 : 1)
    const start = positions.get(e.source)!,
      end = positions.get(e.target)!
    const edgeOf = (node: Block, side: number) =>
      node.position[main] + (side > 0 ? node[depth]! : 0) + side * 4
    const center = (node: Block, axis: 'x' | 'y') =>
      node.position[axis] + (axis === 'x' ? node.width! : node.height!) / 2
    // Feedback runs along a side of the card, away from forward ports.
    const side = (node: Block, near: Point) => (near[cross] < center(node, cross) ? -1 : 1)
    const fromSide = side(start, stops[1])
    const toSide = side(end, stops.at(-2)!)
    const flank = (node: Block, s: number, gap: number) =>
      point(center(node, main), center(node, cross) + s * (node[breadth]! / 2 + gap))
    const points: Point[] = returning
      ? [flank(start, fromSide, 4), flank(start, fromSide, 24)]
      : [point(edgeOf(start, sign), source[cross])]
    const tail: Point[] = returning
      ? [flank(end, toSide, 24), flank(end, toSide, 4)]
      : [point(edgeOf(end, -sign), target[cross])]
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1],
        b = stops[i]
      const from = i === 1 ? points.at(-1)![cross] : a[cross]
      const to = i === stops.length - 1 ? tail[0][cross] : b[cross]
      if (from === to) continue
      const gap = (a[main] + sign * (span.get(a[main]) ?? 0) + b[main] - sign * (span.get(b[main]) ?? 0)) / 2
      points.push(point(gap, from), point(gap, to))
    }
    points.push(...tail)
    const targetSide = returning
      ? horizontal
        ? toSide > 0
          ? Position.Bottom
          : Position.Top
        : toSide > 0
          ? Position.Right
          : Position.Left
      : horizontal
        ? reverse
          ? Position.Right
          : Position.Left
        : Position.Top
    return { id: e.id, points, targetSide, x: edge.x ?? 0, y: edge.y ?? 0, label: labels.get(e.id) ?? null }
  })
  // Dagre's bounds cover nodes and labels, but a connector can travel
  // beyond both. Include the full path before sizing the enclosing frame.
  let x = 0,
    y = 0,
    rightmost = graph.graph().width!,
    bottom = graph.graph().height!
  for (const line of lines)
    for (const p of line.points) {
      x = Math.min(x, p.x)
      y = Math.min(y, p.y)
      rightmost = Math.max(rightmost, p.x)
      bottom = Math.max(bottom, p.y)
    }
  return translate({ nodes: placed, lines, width: rightmost - x, height: bottom - y }, -x, -y)
}

// Create an export-only scene. The live React Flow graph, viewport and
// serialized positions never receive the extra height of the printed notes.
export function annotatedLayout(project: Project, measure: Measure, showRemarks = true) {
  const remarks = new Map<string, string[]>()
  const nodes = project.nodes
    .filter((n) => !n.hidden)
    .map((n) => {
      const text = n.data.remark?.trim()
      if (!showRemarks || isAgent(n) || !text) return n
      const rows = measure.remark(text)
      remarks.set(n.id, rows)
      return { ...n, width: nodeWidth, height: n.height! + remarkHeight(rows) }
    })
  function group(members: Block[]) {
    const ids = new Set(members.map((n) => n.id))
    return arrange(
      members,
      project.edges.filter((e) => !e.hidden && ids.has(e.source) && ids.has(e.target)),
      measure,
    )
  }
  const contents = new Map<string, Group>()
  const outer = nodes
    .filter((n) => !n.data.agentId)
    .map((n) => {
      if (!isAgent(n) || n.data.folded) return n
      const inner = group(nodes.filter((child) => child.data.agentId === n.id))
      contents.set(n.id, inner)
      return { ...n, width: Math.max(360, inner.width + 96), height: inner.height + 152 }
    })
  const scene = group(outer)
  for (const frame of scene.nodes.filter(isAgent)) {
    const inner = contents.get(frame.id)
    if (!inner) continue
    const dx = frame.position.x + (frame.width! - inner.width) / 2,
      dy = frame.position.y + 108
    const placed = translate(inner, dx, dy)
    scene.nodes.push(...placed.nodes)
    scene.lines.push(...placed.lines)
  }
  return { ...scene, remarks }
}

export function roundedPath(points: Point[]) {
  const start = points[0]
  let d = 'M' + start.x + ',' + start.y
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1],
      b = points[i],
      c = points[i + 1]
    const r = Math.min(14, Math.hypot(a.x - b.x, a.y - b.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2)
    const near = (p: Point) => b.x + Math.sign(p.x - b.x) * r + ',' + (b.y + Math.sign(p.y - b.y) * r)
    d += ' L' + near(a) + ' Q' + b.x + ',' + b.y + ' ' + near(c)
  }
  const end = points.at(-1)!
  return d + ' L' + end.x + ',' + end.y
}
