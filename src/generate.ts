import { policyText, redirect, joinText } from './controls.ts'
import {
  stateSchema,
  startingValues,
  selectResults,
  contextCode,
  outputSchema,
  resultCode,
  promptCode,
  branchCode,
} from './stateCode.ts'
import { edgeLabel } from './state.ts'
import { t } from './i18n.ts'
import {
  agentFlow,
  agentsOf,
  exportScopes,
  systemPlan,
  dispatchModes,
  handoffCaption,
  loose,
  isAgent,
  catalog,
  checkGraph,
  terminal,
  title,
  type Project,
  type Step,
} from './model.ts'

// Escape Mermaid's markup, string delimiters, and HTML entity characters in user text.
const escapeLabel = (value: string) =>
  value.replace(/[\r\n]+/g, ' ').replace(/["#&<>|`\\]/gu, (char) => '#' + char.charCodeAt(0) + ';')

const comment = (v: string) => singleLine(v).replaceAll('%', '％')
const arrow = (source: string, target: string, caption?: string) =>
  source + ' -->' + (caption ? '|"' + escapeLabel(caption) + '"|' : '') + ' ' + target

function flowLines({ nodes, edges, name, note }: Project, prefix = '') {
  const lines: string[] = []
  if (note !== undefined && !prefix) lines.push('%% Agent · ' + comment(name))
  if (note?.trim()) lines.push(t('%% 备注 · ') + comment(note))
  const keys = new Map(nodes.map((n, i) => [n.id, prefix + 'N' + (i + 1)]))
  for (const { id, data } of nodes) {
    const policy = data.failure
    const details = [
      title(data),
      data.kind === 'join'
        ? joinText(data.join)
        : data.kind === 'parallel' && title(data) !== catalog.parallel.title
          ? catalog.parallel.title
          : '',
      policy
        ? policyText(policy) +
          ' · ' +
          (policy.action === 'stop'
            ? t('终止流程')
            : policy.action === 'skip'
              ? t('跳过当前步骤')
              : t('失败后转交'))
        : '',
    ]
    const text = '"' + escapeLabel(details.filter(Boolean).join(' · ')) + '"'
    const shape = terminal(data.kind)
      ? '([' + text + '])'
      : data.kind === 'branch'
        ? '{' + text + '}'
        : '[' + text + ']'
    lines.push(keys.get(id) + shape + ':::c_' + data.kind)
  }
  if (!nodes.length && prefix) lines.push(prefix + 'empty["' + t('待添加节点') + '"]')
  lines.push('')
  for (const e of edges) lines.push(arrow(keys.get(e.source)!, keys.get(e.target)!, edgeLabel(e.data)))
  for (const n of nodes) {
    const target = redirect(n.data)
    if (target && keys.has(target))
      lines.push(keys.get(n.id) + ' -.->|"' + t('失败后转交') + '"| ' + keys.get(target))
  }
  return lines
}

const indent = (lines: string[]) => lines.map((line) => (line ? '    ' + line : ''))

export type MermaidLayout = 'auto' | 'TD' | 'LR' | 'mixed'
type Direction = 'TD' | 'LR' | 'RL' | 'BT'

// One vote per connection so a long feedback edge doesn't dominate a flow.
function inferDirection(nodes: Project['nodes'], edges: Project['edges']): Direction {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const center = (n: Project['nodes'][number]) => ({
    x: n.position.x + n.width! / 2,
    y: n.position.y + n.height! / 2,
  })
  const votes = { TD: 0, LR: 0, RL: 0, BT: 0 }
  for (const edge of edges) {
    const a = byId.get(edge.source),
      b = byId.get(edge.target)
    if (!a || !b) continue
    const from = center(a),
      to = center(b)
    const dx = to.x - from.x,
      dy = to.y - from.y
    const side =
      edge.sourceHandle ||
      (edge.targetHandle === 'left' ? 'right' : edge.targetHandle === 'right' ? 'left' : null)
    if (side === 'right') votes.LR++
    else if (side === 'left') votes.RL++
    else if (!side && Math.abs(dx) > Math.abs(dy)) votes[dx < 0 ? 'RL' : 'LR']++
    else votes[dy < 0 ? 'BT' : 'TD']++
  }
  if (votes.LR + votes.RL === votes.TD + votes.BT) {
    const xs = nodes.map((n) => center(n).x),
      ys = nodes.map((n) => center(n).y)
    if (Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys))
      return votes.RL > votes.LR ? 'RL' : 'LR'
  } else if (votes.LR + votes.RL > votes.TD + votes.BT) return votes.RL > votes.LR ? 'RL' : 'LR'
  return votes.BT > votes.TD ? 'BT' : 'TD'
}

export function mermaidDirection(project: Project, layout: MermaidLayout): Direction {
  if (layout === 'TD' || layout === 'LR') return layout
  const frames = agentsOf(project)
  if (layout === 'mixed' && frames.length > 1) return 'LR'
  return inferDirection(frames.length > 1 ? frames : project.nodes.filter((n) => !isAgent(n)), project.edges)
}

export function mermaid(project: Project, layout: MermaidLayout = 'auto') {
  const lines = ['flowchart ' + mermaidDirection(project, layout)]
  const { steps } = systemPlan(project)
  if (!steps.length) lines.push(...indent(flowLines(project)))
  else {
    const keys = new Map(steps.map(({ agent, key }) => [agent.id, key]))
    for (const choice of exportScopes(project).slice(1)) {
      const key = keys.get(choice.id) ?? 'draft'
      const name = key === 'draft' ? t('未分区流程') : choice.graph.name
      const inner = layout === 'mixed' && steps.length > 1 ? 'TD' : mermaidDirection(choice.graph, layout)
      lines.push(
        '    subgraph ' + key + ' ["' + escapeLabel(name) + '"]',
        '        direction ' + (inner === 'TD' ? 'TB' : inner),
        ...indent(indent(flowLines(choice.graph, key + '_'))),
        '    end',
        '',
      )
    }
    for (const { key, outgoing, mode } of steps) {
      for (const edge of outgoing) {
        if (edge.data?.payload?.trim()) lines.push(t('    %% 传递内容 · ') + comment(edge.data.payload))
        lines.push('    ' + arrow(key, keys.get(edge.target)!, handoffCaption(edge.data, mode)))
      }
    }
  }
  lines.push('')
  for (const kind of new Set(project.nodes.filter((n) => !isAgent(n)).map((n) => n.data.kind))) {
    const config = catalog[kind]
    lines.push(
      '    classDef c_' + kind + ' fill:' + config.light + ',stroke:' + config.color + ',color:#1e293b',
    )
  }
  return lines.join('\n')
}

const quote = (v: string) => JSON.stringify(v)
const singleLine = (value: string) => value.replace(/[\r\n]+/g, ' ')

function operation(data: Step, options: string[]) {
  const instruction = promptCode(data, data.note.trim() || title(data))
  const context = contextCode(data)
  switch (data.kind) {
    case 'llm':
      return (
        'call_llm(model=' +
        quote(data.model.trim() || t('待指定')) +
        ', prompt=' +
        instruction +
        ', state=' +
        context +
        (data.structured ? ', output_schema=Output' : '') +
        ')'
      )
    case 'parallel':
    case 'join':
      return 'dict(' + context + ')'
    case 'human':
      return 'interrupt({"request": ' + instruction + ', "context": ' + context + '})'
    case 'retriever':
      return 'retrieve(instruction=' + instruction + ', state=' + context + ')'
    case 'tool':
      return (
        'call_tool(name=' + quote(title(data)) + ', instruction=' + instruction + ', state=' + context + ')'
      )
    case 'branch':
      return 'choose_path(state, rule=' + instruction + ', options=' + JSON.stringify(options) + ')'
    default:
      return 'process(' + context + ', task=' + instruction + ')'
  }
}

function flowDefinition(project: Project, nested = false) {
  const { nodes, edges } = project
  const tasks = nodes.filter((n) => !terminal(n.data.kind))
  const start = nodes.find((n) => n.data.kind === 'start')
  const end = nodes.find((n) => n.data.kind === 'end')
  const keys = new Map(tasks.map(({ id, data }, i) => [id, data.kind + '_' + (i + 1)]))
  const ref = (id: string) =>
    nodes.some((n) => n.id === id && n.data.kind === 'start')
      ? 'START'
      : nodes.some((n) => n.id === id && n.data.kind === 'end')
        ? 'END'
        : quote(keys.get(id)!)
  const redirecting = (n: Project['nodes'][number]) =>
    !!redirect(n.data) && nodes.some((m) => m.id === redirect(n.data))
  const success = (id: string) => quote(keys.get(id) + '_success')
  const lines = [
    t('# 1. 共享状态，每个步骤写入独立字段'),
    ...stateSchema(project),
    '    user_input: str  # ' +
      singleLine(start ? title(start.data) : t('开始')) +
      ' · ' +
      singleLine(start?.data.note || t('用户输入')),
  ]
  if (nested) lines.push('    handoff: dict[str, Any]  # ' + t('以上游 Agent 编号为键的交接内容'))
  for (const n of tasks)
    lines.push(
      '    ' +
        keys.get(n.id) +
        '_result: ' +
        (n.data.kind === 'branch' ? 'str' : 'Any') +
        '  # ' +
        singleLine(title(n.data)),
    )
  lines.push('', t('# 2. 节点逻辑'))
  const labels = new Map<string, string>()
  for (const { id, data } of tasks) {
    const key = keys.get(id)!
    const used = new Set<string>()
    const options = edges
      .filter((e) => e.source === id)
      .map((e, i) => {
        let label = edgeLabel(e.data) || t('路径 ') + (i + 1)
        while (used.has(label)) label += t('（待修改）')
        used.add(label)
        labels.set(e.id, label)
        return label
      })
    const failure = data.failure
    const expr = operation(data, options)
    const result = resultCode(data, key)
    const routed = redirecting(tasks.find((n) => n.id === id)!)
    const call = failure
      ? 'run_with_retry(lambda: ' +
        expr +
        ', timeout_seconds=' +
        failure.timeout +
        ', retries=' +
        failure.retries +
        ', delay_seconds=' +
        failure.delay +
        ')'
      : expr
    const invoke =
      routed || failure?.action === 'skip'
        ? [
            '    try:',
            '        result = ' + call,
            '    except Exception:',
            routed ? '        return Command(goto=' + ref(redirect(data)!) + ')' : '        return {}',
          ]
        : ['    result = ' + call]
    lines.push(
      '# ' + singleLine(title(data)) + ' · ' + catalog[data.kind].title,
      'def ' + key + '(state: State):',
      ...outputSchema(project, data),
      ...(data.kind === 'branch' &&
      edges.some((e) => e.source === id && e.data?.rule && e.data.rule.mode !== 'text')
        ? branchCode(
            project,
            data,
            edges.filter((e) => e.source === id),
            labels,
          )
        : (data.kind === 'parallel' || data.kind === 'join') && !data.output
          ? []
          : invoke),
      routed
        ? '    return Command(update=' + result.slice('    return '.length) + ', goto=' + success(id) + ')'
        : (data.kind === 'parallel' || data.kind === 'join') && !data.output
          ? '    return {}'
          : result,
      '',
    )
  }
  lines.push(t('# 3. 注册节点'), 'builder = StateGraph(State)')
  for (const { id } of tasks) lines.push('builder.add_node(' + ref(id) + ', ' + keys.get(id) + ')')
  lines.push('', t('# 4. 流程连线，普通节点的多条出线并行执行'))
  for (const n of tasks.filter(redirecting))
    lines.push('builder.add_node(' + success(n.id) + ', lambda state: {})')
  const from = (id: string) => (redirecting(nodes.find((n) => n.id === id)!) ? success(id) : ref(id))
  const joins = new Set<string>()
  const arrivals = new Map<string, string>()
  for (const n of tasks.filter((n) => n.data.kind === 'join')) {
    const incoming = edges.filter((e) => e.target === n.id)
    if (!incoming.length) continue
    joins.add(n.id)
    // A branch contributes to a barrier only when that particular route is taken.
    for (const e of incoming) {
      if (nodes.find((m) => m.id === e.source)?.data.kind !== 'branch') continue
      const signal = quote(keys.get(e.source) + '_to_' + keys.get(n.id))
      arrivals.set(e.id, signal)
      lines.push('builder.add_node(' + signal + ', lambda state: {})')
    }
    const sources = '[' + incoming.map((e) => arrivals.get(e.id) ?? from(e.source)).join(', ') + ']'
    const policy = n.data.join
    if (!policy || policy.mode === 'all') lines.push('builder.add_edge(' + sources + ', ' + ref(n.id) + ')')
    else
      lines.push(
        t('# add_join 为自定义协调器，每轮只放行一次，忽略迟到结果。'),
        'add_join(builder, sources=' +
          sources +
          ', target=' +
          ref(n.id) +
          ', mode=' +
          quote(policy.mode) +
          (policy.mode === 'count'
            ? ', count=' + policy.count
            : policy.mode === 'timeout'
              ? ', timeout_seconds=' + policy.timeout
              : '') +
          ')',
      )
  }
  for (const n of nodes) {
    const out = edges.filter((e) => e.source === n.id && (!joins.has(e.target) || arrivals.has(e.id)))
    if (n.data.kind === 'branch') {
      lines.push(
        'builder.add_conditional_edges(',
        '    ' + ref(n.id) + ',',
        '    lambda state: state["' + keys.get(n.id) + '_result"],',
        '    {',
      )
      for (const e of out)
        lines.push('        ' + quote(labels.get(e.id)!) + ': ' + (arrivals.get(e.id) ?? ref(e.target)) + ',')
      lines.push('    },', ')')
    } else {
      for (const e of out)
        lines.push(
          'builder.add_edge(' +
            from(e.source) +
            ', ' +
            ref(e.target) +
            ')' +
            (e.data?.caption ? '  # ' + singleLine(e.data.caption) : ''),
        )
    }
  }
  lines.push(
    '# ' +
      singleLine(end ? title(end.data) : t('结束')) +
      ' · ' +
      singleLine(end?.data.note || t('返回最终状态中的业务结果')),
  )
  return lines
}

type SystemStep = ReturnType<typeof systemPlan>['steps'][number]
const guarded = (step: SystemStep) =>
  step.mode === 'conditional' || step.outgoing.some((e) => e.data?.condition?.trim())

// A join needs an acknowledgement even from a branch skipped by a condition.
// Limit this to acyclic paths leading into a join. A feedback edge must never
// prevent the first invocation of the Agent that starts the loop.
function joinPlan(steps: SystemStep[]) {
  const byId = new Map(steps.map((s) => [s.agent.id, s]))
  const ordered = new Set<string>()
  const optional = new Set<string>()
  const joins = new Set<string>()
  for (let i = 0; i < steps.length; i++) {
    const before = ordered.size
    for (const { agent, incoming } of steps) {
      if (ordered.has(agent.id) || !incoming.every((e) => ordered.has(e.source))) continue
      ordered.add(agent.id)
      if (incoming.length > 1) joins.add(agent.id)
      if (incoming.some((e) => optional.has(e.source) || guarded(byId.get(e.source)!))) optional.add(agent.id)
    }
    if (ordered.size === before) break
  }
  const sync = new Set(joins)
  for (const id of sync) for (const e of byId.get(id)!.incoming) sync.add(e.source)
  const maySkip = new Set([...sync].filter((id) => optional.has(id)))
  return { joins, sync, maySkip }
}

function systemDefinition(project: Project) {
  const { steps, entries, loop } = systemPlan(project)
  const names = new Map(steps.map(({ agent, key }) => [agent.id, key]))
  const ref = (id: string) => quote(names.get(id)!)
  const { joins, sync, maySkip } = joinPlan(steps)
  const lines = [
    t('# 系统主图 · 每个 Agent 单独保存结果与发往下游的数据。'),
    t('# select_payload(result, fields) 按交接说明提取字段，matches_condition(result, rule) 实现业务判断。'),
    t('# 原始用户输入始终共享。仅将命中的交接内容传给下游。'),
    ...(project.nodes.some(loose) ? [t('# 未分区流程仅作草稿，不参与主图调度，可单独导出。')] : []),
    'class SystemState(TypedDict, total=False):',
    '    user_input: str',
  ]
  for (const { agent, key, outgoing } of steps) {
    lines.push(`    ${key}_result: dict[str, Any]  # ${singleLine(title(agent.data))}`)
    if (outgoing.length) lines.push(`    ${key}_outbox: dict[str, Any]`)
  }
  for (const step of steps) {
    const { key, agent, incoming, outgoing, mode } = step
    const flow = agentFlow(project, agent)
    lines.push('', t('# 子图 · ') + singleLine(flow.name))
    if (flow.note?.trim()) lines.push(t('# 备注 · ') + singleLine(flow.note))
    lines.push(
      `def build_${key}():`,
      ...indent(flowDefinition(flow, true)),
      '    return builder.compile()',
      '',
      `${key}_graph = build_${key}()`,
      '',
      `def run_${key}(state: SystemState):`,
      '    handoff = {}',
    )
    for (const e of incoming) {
      const from = names.get(e.source)!
      lines.push(
        `    if "${key}" in state.get("${from}_outbox", {}):`,
        `        handoff["${from}"] = state["${from}_outbox"]["${key}"]`,
      )
    }
    if (maySkip.has(agent.id)) {
      lines.push(
        t('    # 上游未命中时仅通知汇合点，不执行此 Agent。'),
        '    if not handoff:',
        outgoing.length ? `        return {"${key}_outbox": {}}` : '        return {}',
      )
    }
    lines.push(
      `    result = ${key}_graph.invoke({"user_input": state["user_input"], "handoff": handoff${startingValues(flow, true)}})`,
      ...indent(selectResults(flow)),
    )
    if (!outgoing.length) {
      lines.push(`    return {"${key}_result": result}`)
      continue
    }
    lines.push(`    # ${dispatchModes[mode]}`, '    outbox = {}')
    for (const [i, e] of outgoing.entries()) {
      const { caption, condition, payload } = e.data ?? { caption: '' }
      const target = ref(e.target)
      const fields = payload?.trim()
      if (caption.trim()) lines.push('    # ' + singleLine(caption))
      const assignment =
        `outbox[${target}] = ` +
        (fields
          ? `select_payload(result, fields=${quote(fields)})`
          : '{k: v for k, v in result.items() if k != "handoff"}')
      if (mode === 'conditional' || condition?.trim()) {
        const test = condition?.trim()
          ? `matches_condition(result, rule=${quote(condition.trim())})`
          : 'False'
        lines.push(
          `    ${mode === 'conditional' && i ? 'elif' : 'if'} ${test}:${condition?.trim() ? '' : t('  # 待填写交接条件')}`,
          '        ' + assignment,
        )
      } else lines.push('    ' + assignment)
    }
    lines.push(`    return {"${key}_result": result, "${key}_outbox": outbox}`)
  }
  lines.push('', t('# 主图调度 · 没有入线的 Agent 同时启动。'), 'builder = StateGraph(SystemState)')
  for (const { key } of steps) lines.push(`builder.add_node("${key}", run_${key})`)
  for (const { key } of entries) lines.push(`builder.add_edge(START, "${key}")`)
  for (const step of steps) {
    const { agent, key, outgoing, incoming } = step
    if (joins.has(agent.id)) {
      lines.push(
        t('# 等待并行路径全部完成'),
        `builder.add_edge([${incoming.map((e) => ref(e.source)).join(', ')}], "${key}")`,
      )
    }
    if (!outgoing.length) {
      lines.push(`builder.add_edge("${key}", END)`)
      continue
    }
    const dynamic = guarded(step) || maySkip.has(agent.id)
    const branches: string[] = []
    for (const e of outgoing) {
      if (joins.has(e.target)) continue
      if (!dynamic || sync.has(e.target)) lines.push(`builder.add_edge("${key}", ${ref(e.target)})`)
      else branches.push(ref(e.target))
    }
    if (branches.length) {
      const options = branches.join(', ')
      const selected =
        branches.length === outgoing.length
          ? `list(state["${key}_outbox"])`
          : `[k for k in state["${key}_outbox"] if k in [${options}]]`
      lines.push(
        'builder.add_conditional_edges(',
        `    "${key}",`,
        `    lambda state: ${selected} or [END],`,
        `    [${options}, END],`,
        ')',
      )
    }
  }
  if (!entries.length)
    lines.push('raise ValueError(' + quote(t('主图缺少入口，请先指定没有入线的 Agent。')) + ')')
  if (loop) lines.push('raise ValueError(' + quote(t('主图存在无条件循环，请先设置退出条件。')) + ')')
  return lines
}

export function pseudocode(project: Project) {
  const warnings = checkGraph(project)
  const system = agentsOf(project).length > 0
  const hasHuman = project.nodes.some((n) => n.data.kind === 'human' && (!system || !loose(n)))
  const lines = [
    '# ' + singleLine(project.name) + t(' · LangGraph Python 伪代码'),
    ...(project.note?.trim() ? [t('# 备注 · ') + singleLine(project.note)] : []),
    t('# 模型、检索、工具和业务函数为占位实现，需要接入实际服务。'),
    ...(project.variables?.length
      ? [t('# read_input 提供初始值。结构化调用需按 output_schema 返回字典。')]
      : []),
    ...warnings.map(({ message }) => t('# 待完善 · ') + singleLine(message)),
    '',
    'from typing import Any, TypedDict',
    'from langgraph.graph import StateGraph, START, END',
  ]
  if (!hasHuman && project.nodes.some((n) => redirect(n.data)))
    lines.push('from langgraph.types import Command')
  if (project.nodes.some((n) => n.data.failure))
    lines.push(t('# run_with_retry 需实现单次超时、间隔和重试，耗尽次数后抛出异常。'))
  if (hasHuman)
    lines.push(
      'from langgraph.types import interrupt, Command',
      'from langgraph.checkpoint.memory import InMemorySaver',
    )
  lines.push('')
  lines.push(...(system ? systemDefinition(project) : flowDefinition(project)))
  lines.push('', t('# 5. 编译与调用'))
  const initial = system ? '' : startingValues(project)
  if (hasHuman) {
    lines.push(
      'app = builder.compile(checkpointer=InMemorySaver())',
      'config = {"configurable": {"thread_id": "demo-1"}}',
      'result = app.invoke({"user_input": ' + quote(t('用户输入')) + initial + '}, config=config)',
      'while result.get("__interrupt__"):',
      '    reply = {item.id: wait_for_human(item.value) for item in result["__interrupt__"]}',
      '    result = app.invoke(Command(resume=reply), config=config)',
    )
  } else
    lines.push(
      'app = builder.compile()',
      'result = app.invoke({"user_input": ' + quote(t('用户输入')) + initial + '})',
    )
  if (!system) lines.push(...selectResults(project))
  return lines.join('\n')
}

export function download(name: string, blob: Blob) {
  const a = document.createElement('a')
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  a.href = URL.createObjectURL(blob)
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
