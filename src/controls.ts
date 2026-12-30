import { t } from './i18n.ts'
import type { Kind, Step, Block, Project, Link, Issue } from './graph.ts'

export type Join = { mode: 'all' | 'any' | 'count' | 'timeout'; count?: number; timeout?: number }
export type Failure = {
  timeout: number
  retries: number
  delay: number
  action: 'stop' | 'skip' | 'redirect'
  target?: string
}
export const canFail = (kind: Kind) => ['llm', 'tool', 'retriever', 'custom'].includes(kind)
const integer = (n: unknown, min: number, max: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
export const validJoin = (v: Join) =>
  !!v &&
  ['all', 'any', 'count', 'timeout'].includes(v.mode) &&
  (v.count === undefined ? v.mode !== 'count' : integer(v.count, 1, 10000)) &&
  (v.timeout === undefined ? v.mode !== 'timeout' : integer(v.timeout, 1, 86400))
export const validFailure = (v: Failure) =>
  !!v &&
  integer(v.timeout, 1, 86400) &&
  integer(v.retries, 0, 100) &&
  integer(v.delay, 0, 86400) &&
  ['stop', 'skip', 'redirect'].includes(v.action) &&
  (v.target === undefined || typeof v.target === 'string')
export function joinText(join?: Join) {
  switch (join?.mode) {
    case 'any':
      return t('任一完成')
    case 'count':
      return t('完成 {count} 条路径', { count: join.count! })
    case 'timeout':
      return t('最多等待 {seconds} 秒', { seconds: join.timeout! })
    default:
      return t('等待全部完成')
  }
}
export function policyText(policy: Failure) {
  return t('{seconds} 秒 · 重试 {count} 次', { seconds: policy.timeout, count: policy.retries })
}
export function redirect(data: Step) {
  return data.failure?.action === 'redirect' ? data.failure.target : undefined
}
export function recoveryLinks(graph: Project): Link[] {
  return graph.nodes.flatMap((n) => {
    const target = redirect(n.data)
    if (
      !target ||
      !graph.nodes.some(
        (m) =>
          m.id === target &&
          m.data.kind !== 'agent' &&
          m.data.kind !== 'start' &&
          m.data.agentId === n.data.agentId,
      )
    )
      return []
    return [
      {
        id: 'failure:' + n.id,
        source: n.id,
        target,
        type: 'link',
        sourceHandle: 'right',
        targetHandle: 'right',
        selectable: false,
        deletable: false,
        hidden: n.hidden,
        data: { caption: t('失败后转交'), recovery: true },
      },
    ]
  })
}
export function controlIssues(graph: Project): Issue[] {
  const issues: Issue[] = []
  for (const { id: node, data } of graph.nodes) {
    const name = data.name
    const incoming = graph.edges.filter((e) => e.target === node)
    const outgoing = graph.edges.filter((e) => e.source === node)
    if (data.kind === 'parallel' && outgoing.length < 2)
      issues.push({ node, message: t('「{name}」需要至少两条并行路径。', { name }) })
    if (data.kind === 'join') {
      if (incoming.length < 2) issues.push({ node, message: t('「{name}」需要至少两条汇入路径。', { name }) })
      if (data.join?.mode === 'count' && data.join.count! > incoming.length)
        issues.push({ node, message: t('「{name}」的完成数量超过汇入路径数。', { name }) })
      if (
        (!data.join || data.join.mode === 'all') &&
        incoming.some((e) => graph.nodes.find((n) => n.id === e.source)?.data.kind === 'branch')
      )
        issues.push({ node, message: t('「{name}」直接等待条件分支，未命中的路径可能无法到达。', { name }) })
    }
    if (data.failure?.action === 'redirect') {
      const target = redirect(data)
      if (
        !target ||
        !graph.nodes.some(
          (n) =>
            n.id === target && target !== node && n.data.kind !== 'start' && n.data.agentId === data.agentId,
        )
      )
        issues.push({ node, message: t('请为「{name}」设置有效的异常处理节点。', { name }) })
      else if (outgoing.some((e) => e.target === target))
        issues.push({ node, message: t('「{name}」的异常路径和正常路径指向同一节点。', { name }) })
    }
  }
  return issues
}
export function handleRemovedTargets(nodes: Block[], deleted: Set<string>) {
  return nodes.map((n) =>
    n.data.failure?.target && deleted.has(n.data.failure.target)
      ? { ...n, data: { ...n.data, failure: { ...n.data.failure, target: undefined } } }
      : n,
  )
}
