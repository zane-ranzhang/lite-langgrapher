import { recoveryLinks } from './controls.ts'
import type { Step, Project, LinkData, Issue, Block, Link } from './graph.ts'
import { t } from './i18n.ts'

export const types = ['text', 'number', 'boolean', 'list', 'object'] as const
export type ValueType = (typeof types)[number]
export type Variable = { name: string; type: ValueType; description?: string }
export const typeName = (type: ValueType) =>
  ({
    text: t('文本'),
    number: t('数字'),
    boolean: t('布尔值'),
    list: t('列表'),
    object: t('对象'),
  })[type]
export const operators = () => ({
  eq: t('等于'),
  ne: t('不等于'),
  gt: t('大于'),
  ge: t('大于等于'),
  lt: t('小于'),
  le: t('小于等于'),
  contains: t('包含'),
  yes: t('为真'),
  no: t('为假'),
  exists: t('有值'),
  missing: t('无值'),
})
export type Op = keyof ReturnType<typeof operators>
export type Test = { variable: string; op: Op; value: string }
export type Rule = { mode: 'all' | 'any' | 'default' | 'text'; tests: Test[] }
export function allowed(type?: ValueType): Op[] {
  const byType: Record<ValueType, Op[]> = {
    text: ['eq', 'ne', 'contains'],
    number: ['eq', 'ne', 'gt', 'ge', 'lt', 'le'],
    boolean: ['yes', 'no'],
    list: ['contains'],
    object: [],
  }
  return [...byType[type ?? 'text'], 'exists', 'missing']
}
export const needsValue = (op: Op) => !['yes', 'no', 'exists', 'missing'].includes(op)
export const isExpression = (rule?: Rule) => rule?.mode === 'all' || rule?.mode === 'any'
export function edgeLabel(data?: LinkData) {
  const rule = data?.rule
  if (!rule || rule.mode === 'text') return data?.caption.trim() ?? ''
  if (rule.mode === 'default') return t('默认路径')
  const symbols: Partial<Record<Op, string>> = { eq: '=', ne: '≠', gt: '>', ge: '≥', lt: '<', le: '≤' }
  return rule.tests
    .map(({ variable, op, value }) =>
      variable
        ? [variable, symbols[op] ?? operators()[op], needsValue(op) ? value : ''].filter(Boolean).join(' ')
        : t('选择变量'),
    )
    .join(rule.mode === 'all' ? t(' 且 ') : t(' 或 '))
}

// References use the business name as the State key. Names are never Python identifiers.
export const validName = (name: string) =>
  name.length <= 40 &&
  name.trim() === name &&
  /^[\p{L}\p{N}_][\p{L}\p{N}_ .-]*$/u.test(name) &&
  !/^(user_input|handoff|[a-z]+_\d+(_result)?|__.*__)$/.test(name)
export const tokenPattern = /\{\{([^{}\r\n]+)\}\}/g
export function inPrompt(data: Step) {
  return data.kind === 'llm'
    ? [...new Set(Array.from(data.note.matchAll(tokenPattern), (m) => m[1].trim()))]
    : []
}
export const reads = (data: Step) => [...new Set([...(data.inputs ?? []), ...inPrompt(data)])]
export const writes = (data: Step) =>
  data.structured || data.kind === 'start' ? (data.outputs ?? []) : data.output ? [data.output] : []
export function usage(project: Project, name: string, includeInactive = false) {
  const writers = project.nodes.filter(
    ({ data }) =>
      writes(data).includes(name) ||
      (includeInactive && (data.outputs?.includes(name) || data.output === name)),
  )
  const readers = project.nodes.filter(
    (n) =>
      reads(n.data).includes(name) ||
      project.edges.some(
        (e) =>
          e.source === n.id &&
          (includeInactive || isExpression(e.data?.rule)) &&
          e.data?.rule?.tests.some((test) => test.variable === name),
      ),
  )
  return { writers, readers }
}
export function referencedVariables(project: Project, nodes: Block[], edges: Link[]) {
  const names = new Set(nodes.flatMap(({ data }) => [...reads(data), ...(data.outputs ?? []), data.output]))
  for (const e of edges) for (const test of e.data?.rule?.tests ?? []) names.add(test.variable)
  return project.variables?.filter((v) => names.has(v.name))
}
export function renameInPrompt(text: string, old: string, name: string) {
  return text.replace(tokenPattern, (match, key: string) => (key.trim() === old ? '{{' + name + '}}' : match))
}

export function saveVariable(graph: Project, variable: Variable, old?: string): Project {
  const variables = old
    ? graph.variables!.map((v) => (v.name === old ? variable : v))
    : [...(graph.variables ?? []), variable]
  if (!old || variable.name === old) return { ...graph, variables }
  const rename = (name: string) => (name === old ? variable.name : name)
  return {
    ...graph,
    variables,
    nodes: graph.nodes.map((n) => {
      const d = n.data
      return {
        ...n,
        data: {
          ...d,
          inputs: d.inputs?.map(rename),
          outputs: d.outputs?.map(rename),
          output: d.output && rename(d.output),
          note: d.kind === 'llm' ? renameInPrompt(d.note, old, variable.name) : d.note,
        },
      }
    }),
    edges: graph.edges.map((e) => {
      const rule = e.data?.rule
      return rule
        ? {
            ...e,
            data: {
              ...e.data!,
              rule: {
                ...rule,
                tests: rule.tests.map((test) => ({ ...test, variable: rename(test.variable) })),
              },
            },
          }
        : e
    }),
  }
}
export function testValid(test: Test, variable?: Variable) {
  if (!variable || !allowed(variable.type).includes(test.op)) return false
  if (!needsValue(test.op)) return true
  return !!test.value.trim() && (variable.type !== 'number' || Number.isFinite(Number(test.value)))
}
export function stateIssues(graph: Project): Issue[] {
  const issues: Issue[] = []
  const variables = new Map(graph.variables?.map((v) => [v.name, v]))
  const parents = new Map<string, string[]>()
  const writers = new Map<string, string[]>()
  for (const e of [...graph.edges, ...recoveryLinks(graph)]) {
    if (!parents.has(e.target)) parents.set(e.target, [])
    parents.get(e.target)!.push(e.source)
  }
  for (const n of graph.nodes)
    for (const name of writes(n.data)) {
      if (!writers.has(name)) writers.set(name, [])
      writers.get(name)!.push(n.id)
    }
  // A possible upstream writer is sufficient for a design draft.
  for (const { id: node, data } of graph.nodes) {
    if (data.structured && !data.outputs?.length)
      issues.push({ node, message: t('「{name}」尚未添加结构化输出字段。', { name: data.name }) })
    const required = new Set(reads(data))
    for (const e of graph.edges) {
      const rule = e.data?.rule
      if (e.source === node && isExpression(rule))
        for (const term of rule!.tests) {
          if (term.variable && term.op !== 'missing' && term.op !== 'exists') required.add(term.variable)
        }
    }
    if (!required.size) continue
    const upstream = new Set(parents.get(node))
    for (const id of upstream) if (id !== node) for (const prev of parents.get(id) ?? []) upstream.add(prev)
    upstream.delete(node)
    for (const name of required) {
      if (!variables.has(name))
        issues.push({ node, message: t('找不到变量「{name}」，请添加变量或修改引用。', { name }) })
      else if (!writers.get(name)?.some((id) => upstream.has(id)))
        issues.push({
          node,
          message: t('「{name}」没有上游写入，请绑定开始节点或前序节点的输出。', { name }),
        })
    }
  }
  for (const e of graph.edges) {
    const rule = e.data?.rule
    if (isExpression(rule) && !rule!.tests.every((test) => testValid(test, variables.get(test.variable))))
      issues.push({ edge: e.id, message: t('请补全分支中的变量、比较方式和值。') })
  }
  return issues
}

// Keep unfinished rules editable when a draft is saved and reopened.
export function validVariables(vars: Variable[]) {
  return (
    Array.isArray(vars) &&
    vars.every(
      (v) =>
        v &&
        typeof v.name === 'string' &&
        validName(v.name) &&
        types.includes(v.type) &&
        (v.description === undefined || (typeof v.description === 'string' && v.description.length <= 240)),
    ) &&
    new Set(vars.map((v) => v.name)).size === vars.length
  )
}
export function validRule(rule: Rule, names: Set<string>) {
  return (
    !!rule &&
    ['text', 'default', 'all', 'any'].includes(rule.mode) &&
    Array.isArray(rule.tests) &&
    (!isExpression(rule) || rule.tests.length > 0) &&
    rule.tests.every(
      (test) =>
        test &&
        (test.variable === '' || names.has(test.variable)) &&
        typeof test.op === 'string' &&
        Object.hasOwn(operators(), test.op) &&
        typeof test.value === 'string' &&
        test.value.length <= 120,
    )
  )
}
