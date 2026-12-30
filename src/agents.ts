import { recoveryLinks } from './controls.ts'
import { edgeLabel, referencedVariables, saveVariable } from './state.ts'
import { t } from './i18n.ts'
import {
  block,
  nodeWidth,
  title,
  uid,
  link,
  layoutFlow,
  checkFlow,
  dispatchModes,
  type DispatchMode,
  type LinkData,
  type Issue,
  type Block,
  type Project,
  type Link,
} from './graph.ts'

export const isAgent = (n: Block) => n.data.kind === 'agent'
export const loose = (n: Block) => !isAgent(n) && !n.data.agentId
export const agentsOf = (graph: Project) => graph.nodes.filter(isAgent)

export function sameScope(a: Block, b: Block) {
  return isAgent(a) === isAgent(b) && a.data.agentId === b.data.agentId
}

function subset(graph: Project, members: Block[]): Project {
  const ids = new Set(members.map((n) => n.id))
  return {
    name: graph.name,
    variables: referencedVariables(
      graph,
      members,
      graph.edges.filter((e) => ids.has(e.source)),
    ),
    nodes: members,
    edges: graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
  }
}

// Independent exports and system subgraphs use the same isolated START/END.
export function agentFlow(graph: Project, agent: Block): Project {
  const scope = subset(
    graph,
    graph.nodes.filter((n) => n.data.agentId === agent.id),
  )
  return {
    ...scope,
    name: title(agent.data),
    note: agent.data.note,
    nodes: scope.nodes.map((n) => ({ ...n, hidden: false, data: { ...n.data, agentId: undefined } })),
    edges: scope.edges.map((e) => ({ ...e, hidden: false })),
  }
}

export function exportScopes(graph: Project) {
  const agents = agentsOf(graph)
  const choices = [{ id: '', graph, project: graph }]
  if (!agents.length) return choices
  for (const a of agents) {
    const flow = agentFlow(graph, a)
    // Preserve the editable frame, note and fold state when reopening one Agent.
    const project = {
      ...subset(
        graph,
        graph.nodes.filter((n) => n.id === a.id || n.data.agentId === a.id),
      ),
      name: flow.name,
    }
    choices.push({ id: a.id, graph: flow, project })
  }
  const draft = graph.nodes.filter(loose)
  if (draft.length) {
    const flow = {
      ...subset(graph, draft),
      name: graph.name.slice(0, 60 - t(' · 未分区').length) + t(' · 未分区'),
    }
    choices.push({ id: '@draft', graph: flow, project: flow })
  }
  return choices
}

// Routing is a decision made once at the source. Conditions and payloads belong to each link.
export function dispatchMode(out: Link[]): DispatchMode {
  if (out.some((e) => e.data?.mode === 'conditional')) return 'conditional'
  return out.length > 1 || out[0]?.data?.mode === 'parallel' ? 'parallel' : 'sequence'
}

export function handoffCaption(data: LinkData | undefined, mode: DispatchMode) {
  const text = [data?.condition?.trim(), data?.caption.trim()].filter(Boolean)
  return text.length
    ? [{ sequence: t('顺序'), conditional: t('条件'), parallel: t('并行') }[mode], ...text].join(' · ')
    : dispatchModes[mode]
}

export function editLink(graph: Project, id: string, patch: Partial<LinkData>): Project {
  const edge = graph.edges.find((e) => e.id === id)
  if (!edge) return graph
  return {
    ...graph,
    edges: graph.edges.map((e) => {
      const change =
        e.id === id ? patch : patch.mode && e.source === edge.source ? { mode: patch.mode } : null
      return change ? { ...e, data: { caption: '', ...e.data, ...change } } : e
    }),
  }
}

export function systemPlan(graph: Project) {
  const agents = agentsOf(graph)
  const ids = new Set(agents.map((a) => a.id))
  const links = graph.edges.filter((e) => ids.has(e.source))
  const steps = agents.map((agent, i) => {
    const incoming = links.filter((e) => e.target === agent.id)
    const outgoing = links.filter((e) => e.source === agent.id)
    return { agent, key: 'agent_' + (i + 1), incoming, outgoing, mode: dispatchMode(outgoing) }
  })
  const entries = steps.filter((s) => !s.incoming.length)
  const reachable = new Set(entries.map((s) => s.agent.id))
  for (const id of reachable) for (const e of links) if (e.source === id) reachable.add(e.target)
  // Prune the leaves of the unconditional graph. Any remaining path leads
  // to a loop that cannot stop, even if another parallel path reaches END.
  const always = new Map(
    steps
      .filter((s) => reachable.has(s.agent.id))
      .map((s) => [
        s.agent.id,
        s.mode === 'conditional' ? [] : s.outgoing.filter((e) => !e.data?.condition?.trim()),
      ]),
  )
  for (let n = always.size; n > 0; n--) {
    const before = always.size
    for (const [id, edges] of always) if (!edges.some((e) => always.has(e.target))) always.delete(id)
    if (before === always.size) break
  }
  let loop: Link | undefined
  if (always.size) {
    let node = always.keys().next().value!
    const seen = new Set<string>()
    while (!seen.has(node)) {
      seen.add(node)
      loop = always.get(node)!.find((e) => always.has(e.target))!
      node = loop.target
    }
  }
  return { steps, entries, reachable, loop }
}

export function wrapProblem(graph: Project, members: Block[]) {
  if (!members.length) return t('请先圈选一个流程。')
  if (!members.every(loose)) return t('请选择尚未分区的节点，Agent 之间可以直接连线。')
  for (const kind of ['start', 'end']) {
    if (members.filter((n) => n.data.kind === kind).length !== 1)
      return t('每个 Agent 需要恰好一个开始节点和一个结束节点。')
  }
  const ids = new Set(members.map((n) => n.id))
  if ([...graph.edges, ...recoveryLinks(graph)].some((e) => ids.has(e.source) !== ids.has(e.target)))
    return t('选区有连线通往外部，请选中完整流程或断开跨区连线。')
  const connectivity = checkFlow(subset(graph, members)).find((item) => item.problem === 'reachability')
  if (connectivity) return connectivity.message
  return ''
}

export function boxOf(nodes: Block[]) {
  const x = Math.min(...nodes.map((n) => n.position.x))
  const y = Math.min(...nodes.map((n) => n.position.y))
  const right = Math.max(...nodes.map((n) => n.position.x + n.width!))
  const bottom = Math.max(...nodes.map((n) => n.position.y + n.height!))
  return { x, y, width: right - x, height: bottom - y }
}

// A return edge can reach beyond every node in a narrow, vertical flow.
export const returnOffset = nodeWidth / 2 + 56
const frameWidth = (folded: boolean | undefined, contentWidth: number) =>
  folded ? 360 : Math.max(360, contentWidth + 96)
function memberBounds(nodes: Block[], edges: Link[]) {
  const box = boxOf(nodes)
  const map = new Map(nodes.map((n) => [n.id, n]))
  for (const edge of edges) {
    const from = map.get(edge.source),
      to = map.get(edge.target)
    if (
      !from ||
      !to ||
      (edge.sourceHandle && edge.sourceHandle !== 'bottom') ||
      (edge.targetHandle && edge.targetHandle !== 'top')
    )
      continue
    if (to.position.y - from.position.y - from.height! >= 36) continue
    const sx = from.position.x + from.width! / 2,
      tx = to.position.x + to.width! / 2
    if (Math.abs(tx - sx) >= returnOffset * 2) continue
    const label = edgeLabel(edge.data)
    const allowance = label ? Math.min(145, Math.ceil(label.length * 6.5) + 13) : 0
    box.width = Math.max(box.width, Math.max(sx, tx) + returnOffset + allowance - box.x)
  }
  return box
}

// Positions are absolute. A frame follows the extents of its members, even after a fold.
export function syncAgents(graph: Project): Project {
  const frames = agentsOf(graph)
  if (!frames.length) return graph
  const hidden = new Set<string>()
  const updated = new Map<string, Block>()
  for (const frame of frames) {
    const children = graph.nodes.filter((n) => n.data.agentId === frame.id)
    const folded = !!frame.data.folded
    if (folded) children.forEach((n) => hidden.add(n.id))
    const box = children.length ? memberBounds(children, graph.edges) : null
    const width = frameWidth(folded, box?.width ?? 0)
    const height = folded ? 94 : (box?.height ?? 130) + 144
    const position = box
      ? { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2 - 24 }
      : frame.position
    if (
      frame.width !== width ||
      frame.height !== height ||
      frame.position.x !== position.x ||
      frame.position.y !== position.y ||
      !frame.className
    )
      updated.set(frame.id, {
        ...frame,
        position,
        width,
        height,
        className: 'agent-frame',
        dragHandle: '.agent-bar',
        zIndex: -1,
      })
  }
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      if (isAgent(n)) return updated.get(n.id) ?? n
      const hide = hidden.has(n.id)
      return !!n.hidden === hide ? n : { ...n, hidden: hide, selected: false }
    }),
    edges: graph.edges.map((e) => {
      const hide = hidden.has(e.source)
      return !!e.hidden === hide ? e : { ...e, hidden: hide, selected: false }
    }),
  }
}

// Expanding a card should not cover a neighbouring flow. Find the nearest
// free rectangle without changing the relative positions of its members.
function makeRoom(graph: Project, id: string) {
  const frame = graph.nodes.find((n) => n.id === id)!
  const obstacles = graph.nodes.filter((n) => n.id !== id && !n.data.agentId)
  const { x, y } = frame.position
  const width = frame.width!,
    height = frame.height!
  const fits = (p: { x: number; y: number }) =>
    !obstacles.some(
      (n) =>
        p.x + width + 20 > n.position.x &&
        p.x < n.position.x + n.width! + 20 &&
        p.y + height + 20 > n.position.y &&
        p.y < n.position.y + n.height! + 20,
    )
  if (fits(frame.position)) return graph
  const candidates = obstacles.flatMap((n) => [
    { x: n.position.x - width - 110, y },
    { x: n.position.x + n.width! + 110, y },
    { x, y: n.position.y - height - 110 },
    { x, y: n.position.y + n.height! + 110 },
  ])
  const distance = (p: { x: number; y: number }) => Math.abs(x - p.x) + Math.abs(y - p.y)
  const dest = candidates.filter(fits).sort((a, b) => distance(a) - distance(b))[0]
  if (!dest) return graph
  return syncAgents({
    ...graph,
    nodes: graph.nodes.map((n) =>
      n.data.agentId !== id
        ? n
        : { ...n, position: { x: n.position.x + dest.x - x, y: n.position.y + dest.y - y } },
    ),
  })
}

export function wrapAgent(graph: Project, members: Block[], name: string, note: string): Project {
  const problem = wrapProblem(graph, members)
  if (problem) throw new Error(problem)
  const ids = new Set(members.map((n) => n.id))
  const frame = block(uid(), 'agent', { x: 0, y: 0 }, name, note)
  return makeRoom(
    syncAgents({
      ...graph,
      nodes: [
        ...graph.nodes.map((n) =>
          ids.has(n.id) ? { ...n, selected: false, data: { ...n.data, agentId: frame.id } } : n,
        ),
        frame,
      ],
      edges: graph.edges.map((e) => ({ ...e, selected: false })),
    }),
    frame.id,
  )
}

export function detachAgent(graph: Project, id: string): Project {
  return syncAgents({
    ...graph,
    nodes: graph.nodes
      .filter((n) => n.id !== id)
      .map((n) =>
        n.data.agentId === id ? { ...n, hidden: false, data: { ...n.data, agentId: undefined } } : n,
      ),
    edges: graph.edges
      .filter((e) => e.source !== id && e.target !== id)
      .map((e) => ({ ...e, hidden: false })),
  })
}

// Adding a template creates fresh IDs. Never replace another Agent's content.
export function appendAgent(graph: Project, template: Project, name: string, note: string) {
  // A template can bring its own typed definitions. Keep existing project fields intact.
  const variables = [...(graph.variables ?? [])]
  for (const field of template.variables ?? []) {
    const existing = variables.find((v) => v.name === field.name)
    if (!existing) variables.push(field)
    else if (existing.type !== field.type) {
      let index = 2,
        name: string
      do {
        name = field.name.slice(0, 32) + ' ' + index++
      } while ([...variables, ...(template.variables ?? [])].some((v) => v.name === name))
      const renamed = { ...field, name }
      template = saveVariable(template, renamed, field.name)
      variables.push(renamed)
    }
  }
  if (variables.length) graph = { ...graph, variables }
  const oldBox = graph.nodes.length ? boxOf(graph.nodes.filter((n) => !n.hidden)) : null
  const box = boxOf(template.nodes)
  const dx = oldBox ? oldBox.x + oldBox.width + 200 - box.x : 0
  const dy = oldBox ? oldBox.y + (oldBox.height - box.height) / 2 + 24 - box.y : 0
  const ids = new Map(template.nodes.map((n) => [n.id, uid()]))
  const members = template.nodes.map((n) => ({
    ...block(ids.get(n.id)!, n.data.kind, { x: n.position.x + dx, y: n.position.y + dy }, n.data.name),
    data: {
      ...n.data,
      ...(n.data.failure?.target
        ? { failure: { ...n.data.failure, target: ids.get(n.data.failure.target) } }
        : {}),
    },
  }))
  const edges = template.edges.map((e) => ({
    ...e,
    id: uid(),
    source: ids.get(e.source)!,
    target: ids.get(e.target)!,
  }))
  return wrapAgent(
    { ...graph, nodes: [...graph.nodes, ...members], edges: [...graph.edges, ...edges] },
    members,
    name,
    note,
  )
}

export function basicFlow(): Project {
  return {
    name: t('空白流程'),
    nodes: [block('s', 'start', { x: 0, y: 0 }), block('e', 'end', { x: 0, y: 194 })],
    edges: [link('s', 'e')],
  }
}

export function toggleFold(graph: Project, id: string) {
  const updated = syncAgents({
    ...graph,
    nodes: graph.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, folded: !n.data.folded } } : n)),
  })
  return graph.nodes.find((n) => n.id === id)?.data.folded ? makeRoom(updated, id) : updated
}

export function checkGraph(graph: Project) {
  const frames = agentsOf(graph)
  if (!frames.length) return checkFlow(graph)
  const errors: Issue[] = frames.flatMap((agent) =>
    checkFlow(agentFlow(graph, agent)).map((issue) => ({
      ...issue,
      message: title(agent.data) + ' · ' + issue.message,
      node: agent.data.folded || (!issue.node && !issue.edge) ? agent.id : issue.node,
    })),
  )
  const { steps, reachable, loop } = systemPlan(graph)
  if (loop)
    errors.push({ edge: loop.id, message: t('Agent 之间存在无条件循环，请为回到上游的连线设置交接条件。') })
  for (const { agent, mode, outgoing } of steps) {
    if (!reachable.has(agent.id))
      errors.push({
        node: agent.id,
        message: title(agent.data) + t(' · 无法从入口到达，请从没有入线的 Agent 接入。'),
      })
    if (mode !== 'conditional') continue
    const seen = new Set<string>()
    for (const e of outgoing) {
      const condition = e.data?.condition?.trim()
      if (!condition || seen.has(condition))
        errors.push({
          edge: e.id,
          message:
            title(agent.data) +
            (condition ? t(' · 交接条件重复，请区分各条路径。') : t(' · 请填写条件路由的交接条件。')),
        })
      if (condition) seen.add(condition)
    }
  }
  const rest = graph.nodes.filter(loose)
  return rest.length ? [...errors, ...checkFlow(subset(graph, rest))] : errors
}

export function layout(graph: Project): Project {
  const frames = agentsOf(graph)
  if (!frames.length) return layoutFlow(graph)
  const positions = new Map<string, Block['position']>()
  let left = 0
  function arrange(members: Block[], frame?: Block) {
    if (!members.length) {
      if (frame) {
        positions.set(frame.id, { x: left, y: 0 })
        left += frame.width! + 130
      }
      return
    }
    const nodes = layoutFlow(subset(graph, members)).nodes
    const box = memberBounds(nodes, graph.edges)
    const width = frame ? frameWidth(frame.data.folded, box.width) : box.width
    for (const n of nodes)
      positions.set(n.id, {
        x: left + (width - box.width) / 2 + n.position.x - box.x,
        y: n.position.y - box.y - box.height / 2 + (frame ? 24 : 0),
      })
    left += width + 184
  }
  frames.forEach((frame) =>
    arrange(
      graph.nodes.filter((n) => n.data.agentId === frame.id),
      frame,
    ),
  )
  arrange(graph.nodes.filter(loose))
  return syncAgents({
    ...graph,
    nodes: graph.nodes.map((n) => ({ ...n, position: positions.get(n.id) ?? n.position })),
  })
}

export function insertOnLink(graph: Project, node: Block, edge: Link) {
  const source = graph.nodes.find((n) => n.id === edge.source)!
  if (isAgent(source)) return graph
  const member = { ...node, data: { ...node.data, agentId: source.data.agentId } }
  const next = { ...link(node.id, edge.target), targetHandle: edge.targetHandle }
  return layout({
    ...graph,
    nodes: [...graph.nodes, member],
    edges: graph.edges.flatMap((e) =>
      e.id === edge.id ? [{ ...e, target: node.id, targetHandle: undefined, selected: false }, next] : [e],
    ),
  })
}
