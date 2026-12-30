import { setLocale } from '../src/i18n.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  block,
  freePosition,
  insertOnLink,
  serialize,
  parseProject,
  templates,
  checkGraph,
  layout,
} from '../src/model.ts'
import { mermaid, pseudocode } from '../src/generate.ts'

setLocale('zh-CN')

const [service, rag, review] = templates.map((t) => t.graph)
test('editable projects round-trip without viewport or selection properties', () => {
  for (const { graph } of templates) {
    const withSelection = structuredClone(graph)
    withSelection.nodes[0].selected = true
    assert.deepEqual(parseProject(serialize(withSelection)), graph)
    assert.deepEqual(checkGraph(graph), [])
    assert.deepEqual(checkGraph(layout(graph)), [])
  }
})

test('rejects invalid edges, duplicates, unknown component types and bad positions', () => {
  for (const breakGraph of [
    (g) => {
      g.nodes[0].position.x = '0'
    },
    (g) => {
      g.nodes[0].data.kind = 'unsupported'
    },
    (g) => {
      g.nodes[0].id = g.nodes[1].id
    },
    (g) => {
      g.nodes[1].data.kind = 'start'
    },
    (g) => {
      g.edges[0].target = 'unknown'
    },
    (g) => {
      g.edges[0].target = g.edges[0].source
    },
    (g) => {
      g.edges.push({ ...g.edges[0], id: 'another' })
    },
  ]) {
    const raw = JSON.parse(serialize(service))
    breakGraph(raw)
    assert.throws(() => parseProject(JSON.stringify(raw)))
  }
})

test('checks reachability in both directions, including closed cycles', () => {
  assert.equal(checkGraph({ name: '空白', nodes: [], edges: [] }).length, 2)
  const closed = { ...review, edges: review.edges.filter((e) => e.target !== 'end') }
  const issues = checkGraph(closed)
  assert.ok(issues.some((x) => x.node === 'write' && x.message.includes('通向结束')))
  assert.ok(issues.some((x) => x.node === 'end' && x.message.includes('无法到达')))
  assert.ok(issues.some((x) => x.message.includes('两条出线')))
})

test('detects missing and duplicate branch labels', () => {
  const graph = structuredClone(service)
  graph.edges[3].data.caption = ' 知识咨询 '
  graph.edges[4].data.caption = ' '
  const issues = checkGraph(graph)
  assert.deepEqual(
    issues.map((e) => e.edge),
    [graph.edges[3].id, graph.edges[4].id],
  )
  assert.match(pseudocode(graph), /待完善/)
})

test('inserting a step preserves conditions and does not modify the source graph', () => {
  const edge = service.edges.find((e) => e.data.caption === '知识咨询')
  const step = block('newStep', 'tool', { x: 0, y: 0 })
  const result = insertOnLink(service, step, edge)
  assert.equal(edge.target, 'search')
  assert.equal(result.edges.find((e) => e.target === step.id).data.caption, '知识咨询')
  assert.equal(result.edges.find((e) => e.source === step.id).target, 'search')
  assert.deepEqual(checkGraph(result), [])
  assert.match(pseudocode(result), /"知识咨询": "tool_7"/)
  assert.match(mermaid(result), /知识咨询"\| N9/)
})

test('click placement chooses an open position', () => {
  const origin = { x: 8, y: 4 }
  assert.deepEqual(freePosition([], 'tool', origin), origin)
  assert.notDeepEqual(freePosition([block('node', 'tool', origin)], 'tool', origin), origin)
})

test('exports distinguish conditional, parallel and interrupt flows', () => {
  assert.match(pseudocode(service), /builder.add_conditional_edges/)
  assert.match(pseudocode(review), /Command\(resume=reply\)/)
  assert.doesNotMatch(pseudocode(rag), /interrupt/)
  const parallel = structuredClone(service)
  parallel.nodes[2].data.kind = 'custom'
  assert.doesNotMatch(pseudocode(parallel), /add_conditional_edges/)
  assert.equal((pseudocode(parallel).match(/builder\.add_edge\("custom_2",/g) || []).length, 3)
  assert.equal((mermaid(service).match(/-->/g) || []).length, service.edges.length)
})

test('escapes non-technical user text in generated source', () => {
  const graph = structuredClone(service)
  graph.nodes[1].data.name = '退款 "金额" & <日期>'
  graph.nodes[1].data.note = '第一行\n第二行，"你好"'
  graph.edges[2].data.caption = '金额 > 100 | 状态为 "完成"'
  assert.match(pseudocode(graph), /第一行\\n第二行/)
  assert.match(mermaid(graph), /退款 #34;金额#34; #38; #60;日期#62;/)
  assert.match(mermaid(graph), /金额 #62; 100 #124; 状态为 #34;完成#34;/)
})

test('node remarks survive JSON independently of instructions and executable exports', () => {
  const graph = structuredClone(service)
  const remark = '设计记录\n待产品确认 <订单> "客户"'
  graph.nodes.forEach((n) => (n.data.remark = remark))
  const restored = parseProject(serialize(graph))
  assert.deepEqual(restored, graph)
  assert.equal(mermaid(restored), mermaid(service))
  assert.equal(pseudocode(restored), pseudocode(service))
  for (const invalid of [23, {}, 'a'.repeat(5001)]) {
    graph.nodes[0].data.remark = invalid
    assert.throws(() => parseProject(serialize(graph)))
  }
})
