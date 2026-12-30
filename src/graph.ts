import { joinText, controlIssues, recoveryLinks, type Join, type Failure } from './controls.ts'
import { edgeLabel, stateIssues, type Rule, type Variable } from './state.ts'
import { t, translator, type Translator, getLocale } from './i18n.ts'
import dagre from '@dagrejs/dagre'
import type { Node, Edge, XYPosition } from '@xyflow/react'
import {
  Bot,
  GitFork,
  GitMerge,
  Play,
  Square,
  Sparkles,
  Wrench,
  BookOpenText,
  UserRoundCheck,
  Split,
  Braces,
} from 'lucide-react'

export const catalog = {
  agent: {
    title: 'Agent',
    get term() {
      return t('Agent 分区')
    },
    get hint() {
      return t('封装一段完整流程')
    },
    icon: Bot,
    color: '#4568ee',
    light: '#e9efff',
    get field() {
      return t('备注')
    },
    get detail() {
      return t('拖动分区标题可整体移动，点击折叠图标可切换视图。通过边框上的圆点连接其他 Agent。')
    },
  },
  start: {
    get title() {
      return t('开始')
    },
    term: 'START',
    get hint() {
      return t('接收输入，启动流程')
    },
    icon: Play,
    color: '#16b483',
    light: '#e3f9f1',
    get field() {
      return t('输入内容')
    },
    get detail() {
      return t('流程的入口。描述用户提供的信息，连到第一个需要执行的节点。每个流程只需一个入口。')
    },
  },
  end: {
    get title() {
      return t('结束')
    },
    term: 'END',
    get hint() {
      return t('返回结果，结束流程')
    },
    icon: Square,
    color: '#f05d6a',
    light: '#ffeaed',
    get field() {
      return t('返回内容')
    },
    get detail() {
      return t('流程的出口。描述最终交付给用户的内容，多条路径可以连接到同一个结束节点。')
    },
  },
  llm: {
    get title() {
      return t('模型调用')
    },
    term: 'LLM',
    get hint() {
      return t('理解意图，生成内容')
    },
    icon: Sparkles,
    color: '#4375fa',
    light: '#e7efff',
    get field() {
      return t('提示词')
    },
    get detail() {
      return t('用自然语言说明希望模型完成的任务。例如，判断问题类型，或根据检索结果生成一段答复。')
    },
  },
  tool: {
    get title() {
      return t('工具调用')
    },
    term: 'Tool',
    get hint() {
      return t('调用外部工具或 API')
    },
    icon: Wrench,
    color: '#8d60ee',
    light: '#f1eaff',
    get field() {
      return t('调用说明')
    },
    get detail() {
      return t('调用已有服务完成具体操作，例如根据订单号查询物流。写清需要的参数和预期结果。')
    },
  },
  retriever: {
    get title() {
      return t('知识检索')
    },
    term: 'Retriever',
    get hint() {
      return t('从知识库查找相关信息')
    },
    icon: BookOpenText,
    color: '#0cafa7',
    light: '#ddf8f6',
    get field() {
      return t('检索说明')
    },
    get detail() {
      return t('根据问题从知识库中找出相关资料，提供给后续节点作为回答依据。')
    },
  },
  human: {
    get title() {
      return t('人工介入')
    },
    term: 'Interrupt',
    get hint() {
      return t('暂停流程，等待人工处理')
    },
    icon: UserRoundCheck,
    color: '#ee649b',
    light: '#ffe9f2',
    get field() {
      return t('人工处理要求')
    },
    get detail() {
      return t('暂停自动执行，等待人员审核、补充信息或做出决定。收到人工结果后继续。')
    },
  },
  parallel: {
    get title() {
      return t('并行分发')
    },
    term: 'Fan-out',
    get hint() {
      return t('同时启动多条路径')
    },
    icon: GitFork,
    color: '#178ed0',
    light: '#e0f3ff',
    get field() {
      return t('分发说明')
    },
    get detail() {
      return t('连接多个后续节点，所有路径同时启动。可用汇合节点收集结果。')
    },
  },
  join: {
    get title() {
      return t('结果汇合')
    },
    term: 'Join',
    get hint() {
      return t('按策略汇总并行结果')
    },
    icon: GitMerge,
    color: '#7357e8',
    light: '#eeeaff',
    get field() {
      return t('汇合说明')
    },
    get detail() {
      return t('连接多条并行路径的最后一步，设置何时继续。')
    },
  },
  branch: {
    get title() {
      return t('条件分支')
    },
    term: 'Conditional edges',
    get hint() {
      return t('根据条件选择执行路径')
    },
    icon: Split,
    color: '#f59a25',
    light: '#fff2dd',
    get field() {
      return t('判断依据')
    },
    get detail() {
      return t('根据已有信息选择一条路径。为每条出线填写不同的条件，并考虑未命中时的去向。')
    },
  },
  custom: {
    get title() {
      return t('自定义节点')
    },
    term: 'Node',
    get hint() {
      return t('定义业务逻辑或数据处理')
    },
    icon: Braces,
    color: '#647895',
    light: '#eef2f8',
    get field() {
      return t('处理逻辑')
    },
    get detail() {
      return t('用自己的话描述一段处理逻辑，例如将不同格式的数据整理成统一的表格。')
    },
  },
}

export type Kind = keyof typeof catalog
export const groups: { title: string; kinds: Kind[] }[] = [
  {
    get title() {
      return t('基础组件')
    },
    kinds: ['start', 'end'],
  },
  {
    get title() {
      return t('功能节点')
    },
    kinds: ['llm', 'tool', 'retriever', 'human'],
  },
  {
    get title() {
      return t('流程控制')
    },
    kinds: ['branch', 'parallel', 'join', 'custom'],
  },
]
export type Step = {
  kind: Kind
  name: string
  note: string
  remark?: string
  model: string
  agentId?: string
  folded?: boolean
  join?: Join
  failure?: Failure
  inputs?: string[]
  output?: string
  structured?: boolean
  outputs?: string[]
}
export type Block = Node<Step, 'block'>
export const dispatchModes = {
  get sequence() {
    return t('顺序执行')
  },
  get conditional() {
    return t('条件路由')
  },
  get parallel() {
    return t('并行执行')
  },
} as const
export type DispatchMode = keyof typeof dispatchModes
export type LinkData = {
  caption: string
  recovery?: boolean
  rule?: Rule
  mode?: DispatchMode
  condition?: string
  payload?: string
}
export type Link = Edge<LinkData, 'link'>
export type Project = { name: string; variables?: Variable[]; note?: string; nodes: Block[]; edges: Link[] }
export type Issue = { message: string; node?: string; edge?: string; problem?: 'reachability' }

export const terminal = (kind: Kind) => kind === 'start' || kind === 'end'
// Reserve 12 full-width characters at 16px plus the icon and action buttons.
export const nodeWidth = 316
export const size = (kind: Kind, name = '') =>
  terminal(kind)
    ? { width: Math.max(148, 112 + 16 * Math.min(12, [...name.trim()].length)), height: 52 }
    : { width: nodeWidth, height: 80 }
export const uid = () =>
  'n' + Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('')
export function block(
  id: string,
  kind: Kind,
  position: XYPosition,
  name = catalog[kind].title,
  note = '',
  model = kind === 'llm' ? 'GPT-4o' : '',
): Block {
  return { id, type: 'block', position, data: { kind, name, note, model }, ...size(kind, name) }
}
export function editBlock(n: Block, patch: Partial<Step>): Block {
  const data = { ...n.data, ...patch }
  if (!terminal(data.kind) || patch.name === undefined) return { ...n, data }
  const { width } = size(data.kind, data.name)
  // Keep the vertical connections aligned as the pill grows or shrinks.
  return { ...n, data, width, position: { ...n.position, x: n.position.x + (n.width! - width) / 2 } }
}
export function link(source: string, target: string, caption = '', id = uid()): Link {
  return { id, source, target, type: 'link', data: { caption } }
}
export function title(data: Step) {
  return data.name.trim() || catalog[data.kind].title
}
export function subtitle(data: Step, count: number) {
  const { kind, model } = data
  if (kind === 'llm' && model.trim()) return catalog.llm.title + ' · ' + model.trim()
  if (kind === 'parallel') return t('并行分发 · {count} 条路径', { count })
  if (kind === 'join') return joinText(data.join)
  if (kind === 'branch') return t('条件分支 · {count} 条路径', { count })
  return catalog[kind].title
}

function example(id: string, kind: Kind, cx: number, y: number, name: string, note: string) {
  return block(id, kind, { x: cx - size(kind, name).width / 2, y }, name, note)
}
function makeTemplates(t: Translator) {
  const service: Project = {
    name: t('智能客服助手'),
    nodes: [
      example('start', 'start', 0, 0, t('开始'), t('用户的咨询内容和会话记录')),
      example(
        'intent',
        'llm',
        0,
        102,
        t('识别用户意图'),
        t('将用户请求归类为知识咨询、订单查询或人工服务。意图不明确时转人工服务。'),
      ),
      example('route', 'branch', 0, 232, t('意图路由'), t('根据识别出的用户意图，选择对应的服务路径。')),
      example(
        'search',
        'retriever',
        -(nodeWidth + 60),
        414,
        t('检索知识库'),
        t('根据用户问题在产品文档与常见问题库中查找相关内容和来源。'),
      ),
      example(
        'order',
        'tool',
        0,
        414,
        t('查询订单状态'),
        t('根据已验证的用户身份和订单号调用订单接口，返回最新状态与物流信息。'),
      ),
      example(
        'support',
        'human',
        nodeWidth + 60,
        414,
        t('转接人工客服'),
        t('将会话记录交给客服，等待人工处理结果。'),
      ),
      example(
        'answer',
        'llm',
        0,
        574,
        t('生成回复'),
        t('基于对应服务返回的真实信息生成简洁友好的答复，缺少信息时向用户追问。'),
      ),
      example('end', 'end', 0, 704, t('结束'), t('向用户返回最终回复')),
    ],
    edges: [
      link('start', 'intent'),
      link('intent', 'route'),
      link('route', 'search', t('知识咨询')),
      link('route', 'order', t('订单查询')),
      link('route', 'support', t('人工服务')),
      link('search', 'answer'),
      link('order', 'answer'),
      link('support', 'answer'),
      link('answer', 'end'),
    ],
  }
  return [
    { icon: 'llm', info: t('识别咨询意图，分配到知识库、订单或人工服务。'), graph: service },
    {
      icon: 'retriever',
      info: t('检索相关资料，结合原始问题生成有依据的回复。'),
      graph: {
        name: t('知识库问答'),
        nodes: [
          example('start', 'start', 0, 0, t('开始'), t('用户的问题')),
          example('rewrite', 'llm', 0, 114, t('改写查询'), t('结合上下文将问题改写为简短、独立的检索语句。')),
          example(
            'lookup',
            'retriever',
            0,
            256,
            t('查找相关文档'),
            t('检索内部知识库，选出最匹配的 5 个片段并保留来源。'),
          ),
          example(
            'reply',
            'llm',
            0,
            398,
            t('生成带来源的回答'),
            t('仅使用检索到的内容回答并附上来源。没有依据时明确说明。'),
          ),
          example('end', 'end', 0, 540, t('结束'), t('返回回答与引用')),
        ],
        edges: [
          link('start', 'rewrite'),
          link('rewrite', 'lookup'),
          link('lookup', 'reply'),
          link('reply', 'end'),
        ],
      },
    },
    {
      icon: 'human',
      info: t('生成内容后由人工审核，未通过时返回修改。'),
      graph: {
        name: t('内容审核与修改'),
        nodes: [
          example('start', 'start', 0, 0, t('开始'), t('创作要求')),
          example(
            'write',
            'llm',
            0,
            112,
            t('撰写或修改草稿'),
            t('根据创作要求撰写草稿。如有审核意见，优先依据意见修改。'),
          ),
          example('review', 'human', 0, 252, t('审核草稿'), t('请审核内容，返回是否通过与修改意见。')),
          example('check', 'branch', 0, 392, t('是否通过审核'), t('按人工审核结果分流。')),
          example('end', 'end', 0, 566, t('结束'), t('通过审核的成稿')),
        ],
        edges: [
          link('start', 'write'),
          link('write', 'review'),
          link('review', 'check'),
          link('check', 'write', t('退回修改')),
          link('check', 'end', t('审核通过')),
        ],
      },
    },
  ] satisfies { icon: Kind; info: string; graph: Project }[]
}
const library = { 'zh-CN': makeTemplates(translator('zh-CN')), en: makeTemplates(translator('en')) }
export const templates = library['zh-CN']
export const currentTemplates = () => library[getLocale()]

// Only retranslate built-in examples that have no authored content.
// Keep positions and IDs, including any active selection and undo history.
export function localizeTemplate(graph: Project): Project {
  if (
    graph.variables?.length ||
    graph.nodes.some((n) => n.data.structured || n.data.inputs || n.data.outputs || n.data.output) ||
    graph.edges.some((e) => e.data?.rule)
  )
    return graph
  const previous = library[getLocale() === 'en' ? 'zh-CN' : 'en']
  const index = previous.findIndex(
    ({ graph: example }) =>
      graph.name === example.name &&
      !graph.note &&
      graph.nodes.length === example.nodes.length &&
      graph.edges.length === example.edges.length &&
      graph.nodes.every(({ id, data }, i) => {
        const expected = example.nodes[i]
        return (
          id === expected.id &&
          data.kind === expected.data.kind &&
          data.name === expected.data.name &&
          data.note === expected.data.note &&
          data.model === expected.data.model &&
          !data.failure &&
          !data.join &&
          !data.remark &&
          !data.agentId
        )
      }) &&
      graph.edges.every(({ source, target, data }, i) => {
        const expected = example.edges[i]
        return (
          source === expected.source &&
          target === expected.target &&
          data?.caption === expected.data?.caption &&
          !data?.condition &&
          !data?.payload &&
          !data?.mode
        )
      }),
  )
  if (index === -1) return graph
  const translated = currentTemplates()[index].graph
  return {
    ...graph,
    name: translated.name,
    nodes: graph.nodes.map((node, i) => editBlock(node, translated.nodes[i].data)),
    edges: graph.edges.map((edge, i) => ({ ...edge, data: translated.edges[i].data })),
  }
}

export function layoutFlow(graph: Project): Project {
  const g = new dagre.graphlib.Graph()
  const horiz = graph.edges.filter((e) => e.sourceHandle === 'right' && e.targetHandle === 'left').length
  const reverse = graph.edges.filter((e) => e.sourceHandle === 'left' && e.targetHandle === 'right').length
  const horizontal = Math.max(horiz, reverse) > graph.edges.length / 2
  const rankdir = horizontal ? (reverse > horiz ? 'RL' : 'LR') : 'TB'
  const labelSpace = Math.max(0, ...graph.edges.map((e) => edgeLabel(e.data).length))
  const ranksep = horizontal
    ? Math.max(108, Math.min(labelSpace * 13, 264) + 70)
    : Math.max(74, Math.ceil(labelSpace / 20) * 20 + 60)
  g.setGraph({ rankdir, nodesep: 88, ranksep, marginx: 0, marginy: 0 })
  g.setDefaultEdgeLabel(() => ({}))
  graph.nodes.forEach((n) => g.setNode(n.id, size(n.data.kind, n.data.name)))
  ;[...graph.edges, ...recoveryLinks(graph)].forEach((e) => g.setEdge(e.source, e.target))
  dagre.layout(g)
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      const { x, y, width, height } = g.node(n.id)
      return { ...n, position: { x: x - width / 2, y: y - height / 2 } }
    }),
  }
}

export function freePosition(nodes: Block[], kind: Kind, origin: XYPosition, name = '') {
  const { width, height } = size(kind, name)
  const collision = (x: number, y: number) =>
    nodes.some(
      (n) =>
        n.position.x < x + width + 20 &&
        n.position.x + n.width! + 20 > x &&
        n.position.y < y + height + 28 &&
        n.position.y + n.height! + 28 > y,
    )
  // Look in expanding rings, preferring space below the selected node.
  for (let r = 0; r <= nodes.length; r++) {
    for (let row = r; row >= -r; row--) {
      for (let column = 0; column <= r; column++) {
        if (Math.max(Math.abs(row), column) !== r) continue
        for (const side of [-1, 1]) {
          const x = origin.x + column * side * (nodeWidth + 44)
          const y = origin.y + row * 136
          if (!collision(x, y)) return { x, y }
        }
      }
    }
  }
  return origin
}

export function checkFlow(graph: Project): Issue[] {
  const { nodes, edges } = graph
  const issues: Issue[] = [...stateIssues(graph), ...controlIssues(graph)]
  const paths = [...edges, ...recoveryLinks(graph)]
  const start = nodes.find((n) => n.data.kind === 'start')
  const end = nodes.find((n) => n.data.kind === 'end')
  if (
    nodes.filter((n) => n.data.kind === 'start').length > 1 ||
    nodes.filter((n) => n.data.kind === 'end').length > 1
  )
    issues.push({ message: t('画布上有多个入口或出口，请圈选各自的流程并打包为 Agent。') })
  if (!start) issues.push({ message: t('添加一个「开始」节点，作为流程入口。') })
  if (!end) issues.push({ message: t('添加一个「结束」节点，作为流程出口。') })
  function reachable(root: string | undefined, reverse = false) {
    const seen = new Set(root ? [root] : [])
    for (const id of seen) {
      paths.forEach((e) => {
        if ((reverse ? e.target : e.source) === id) seen.add(reverse ? e.source : e.target)
      })
    }
    return seen
  }
  const fromStart = reachable(start?.id)
  const toEnd = reachable(end?.id, true)
  for (const n of nodes) {
    const node = n.id
    const name = title(n.data)
    const out = edges.filter((e) => e.source === node)
    if (start && !fromStart.has(node))
      issues.push({ node, problem: 'reachability', message: t('从开始节点无法到达「{name}」。', { name }) })
    else if (end && (!toEnd.has(node) || (!out.length && n !== end)))
      issues.push({
        node,
        problem: 'reachability',
        message: t('「{name}」没有通向结束节点的路径。', { name }),
      })
    if (n.data.kind === 'branch') {
      if (out.length < 2) issues.push({ node, message: t('「{name}」需要至少两条出线。', { name }) })
      const labels = new Set()
      for (const edge of out) {
        const value = edgeLabel(edge.data)
        if (!value || labels.has(value))
          issues.push({
            edge: edge.id,
            message: value
              ? t('「{name}」有重复的分支条件。', { name })
              : t('「{name}」有未填写的分支条件。', { name }),
          })
        labels.add(value)
      }
    }
  }
  return issues
}
