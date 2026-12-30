import { t } from './i18n.ts'
import type { Project, Step, Link } from './graph.ts'
import { tokenPattern, reads, writes, isExpression, testValid, type Test, type ValueType } from './state.ts'

const q = (s: string) => JSON.stringify(s)
const pyType: Record<ValueType, string> = {
  text: 'str',
  number: 'float',
  boolean: 'bool',
  list: 'list[Any]',
  object: 'dict[str, Any]',
}
const fieldType = (graph: Project, name: string) => {
  const v = graph.variables?.find((v) => v.name === name)
  return v ? pyType[v.type] : 'Any'
}

// Functional TypedDict syntax accepts display names containing spaces, Unicode or Python keywords.
export function stateSchema(project: Project) {
  if (!project.variables?.length) return ['class State(TypedDict, total=False):']
  return [
    'Variables = TypedDict("Variables", {',
    ...project.variables.map(
      (v) =>
        '    ' +
        q(v.name) +
        ': ' +
        pyType[v.type] +
        ',' +
        (v.description ? '  # ' + v.description.replace(/[\r\n]+/g, ' ') : ''),
    ),
    '}, total=False)',
    '',
    'class State(Variables, total=False):',
  ]
}
export function startingValues(graph: Project, nested = false) {
  const names = graph.nodes.find((n) => n.data.kind === 'start')?.data.outputs ?? []
  return names
    .map(
      (name) =>
        ', ' +
        q(name) +
        ': read_input(' +
        q(name) +
        ', ' +
        fieldType(graph, name) +
        (nested ? ', handoff=handoff' : '') +
        ')',
    )
    .join('')
}
export function selectResults(graph: Project) {
  const outputs = graph.nodes.find((n) => n.data.kind === 'end')?.data.inputs
  return outputs?.length ? ['result = {key: result[key] for key in ' + JSON.stringify(outputs) + '}'] : []
}
export function promptCode(data: Step, source: string) {
  if (data.kind !== 'llm') return q(source)
  let offset = 0
  const parts: string[] = []
  for (const match of source.matchAll(tokenPattern)) {
    if (offset < match.index!) parts.push(q(source.slice(offset, match.index)))
    parts.push('str(state[' + q(match[1].trim()) + '])')
    offset = match.index! + match[0].length
  }
  if (offset < source.length || !parts.length) parts.push(q(source.slice(offset)))
  return parts.join(' + ')
}
export function contextCode(data: Step) {
  const names = reads(data)
  return names.length ? '{key: state[key] for key in ' + JSON.stringify(names) + '}' : 'state'
}
export function outputSchema(graph: Project, data: Step) {
  if (!data.structured) return []
  return [
    '    Output = TypedDict("Output", {',
    ...writes(data).map((name) => '        ' + q(name) + ': ' + fieldType(graph, name) + ','),
    '    })',
  ]
}
export function resultCode(data: Step, key: string) {
  const fields = writes(data).map(
    (name) => q(name) + ': ' + (data.structured ? 'result[' + q(name) + ']' : 'result'),
  )
  return '    return {' + [q(key + '_result') + ': result', ...fields].join(', ') + '}'
}
export function conditionCode(graph: Project, test: Test) {
  const v = graph.variables?.find((v) => v.name === test.variable)
  if (!testValid(test, v)) return 'False'
  const lhs = 'state.get(' + q(test.variable) + ')'
  const value = v?.type === 'number' ? String(Number(test.value)) : q(test.value)
  switch (test.op) {
    case 'yes':
      return lhs + ' is True'
    case 'no':
      return lhs + ' is False'
    case 'exists':
      return lhs + ' is not None'
    case 'missing':
      return lhs + ' is None'
    case 'contains':
      return '(' + lhs + ' is not None and ' + value + ' in ' + lhs + ')'
    default: {
      const op = { eq: '==', ne: '!=', gt: '>', ge: '>=', lt: '<', le: '<=' }[test.op]
      return '(' + lhs + ' is not None and ' + lhs + ' ' + op + ' ' + value + ')'
    }
  }
}
// Keep the original free-text chooser when all paths are descriptions.
// With explicit rules, evaluate in creation order. The fallback always runs last.
export function branchCode(graph: Project, data: Step, edges: Link[], labels: Map<string, string>) {
  const lines: string[] = []
  const fallback = edges.find((e) => e.data?.rule?.mode === 'default')
  for (const e of edges) {
    const rule = e.data?.rule
    if (rule?.mode === 'default') continue
    const label = q(labels.get(e.id)!)
    const test =
      rule && isExpression(rule)
        ? rule.tests.map((term) => conditionCode(graph, term)).join(rule.mode === 'all' ? ' and ' : ' or ')
        : 'matches_condition(state, rule=' + q([data.note, e.data?.caption].filter(Boolean).join(' · ')) + ')'
    lines.push('    ' + (lines.length ? 'elif' : 'if') + ' ' + test + ':', '        result = ' + label)
  }
  if (lines.length) lines.push('    else:')
  lines.push(
    (lines.length ? '        ' : '    ') +
      (fallback
        ? 'result = ' + q(labels.get(fallback.id)!)
        : 'raise ValueError(' + q(t('没有匹配路径，请补充条件或设置默认路径。')) + ')'),
  )
  return lines
}
