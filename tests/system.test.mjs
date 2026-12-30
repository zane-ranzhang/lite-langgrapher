import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import {
  agentsOf,
  appendAgent,
  basicFlow,
  block,
  checkGraph,
  editLink,
  exportScopes,
  link,
  parseProject,
  serialize,
  systemPlan,
  toggleFold,
} from '../src/model.ts'
import { mermaid, pseudocode } from '../src/generate.ts'

const demo = parseProject(readFileSync('examples/multi-agent.json', 'utf8'))
function makeSystem(count, links) {
  let graph = { name: '系统', nodes: [], edges: [] }
  for (let i = 1; i <= count; i++) {
    const flow = basicFlow()
    flow.nodes.push(block('step', 'custom', { x: 0, y: 84 }, '任务' + i))
    flow.edges = [link('s', 'step'), link('step', 'e')]
    graph = appendAgent(graph, flow, '助手' + i, '')
  }
  const agents = agentsOf(graph)
  for (const [from, to, config] of links) {
    const edge = link(agents[from - 1].id, agents[to - 1].id)
    Object.assign(edge.data, config)
    graph.edges.push(edge)
  }
  return graph
}
const route = makeSystem(3, [
  [1, 2, { mode: 'conditional', condition: '进入复核', payload: '答复' }],
  [1, 3, { mode: 'conditional', condition: '退回' }],
])
const parallel = makeSystem(5, [
  [1, 2],
  [1, 3],
  [2, 5],
  [3, 4],
  [4, 5],
])

test('system exports keep all subgraphs, handoffs and unique node IDs after folding', () => {
  const graph = toggleFold(demo, agentsOf(demo)[0].id)
  const choices = exportScopes(graph)
  assert.equal(choices.length, 3)
  assert.equal(choices[0].graph, graph)
  const diagram = mermaid(graph)
  assert.equal(diagram, mermaid(demo))
  assert.equal(diagram.trim(), readFileSync('examples/multi-agent.mmd', 'utf8').trim())
  assert.match(diagram, /agent_1 -->\|"Sequence · Draft answer"\| agent_2/)
  assert.equal((diagram.match(/subgraph agent_/g) || []).length, 2)
  assert.equal((diagram.match(/-->/g) || []).length, 10)
  const program = pseudocode(graph)
  assert.equal(program.trim(), readFileSync('examples/multi-agent.py', 'utf8').trim())
  assert.match(program, /add_edge\(START, "agent_1"\)/)
  assert.doesNotMatch(program, /add_edge\(START, "agent_2"\)/)
  assert.match(program, /select_payload\(result, fields="Question, draft answer, sources"\)/)
  const one = parseProject(serialize(choices[1].project))
  assert.equal(agentsOf(one).length, 1)
  assert.equal(agentsOf(one)[0].data.note, agentsOf(graph)[0].data.note)
  assert.doesNotMatch(serialize(one), /Review agent|Review draft/)
})

test('conditional routing validates each link and preserves edits when switching modes', () => {
  const [first, second] = route.edges.slice(-2)
  const missing = editLink(route, first.id, { condition: '' })
  const duplicate = editLink(route, first.id, { condition: second.data.condition })
  assert.equal(checkGraph(missing)[0].edge, first.id)
  assert.equal(checkGraph(duplicate)[0].edge, second.id)
  const changed = editLink(route, first.id, { mode: 'parallel' })
  assert.deepEqual(checkGraph(changed), [])
  assert.equal(changed.edges.at(-1).data.mode, 'parallel')
  assert.equal(changed.edges.at(-2).data.payload, '答复')
  assert.match(pseudocode(route), /elif matches_condition/)
  assert.doesNotMatch(pseudocode(changed), /elif matches_condition/)
  assert.match(mermaid(changed), /Parallel · 进入复核/)
  assert.deepEqual(JSON.parse(serialize(parseProject(serialize(changed)))), JSON.parse(serialize(changed)))
})

test('legacy links, quoted labels, optional gates and invalid JSON', () => {
  const raw = JSON.parse(serialize(demo))
  raw.version = 2
  delete raw.edges.at(-1).mode
  delete raw.edges.at(-1).payload
  const legacy = parseProject(JSON.stringify(raw))
  assert.equal(systemPlan(legacy).steps[0].mode, 'sequence')
  assert.match(pseudocode(legacy), /add_edge\("agent_1", "agent_2"\)/)
  const gated = editLink(legacy, legacy.edges.at(-1).id, {
    condition: '金额 > "10" | 退货',
    payload: '第一行\n第二行',
  })
  assert.match(mermaid(gated), /金额 #62; #34;10#34; #124; 退货/)
  assert.match(pseudocode(gated), /第一行\\n第二行/)
  assert.match(pseudocode(gated), /matches_condition\(result, rule=/)
  for (const patch of [{ mode: 'unknown' }, { condition: 5 }, { payload: 'a'.repeat(1001) }]) {
    assert.throws(() => parseProject(serialize(editLink(demo, demo.edges.at(-1).id, patch))))
  }
  assert.throws(() => parseProject(serialize(editLink(demo, demo.edges[0].id, { payload: '上游' }))))
})

test('parallel fan-in waits for all certain inputs and missing entries are reported', () => {
  assert.equal(systemPlan(parallel).steps[0].mode, 'parallel')
  assert.match(pseudocode(parallel), /add_edge\(\["agent_2", "agent_4"\], "agent_5"\)/)
  const cycle = makeSystem(2, [
    [1, 2],
    [2, 1],
  ])
  assert.match(checkGraph(cycle)[0].message, /Unreachable/)
  assert.match(pseudocode(cycle), /No entry point/)
  const loop = makeSystem(3, [
    [1, 2],
    [2, 3],
    [3, 2],
  ])
  assert.match(checkGraph(loop)[0].message, /unconditional loop/)
  const stopped = editLink(loop, loop.edges.at(-1).id, { condition: '未通过且次数不足三次' })
  assert.deepEqual(checkGraph(stopped), [])
})

if (process.env.LANGGRAPH_PYTHON)
  test('execute generated programs with local LangGraph and stubbed business functions', () => {
    const guardedJoin = makeSystem(6, [
      [1, 2, { mode: 'parallel', condition: '短路径' }],
      [1, 3, { mode: 'parallel', condition: '长路径' }],
      [2, 5],
      [3, 4],
      [4, 5],
      [5, 6],
    ])
    const scenarios = {
      demo,
      route,
      parallel,
      guardedJoin,
      optional: editLink(route, route.edges.at(-1).id, { mode: 'parallel' }),
    }
    const input = JSON.stringify(
      Object.fromEntries(Object.entries(scenarios).map(([key, g]) => [key, pseudocode(g)])),
    )
    execFileSync(process.env.LANGGRAPH_PYTHON, ['tests/run_generated.py'], { input })
  })
