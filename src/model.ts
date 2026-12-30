import { joinText, canFail, validJoin, validFailure, policyText } from './controls.ts'
import { tokenPattern, edgeLabel, validVariables, validRule, type Variable } from './state.ts'
import { t } from './i18n.ts'
export * from './graph.ts'
export * from './agents.ts'
import {
  catalog,
  block,
  nodeWidth,
  terminal,
  link,
  dispatchModes,
  type Project,
  type Block,
  type Link,
  type LinkData,
  type Kind,
} from './graph.ts'
import { sameScope, syncAgents } from './agents.ts'
export function usesState(graph: Project) {
  return (
    !!graph.variables?.length ||
    graph.nodes.some(
      (n) => !!(n.data.inputs?.length || n.data.structured || n.data.outputs?.length || n.data.output),
    ) ||
    graph.edges.some((e) => !!e.data?.rule)
  )
}
// The previous editor accepts v4. Materialize rule labels and leave the live project untouched.
export function legacyJSON(graph: Project) {
  const nodes = graph.nodes.map((n) => {
    const { inputs, output, outputs, structured, failure, join, ...data } = n.data
    if (data.kind === 'join' || data.kind === 'parallel') {
      data.note = [data.note, data.kind === 'join' ? joinText(join) : t('并行分发')]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 5000)
      data.kind = 'custom'
    }
    if (failure)
      data.note = [data.note, t('异常处理'), policyText(failure), failure.action, failure.target]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 5000)
    if (data.kind === 'llm')
      data.note = data.note.replace(tokenPattern, (match, key: string) =>
        graph.variables?.some((v) => v.name === key.trim()) ? '[' + key.trim() + ']' : match,
      )
    return { ...n, data }
  })
  const edges = graph.edges.map((e) =>
    e.data?.rule ? { ...e, data: { caption: edgeLabel(e.data).slice(0, 120) } } : e,
  )
  return serialize({ name: graph.name, nodes, edges })
}

// Only persist the editable data. Reconstruct all React Flow properties on read.
export function serialize(graph: Project) {
  return JSON.stringify(
    {
      version: graph.nodes.some((n) => n.data.failure || ['parallel', 'join'].includes(n.data.kind))
        ? 6
        : usesState(graph)
          ? 5
          : 4,
      variables: graph.variables?.length ? graph.variables : undefined,
      name: graph.name,
      nodes: graph.nodes.map(({ id, position, data }) => ({ id, position, data })),
      edges: graph.edges.map(({ id, source, target, data, sourceHandle, targetHandle }) => ({
        sourceHandle,
        targetHandle,
        id,
        source,
        target,
        rule: data?.rule,
        caption: data?.caption ?? '',
        mode: data?.mode,
        condition: data?.condition,
        payload: data?.payload,
      })),
    },
    null,
    2,
  )
}

// Keep old placeholders and all their connections when opening a saved workflow.
export function decodeProjectFile(raw: string) {
  const p = JSON.parse(raw)
  if (Array.isArray(p?.nodes)) {
    for (const node of p.nodes) {
      if (node?.data?.kind === 'subgraph') node.data.kind = 'custom'
    }
  }
  return p
}

export function parseProject(raw: string): Project {
  const p = decodeProjectFile(raw)
  const ids = new Set<string>()
  const kinds = new Map<string, Kind>()
  const pairs = new Set<string>()
  const ensure = (ok: boolean) => {
    if (!ok) throw new Error(t('无效的流程文件'))
  }
  const validText = (t: unknown, max: number) => typeof t === 'string' && t.length <= max
  function checkId(id: string) {
    ensure(
      typeof id === 'string' &&
        /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(id) &&
        !ids.has(id) &&
        !(id in Object.prototype),
    )
    ids.add(id)
  }
  ensure(
    [1, 2, 3, 4, 5, 6].includes(p.version) &&
      validText(p.name, 60) &&
      p.name.trim() &&
      Array.isArray(p.nodes) &&
      Array.isArray(p.edges),
  )
  const variables: Variable[] = p.version >= 5 && p.variables !== undefined ? p.variables : []
  ensure(validVariables(variables))
  const names = new Set(variables.map((v) => v.name))
  const refs = (values: string[]) =>
    Array.isArray(values) && values.every((v) => names.has(v)) && new Set(values).size === values.length
  const nodes: Block[] = p.nodes.map(({ id, data, position }: Block) => {
    checkId(id)
    ensure(typeof data.kind === 'string' && Object.hasOwn(catalog, data.kind))
    ensure(data.agentId === undefined || (typeof data.agentId === 'string' && data.kind !== 'agent'))
    ensure(data.folded === undefined || (data.kind === 'agent' && typeof data.folded === 'boolean'))
    if (p.version === 1) ensure(!terminal(data.kind) || !Array.from(kinds.values()).includes(data.kind))
    ensure(validText(data.name, 60) && validText(data.note, 5000) && validText(data.model, 60))
    ensure(Number.isFinite(position.x) && Number.isFinite(position.y))
    kinds.set(id, data.kind)
    const n = block(id, data.kind, { x: position.x, y: position.y }, data.name, data.note, data.model)
    if (p.version >= 5) {
      if (data.inputs !== undefined) {
        ensure(!['agent', 'start'].includes(data.kind) && refs(data.inputs))
        n.data.inputs = data.inputs
      }
      if (data.structured !== undefined) {
        ensure(data.kind === 'llm' && typeof data.structured === 'boolean')
        n.data.structured = data.structured
      }
      if (data.outputs !== undefined) {
        ensure(['start', 'llm'].includes(data.kind) && refs(data.outputs))
        n.data.outputs = data.outputs
      }
      if (data.output !== undefined) {
        ensure(!['agent', 'branch', 'start', 'end'].includes(data.kind) && names.has(data.output))
        n.data.output = data.output
      }
    }
    if (data.join !== undefined) {
      ensure(data.kind === 'join' && validJoin(data.join))
      n.data.join = data.join
    }
    if (data.failure !== undefined) {
      ensure(canFail(data.kind) && validFailure(data.failure))
      n.data.failure = data.failure
    }
    if (data.remark !== undefined) {
      ensure(validText(data.remark, 5000))
      n.data.remark = data.remark
    }
    // Older projects store the left edge of 236px cards and 148px terminals.
    // Expand the horizontal spacing once, keeping nodes in the same columns.
    if (p.version < 4 && data.kind !== 'agent') {
      const oldCenter = position.x + (terminal(data.kind) ? 148 : 236) / 2
      n.position.x = oldCenter * (nodeWidth / 236) - n.width! / 2
      ensure(Number.isFinite(n.position.x))
    }
    if (data.agentId !== undefined) n.data.agentId = data.agentId
    if (data.folded !== undefined) n.data.folded = data.folded
    return n
  })
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const n of nodes) if (n.data.agentId !== undefined) ensure(kinds.get(n.data.agentId) === 'agent')
  for (const n of nodes) {
    const target = n.data.failure?.target
    if (target)
      ensure(
        byId.has(target) &&
          target !== n.id &&
          byId.get(target)!.data.kind !== 'start' &&
          sameScope(n, byId.get(target)!),
      )
  }
  const edges = p.edges.map(
    ({
      id,
      source,
      target,
      caption,
      rule,
      sourceHandle,
      targetHandle,
      mode,
      condition,
      payload,
    }: Link & LinkData) => {
      checkId(id)
      const key = source + '/' + target
      ensure(kinds.has(source) && kinds.has(target) && source !== target && !pairs.has(key))
      ensure(kinds.get(source) !== 'end' && kinds.get(target) !== 'start' && validText(caption, 120))
      pairs.add(key)
      ensure(sameScope(byId.get(source)!, byId.get(target)!))
      ensure(!sourceHandle || ['left', 'right', 'bottom'].includes(sourceHandle))
      ensure(!targetHandle || ['left', 'right', 'top'].includes(targetHandle))
      const edge = link(source, target, caption, id)
      if (p.version >= 5 && rule !== undefined) {
        ensure(kinds.get(source) === 'branch' && validRule(rule, names))
        edge.data!.rule = rule
      }
      if (mode !== undefined || condition !== undefined || payload !== undefined) {
        ensure(kinds.get(source) === 'agent')
        if (mode !== undefined) {
          ensure(typeof mode === 'string' && Object.hasOwn(dispatchModes, mode))
          edge.data!.mode = mode
        }
        if (condition !== undefined) {
          ensure(validText(condition, 120))
          edge.data!.condition = condition
        }
        if (payload !== undefined) {
          ensure(validText(payload, 1000))
          edge.data!.payload = payload
        }
      }
      if (sourceHandle) edge.sourceHandle = sourceHandle
      if (targetHandle) edge.targetHandle = targetHandle
      return edge
    },
  )
  return syncAgents({ name: p.name, nodes, edges, ...(variables.length ? { variables } : {}) })
}
