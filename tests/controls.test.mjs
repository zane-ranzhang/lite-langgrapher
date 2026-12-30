import { setLocale } from '../src/i18n.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  parseProject,
  serialize,
  checkGraph,
  legacyJSON,
  block,
  link,
  wrapAgent,
  appendAgent,
} from '../src/model.ts'
import { parallelExample } from '../src/research.ts'
import { mermaid, pseudocode } from '../src/generate.ts'
import { recoveryLinks, handleRemovedTargets } from '../src/controls.ts'
import { spec, build } from '../server/spec.mjs'

setLocale('zh-CN')
const parse = (code) =>
  execFileSync('python3', ['-c', 'import ast,sys;ast.parse(sys.stdin.read())'], { input: code })

test('Retired subgraph steps retain their data and links as custom nodes in the editor and MCP', () => {
  const input = JSON.parse(serialize(parallelExample()))
  const step = input.nodes.find((n) => n.id === 'tool')
  Object.assign(step.data, { kind: 'subgraph', name: '检索资料', note: '核实来源', remark: '保留备注' })
  const raw = JSON.stringify(input)
  const project = parseProject(raw)
  step.data.kind = 'custom'
  assert.deepEqual(JSON.parse(serialize(project)), input)
  assert.deepEqual(checkGraph(project), [])
  assert.doesNotMatch(pseudocode(project), /run_subgraph/)
  assert.equal(spec(raw).nodes.find((n) => n.id === step.id).type, 'custom')
  const edited = build({ nodes: [{ id: step.id, name: '新名称' }] }, raw)
  assert.deepEqual(edited.nodes.find((n) => n.id === step.id).data, { ...step.data, name: '新名称' })
})

test('Parallel fan-out, barrier join, retry and compatible backups', () => {
  const graph = parallelExample()
  assert.deepEqual(checkGraph(graph), [])
  const encoded = serialize(graph)
  assert.equal(JSON.parse(encoded).version, 6)
  assert.deepEqual(JSON.parse(serialize(parseProject(encoded))), JSON.parse(encoded))
  assert.equal(JSON.parse(legacyJSON(graph)).version, 4)
  assert.ok(parseProject(legacyJSON(graph)).nodes.every((n) => !['parallel', 'join'].includes(n.data.kind)))
  const code = pseudocode(graph)
  parse(code)
  assert.match(code, /builder.add_edge\(\["retriever_2", "tool_3"\], "join_4"\)/)
  assert.doesNotMatch(code, /builder.add_edge\("tool_3", "join_4"\)/)
  assert.match(code, /run_with_retry.+retries=2/)
  for (const mode of ['any', 'count', 'timeout']) {
    graph.nodes.find((n) => n.id === 'join').data.join = { mode, count: 2, timeout: 30 }
    assert.deepEqual(checkGraph(graph), [])
    const code = pseudocode(graph)
    parse(code)
    assert.ok(code.includes('mode="' + mode + '"'))
  }
  graph.nodes.find((n) => n.id === 'join').data.join.count = 5
  graph.nodes.find((n) => n.id === 'join').data.join.mode = 'count'
  assert.ok(checkGraph(graph).some((i) => i.node === 'join'))
  graph.edges = graph.edges.filter((e) => e.target !== 'tool')
  assert.ok(checkGraph(graph).some((i) => i.node === 'parallel'))
})
test('Failure route, validation, Agent duplication and skip', () => {
  const graph = parallelExample()
  const tool = graph.nodes.find((n) => n.id === 'tool')
  tool.data.failure.action = 'redirect'
  tool.data.failure.target = 'manual'
  assert.ok(checkGraph(graph).some((i) => i.node === 'tool'))
  graph.nodes.push(block('manual', 'human', { x: 720, y: 275 }))
  graph.edges.push(link('manual', 'end'))
  assert.deepEqual(checkGraph(graph), [])
  assert.equal(recoveryLinks(graph).length, 1)
  assert.equal(
    handleRemovedTargets(graph.nodes, new Set(['manual'])).find((n) => n.id === 'tool').data.failure.target,
    undefined,
  )
  assert.match(mermaid(graph), /-\.->\|"失败后转交"\|/)
  const code = pseudocode(graph)
  parse(code)
  assert.match(code, /return Command\(goto="human_6"\)/)
  assert.match(code, /tool_3_success/)
  const wrapped = wrapAgent(graph, graph.nodes, 'A', '')
  const combined = appendAgent(wrapped, graph, 'B', '')
  assert.equal(recoveryLinks(combined).length, 2)
  parseProject(serialize(combined))
  tool.data.failure.action = 'skip'
  assert.match(pseudocode(graph), /except Exception:\n        return \{\}/)
})
test('MCP partial edits preserve unrelated fields and validate the whole batch', () => {
  const data = serialize(parallelExample())
  const edited = build({ nodes: [{ id: 'tool', name: 'New name' }] }, data)
  assert.equal(edited.nodes.find((n) => n.id === 'tool').data.failure.retries, 2)
  const copy = build(spec(data))
  assert.deepEqual(checkGraph(copy), [])
  assert.throws(() => build({ nodes: [{ id: 'a', type: 'llm', inputs: ['unknown'] }] }, data))
  assert.throws(() => build({ edges: [{ source: 'bad', target: 'end' }] }, data))
  assert.throws(() => build({ nodes: [{ id: 'tool', failure: { retries: -1 } }] }, data))
})
