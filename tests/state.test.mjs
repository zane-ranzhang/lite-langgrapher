import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { researchExample } from '../src/research.ts'
import {
  checkGraph,
  serialize,
  parseProject,
  legacyJSON,
  templates,
  localizeTemplate,
  appendAgent,
  exportScopes,
  layout,
  wrapAgent,
  editLink,
} from '../src/model.ts'
import { pseudocode, mermaid } from '../src/generate.ts'
import { edgeLabel, saveVariable, usage, reads } from '../src/state.ts'
import { setLocale } from '../src/i18n.ts'

setLocale('zh-CN')

test('simple projects remain v4, and the backward-compatible copy contains only textual conditions', () => {
  const v4 = serialize(templates[0].graph)
  assert.equal(JSON.parse(v4).version, 4)
  assert.equal(serialize(parseProject(v4)), v4)
  const graph = researchExample()
  const v5 = serialize(graph)
  assert.equal(JSON.parse(v5).version, 5)
  const restored = parseProject(v5)
  assert.deepEqual(JSON.parse(serialize(restored)), JSON.parse(v5))
  assert.deepEqual(checkGraph(restored), [])
  assert.equal(pseudocode(restored), pseudocode(graph))
  const flat = JSON.parse(legacyJSON(graph))
  assert.equal(flat.version, 4)
  assert.equal(flat.variables, undefined)
  assert.ok(flat.edges.every((e) => !e.rule))
  assert.match(flat.edges.find((e) => e.target === 'supplement').caption, /调研轮次 < 5/)
  assert.deepEqual(checkGraph(parseProject(JSON.stringify(flat))), [])
  assert.equal(serialize(graph), v5)
})

test('typed fields and names survive rename, layout and language switching', () => {
  const graph = researchExample()
  const renamed = saveVariable(graph, { name: 'Evidence', type: 'text' }, '调研资料')
  const refs = usage(renamed, 'Evidence')
  assert.equal(refs.writers.length, 2)
  assert.equal(refs.readers.length, 4)
  const n = renamed.nodes.find((n) => n.id === 'assess')
  assert.deepEqual(reads(n.data), ['准出条件', 'Evidence'])
  assert.match(n.data.note, /\{\{Evidence\}\}/)
  assert.equal(graph.nodes.find((n) => n.id === 'search').data.output, '调研资料')
  const next = saveVariable(renamed, { name: 'Reviewed', type: 'boolean' }, '调研完成')
  assert.match(edgeLabel(next.edges[4].data), /Reviewed/)
  const saved = parseProject(serialize(layout(next)))
  assert.deepEqual(checkGraph(saved), [])
  assert.match(mermaid(saved), /Reviewed/)
  const simple = saveVariable(templates[0].graph, { name: '测试', type: 'text' })
  try {
    setLocale('en')
    assert.equal(localizeTemplate(simple), simple)
    assert.doesNotMatch(pseudocode(researchExample()), /\p{Script=Han}/u)
  } finally {
    setLocale('zh-CN')
  }
})

test('agent subgraphs use referenced fields and preserve or disambiguate typed bindings', () => {
  const graph = researchExample()
  const framed = wrapAgent(graph, graph.nodes, 'First', '')
  const other = saveVariable(researchExample(), { name: '调研轮次', type: 'text' }, '调研轮次')
  other.edges[5].data.rule.tests[1].op = 'eq'
  const both = appendAgent(framed, other, 'Second', '')
  const restored = parseProject(serialize(both))
  const scopes = exportScopes(restored)
  assert.equal(scopes.length, 3)
  assert.equal(scopes[1].graph.variables.length, 5)
  assert.equal(scopes[2].graph.variables.length, 5)
  assert.doesNotMatch(pseudocode(scopes[1].graph), /调研轮次 2/)
  assert.match(pseudocode(scopes[2].graph), /调研轮次 2/)
  assert.deepEqual(checkGraph(restored), [])
  execFileSync('python3', ['-c', 'import sys,ast;ast.parse(sys.stdin.read())'], {
    input: pseudocode(restored),
  })
})

test('draft conditions, missing outputs, unbound references and invalid imports are checked', () => {
  const graph = researchExample()
  graph.nodes.find((n) => n.id === 'assess').data.outputs = []
  graph.nodes.find((n) => n.id === 'report').data.note = '{{unknown}}'
  graph.edges[5].data.rule.tests[1].value = ''
  const issues = checkGraph(parseProject(serialize(graph)))
  assert.ok(issues.some((i) => i.message.includes('unknown')))
  assert.ok(issues.some((i) => i.message.includes('上游')))
  assert.ok(issues.some((i) => i.message.includes('结构化输出')))
  assert.ok(issues.some((i) => i.message.includes('比较方式')))
  const raw = JSON.parse(serialize(graph))
  raw.edges[5].rule.tests[1].op = 'invalid'
  assert.throws(() => parseProject(JSON.stringify(raw)))
  raw.variables.push(raw.variables[0])
  assert.throws(() => parseProject(JSON.stringify(raw)))
})

test('the exported evaluation and routing functions consume structured results without a second model call', () => {
  const graph = researchExample()
  const program = pseudocode(graph)
  assert.doesNotMatch(program, /choose_path|matches_condition/)
  // Exercise the generated functions with deterministic model responses, without invoking a provider.
  execFileSync(
    'python3',
    [
      '-c',
      String.raw`
import ast, sys
from typing import Any, TypedDict
source=sys.stdin.read()
ast.parse(source)
def call_llm(model,prompt,state,output_schema):
    assert "required" in prompt and "doc" in prompt
    assert output_schema.__annotations__["调研完成"] is bool
    return {"调研完成": False, "待补充信息": ["source"]}
exec(source[source.index("Variables = "):source.index("# 3.")])
s={"调研资料":"doc", "准出条件":"required","调研轮次":4}
s.update(llm_3(s))
assert s["调研完成"] is False
assert s["待补充信息"] == ["source"]
assert "调研轮次 < 5" in branch_4(s)["branch_4_result"]
s["调研轮次"]=5
assert branch_4(s)["branch_4_result"]=="默认路径"
s["调研完成"]=True
assert branch_4(s)["branch_4_result"]=="调研完成 为真"
`,
    ],
    { input: program },
  )
  const mixed = editLink(graph, graph.edges[4].id, {
    rule: { mode: 'text', tests: [] },
    caption: 'manual condition',
  })
  assert.match(pseudocode(mixed), /matches_condition/)
  assert.equal(edgeLabel(mixed.edges[4].data), 'manual condition')
})
