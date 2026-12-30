import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import {
  basicFlow,
  agentsOf,
  currentTemplates,
  localizeTemplate,
  templates,
  parseProject,
  serialize,
  catalog,
  checkGraph,
} from '../src/model.ts'
import { setLocale, t } from '../src/i18n.ts'
import { mermaid, mermaidDirection, pseudocode } from '../src/generate.ts'

test('Mermaid infers position and lateral handles, honors manual overrides and leaves the canvas intact', () => {
  const graph = basicFlow()
  assert.equal(mermaidDirection(graph, 'auto'), 'TD')
  graph.nodes[1].position = { x: 460, y: 16 }
  assert.equal(mermaidDirection(graph, 'auto'), 'LR')
  graph.nodes[1].position = { x: 0, y: -200 }
  assert.equal(mermaidDirection(graph, 'auto'), 'BT')
  graph.edges[0].sourceHandle = 'left'
  graph.edges[0].targetHandle = 'right'
  const saved = serialize(graph)
  assert.match(mermaid(graph), /^flowchart RL\n/)
  assert.match(mermaid(graph, 'TD'), /^flowchart TD\n/)
  assert.match(mermaid(graph, 'LR'), /^flowchart LR\n/)
  assert.equal(serialize(graph), saved)
  assert.equal(mermaidDirection({ name: '', nodes: [], edges: [] }, 'auto'), 'TD')
})

test('Agent directions are inferred independently. Mixed layout keeps handoffs horizontal and workflows vertical', () => {
  const graph = parseProject(readFileSync('examples/multi-agent.json', 'utf8'))
  const [first] = agentsOf(graph)
  const members = new Set(graph.nodes.filter((n) => n.data.agentId === first.id).map((n) => n.id))
  for (const edge of graph.edges.filter((e) => members.has(e.source))) {
    edge.sourceHandle = 'right'
    edge.targetHandle = 'left'
  }
  const directions = (mode) =>
    [...mermaid(graph, mode).matchAll(/(?:flowchart|direction) ([A-Z]{2})\n/g)].map((match) => match[1])
  assert.deepEqual(directions('auto'), ['LR', 'LR', 'TB'])
  assert.deepEqual(directions('mixed'), ['LR', 'TB', 'TB'])
  assert.deepEqual(directions('TD'), ['TD', 'TB', 'TB'])
  assert.deepEqual(directions('LR'), ['LR', 'LR', 'LR'])
  const edges = (mode) =>
    mermaid(graph, mode)
      .split('\n')
      .filter((line) => line.includes('-->'))
  assert.deepEqual(edges('auto'), edges('mixed'))
  assert.equal(edges('mixed').length, graph.edges.length)
})

test('Localization preserves edited content, example IDs, edge IDs and custom positions', () => {
  const original = parseProject(serialize(templates[0].graph))
  original.nodes[2].position.x += 25
  setLocale('en')
  try {
    const translated = localizeTemplate(original)
    assert.equal(translated.name, 'Customer support')
    assert.equal(translated.nodes[2].position.x, original.nodes[2].position.x)
    assert.deepEqual(
      translated.nodes.map((n) => n.id),
      original.nodes.map((n) => n.id),
    )
    assert.deepEqual(
      translated.edges.map((e) => e.id),
      original.edges.map((e) => e.id),
    )
    for (const edit of [
      (g) => (g.nodes[2].data.remark = '保留备注'),
      (g) => (g.nodes[1].data.note = '保留提示词'),
      (g) => (g.nodes[1].data.name = '保留名称'),
      (g) => (g.edges[2].data.caption = '保留条件'),
      (g) => (g.name = '保留项目名称'),
    ]) {
      const graph = structuredClone(original)
      edit(graph)
      assert.equal(localizeTemplate(graph), graph)
    }
    setLocale('zh-CN')
    assert.equal(serialize(localizeTemplate(translated)), serialize(original))
  } finally {
    setLocale('zh-CN')
  }
})

test('English templates, validation, catalog and exports follow the active language', () => {
  setLocale('en')
  try {
    assert.equal(catalog.start.title, 'Start')
    assert.equal(t('{count} 条连线', { count: 1 }), '1 connection')
    assert.equal(t('{count} 条连线', { count: 2 }), '2 connections')
    assert.match(checkGraph({ name: '', nodes: [], edges: [] })[0].message, /Start/)
    for (const { graph } of currentTemplates()) {
      const py = pseudocode(graph)
      assert.doesNotMatch(py + mermaid(graph), /\p{Script=Han}/u)
      execFileSync('python3', ['-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: py })
      assert.equal(checkGraph(graph).length, 0)
    }
  } finally {
    setLocale('zh-CN')
  }
  assert.equal(catalog.start.title, '开始')
})
