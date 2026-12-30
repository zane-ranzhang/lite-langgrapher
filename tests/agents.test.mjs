import { setLocale } from '../src/i18n.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  agentsOf,
  agentFlow,
  appendAgent,
  basicFlow,
  block,
  checkGraph,
  detachAgent,
  exportScopes,
  link,
  layout,
  parseProject,
  serialize,
  syncAgents,
  templates,
  toggleFold,
  wrapAgent,
  wrapProblem,
} from '../src/model.ts'
import { snapMoves, translateChildren } from '../src/snap.ts'
import { pseudocode, mermaid } from '../src/generate.ts'

setLocale('zh-CN')

const example = templates[0].graph
const initial = wrapAgent(example, example.nodes, '接待', '分流客户')
const pair = appendAgent(initial, templates[1].graph, '查询', '检索资料')
const [a, b] = agentsOf(pair)
const inter = { ...link(a.id, b.id, '交接'), sourceHandle: 'right', targetHandle: 'left' }
const graph = { ...pair, edges: [...pair.edges, inter] }

test('snap all six guides with differently sized nodes and a zoom-aware release radius', () => {
  const fixed = block('start', 'start', { x: 0, y: 0 }),
    mobile = block('tool', 'tool', { x: 240, y: 300 })
  const move = (x, y, lock = {}, zoom = 1) =>
    snapMoves([fixed, mobile], [{ id: 'tool', type: 'position', position: { x, y } }], zoom, lock)
  const dx = fixed.width - mobile.width
  for (const [x, y] of [
    [0, 0],
    [dx / 2, -14],
    [dx, -28],
  ]) {
    const hit = move(x + 5, y + 4)
    assert.deepEqual(hit.changes[0].position, { x, y })
    assert.deepEqual(move(x + 8, y + 8, hit.guides, 0.5).changes[0].position, { x, y })
    assert.deepEqual(move(x + 50, y + 50, hit.guides, 2).changes[0].position, { x: x + 50, y: y + 50 })
  }
  assert.equal(move(8, 500).guides.x, undefined)
  assert.equal(move(8, 500, move(5, 500).guides).changes[0].position.x, 0)
  assert.equal(move(12, 500, move(5, 500).guides).guides.x, undefined)
})
test('only self-contained flows can be wrapped', () => {
  assert.equal(wrapProblem(example, example.nodes), '')
  assert.match(wrapProblem(example, example.nodes.slice(1)), /开始/)
  assert.match(
    wrapProblem(
      example,
      example.nodes.filter((n) => n.id !== 'intent'),
    ),
    /外部/,
  )
  assert.match(wrapProblem({ ...example, edges: [] }, example.nodes), /无法到达|通向/)
  assert.match(wrapProblem(initial, initial.nodes), /未分区/)
  assert.deepEqual(checkGraph(graph), [])
})
test('independent exports exclude other agents, external links and drafts', () => {
  const extra = block('draft', 'tool', { x: 0, y: 0 }, '草稿节点')
  const choices = exportScopes({ ...graph, nodes: [...graph.nodes, extra] })
  assert.equal(choices.length, 4)
  for (const render of [mermaid, pseudocode]) {
    const first = render(choices[1].graph)
    const second = render(choices[2].graph)
    assert.match(render(choices[3].graph), /草稿节点/)
    assert.match(first, /分流客户/)
    assert.match(second, /检索资料/)
    assert.doesNotMatch(first, /草稿节点|交接|检索资料|查找相关文档/)
    assert.doesNotMatch(second, /草稿节点|交接|分流客户|识别用户意图/)
  }
})
test('fold, move, reload, re-layout and detach keep the original flow intact', () => {
  const collapsed = toggleFold(graph, a.id)
  const moved = collapsed.nodes.map((n) =>
    n.id === a.id ? { ...n, position: { ...n.position, x: n.position.x + 70 } } : n,
  )
  const changed = syncAgents({ ...collapsed, nodes: translateChildren(collapsed.nodes, moved) })
  const restored = parseProject(serialize(changed))
  assert.equal(restored.nodes.find((n) => n.id === 'start').position.x, example.nodes[0].position.x + 70)
  assert.equal(restored.nodes.filter((n) => n.hidden).length, example.nodes.length)
  assert.deepEqual(restored.edges.at(-1), inter)
  assert.deepEqual(checkGraph(layout(restored)), [])
  assert.equal(mermaid(agentFlow(restored, a)), mermaid(agentFlow(initial, a)))
  const detached = detachAgent(restored, a.id)
  assert.equal(agentsOf(detached).length, 1)
  assert.ok(!detached.edges.some((e) => e.id === inter.id))
  assert.deepEqual(checkGraph(detached), [])
})
test('JSON preserves legacy imports, validates group ownership and ports', () => {
  // The older file format used 148px terminals and 236px cards.
  const legacy = JSON.parse(serialize(example))
  legacy.version = 1
  for (const { data, position } of legacy.nodes) {
    position.x = ['start', 'end'].includes(data.kind)
      ? -74
      : data.kind === 'retriever'
        ? -444
        : data.kind === 'human'
          ? 208
          : -118
  }
  const migrated = parseProject(JSON.stringify(legacy))
  assert.deepEqual(migrated.edges, example.edges)
  const center = (n) => n.position.x + n.width / 2
  assert.ok(
    migrated.nodes.filter((n) => !['retriever', 'human'].includes(n.data.kind)).every((n) => center(n) === 0),
  )
  const [left, mid, right] = migrated.nodes.slice(3, 6)
  assert.ok(left.position.x + left.width < mid.position.x && mid.position.x + mid.width < right.position.x)
  assert.deepEqual(parseProject(serialize(migrated)), migrated)
  const raw = JSON.parse(serialize(graph))
  raw.nodes[0].data.agentId = 'missing'
  assert.throws(() => parseProject(JSON.stringify(raw)))
  const invalid = { ...graph, edges: [...graph.edges, link('intent', b.id)] }
  assert.throws(() => parseProject(serialize(invalid)))
  const basic = basicFlow()
  basic.edges[0].sourceHandle = 'top'
  assert.throws(() => parseProject(serialize(basic)))
})

test('expanding a wide Agent beside a neighbour avoids overlap', () => {
  const compact = toggleFold(initial, a.id)
  const next = appendAgent(compact, basicFlow(), '相邻流程', '')
  const [f, g] = agentsOf(toggleFold(next, a.id))
  assert.ok(
    f.position.x + f.width <= g.position.x ||
      f.position.y + f.height <= g.position.y ||
      g.position.x + g.width <= f.position.x ||
      g.position.y + g.height <= f.position.y,
  )
})
