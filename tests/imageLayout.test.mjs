import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { templates, block, link, parseProject, agentsOf, agentFlow, toggleFold } from '../src/model.ts'
import { annotatedLayout, remarkHeight, roundedPath } from '../src/imageLayout.ts'

const measure = {
  remark: (text) => text.split('\n').flatMap((row) => row.match(/.{1,18}/gu) ?? ['']),
  label: (text) => ({
    width: Math.min(290, text.length * 13 + 26),
    height: Math.ceil(text.length / 20) * 18 + 10,
    rows: [text],
  }),
}
function annotated(graph) {
  const input = structuredClone(graph)
  input.nodes.forEach((n, i) => {
    if (n.data.kind !== 'agent') n.data.remark = '备注' + i + '\n' + '核对来源。'.repeat((i % 4) * 9)
  })
  const unchanged = structuredClone(input)
  const scene = annotatedLayout(input, measure)
  assert.deepEqual(input, unchanged)
  assert.equal(scene.nodes.length, input.nodes.filter((n) => !n.hidden).length)
  assert.equal(scene.lines.length, input.edges.filter((e) => !e.hidden).length)
  const rects = []
  for (const n of scene.nodes) {
    if (n.data.kind === 'agent') continue
    const data = input.nodes.find((node) => node.id === n.id)
    const rows = scene.remarks.get(n.id)
    assert.equal(n.height, data.height + remarkHeight(rows))
    const { x, y } = n.position
    rects.push({ id: n.id, x, y, right: x + n.width, bottom: y + n.height })
    if (n.data.agentId) {
      const frame = scene.nodes.find((frame) => frame.id === n.data.agentId)
      assert.ok(y >= frame.position.y + 68 && y + n.height < frame.position.y + frame.height)
      assert.ok(x >= frame.position.x && x + n.width < frame.position.x + frame.width)
    }
  }
  for (const line of scene.lines) {
    assert.ok(line.points.every(({ x, y }) => x >= 0 && y >= 0 && x <= scene.width && y <= scene.height))
    assert.doesNotMatch(roundedPath(line.points), /NaN|undefined/)
    if (line.label) {
      const {
        x,
        y,
        id,
        label: { width, height },
      } = line
      rects.push({ id, x: x - width / 2, y: y - height / 2, right: x + width / 2, bottom: y + height / 2 })
    }
  }
  // Check every node including its whole note, and every caption except
  // for the one belonging to the connector being checked.
  for (const rect of rects) {
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.right <= scene.width && rect.bottom <= scene.height)
    for (const other of rects) {
      if (rect === other) continue
      assert.ok(
        rect.right <= other.x || other.right <= rect.x || rect.bottom <= other.y || other.bottom <= rect.y,
        'overlap ' + rect.id + ' ' + other.id,
      )
    }
    for (const { points, id } of scene.lines) {
      if (id === rect.id) continue
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i]
        assert.ok(a.x === b.x || a.y === b.y)
        assert.ok(
          Math.max(a.x, b.x) < rect.x ||
            Math.min(a.x, b.x) > rect.right ||
            Math.max(a.y, b.y) < rect.y ||
            Math.min(a.y, b.y) > rect.bottom,
          'connector ' + id + ' overlaps ' + rect.id,
        )
      }
    }
  }
  return scene
}

test('annotated images reserve space for multiline notes, branches, captions and return links', () => {
  for (const { graph } of templates) annotated(graph)
  const graph = structuredClone(templates[0].graph)
  graph.edges.push(link('intent', 'answer', '直接答复'))
  graph.edges[2].data.caption = '条件标签需要换行'.repeat(12)
  annotated(graph)
})
test('annotated images handle left-to-right, right-to-left and disconnected nodes', () => {
  const nodes = ['start', 'llm', 'human', 'end'].map((kind, i) =>
    block('node' + i, kind, { x: i * 200, y: 0 }),
  )
  const edges = nodes.slice(1).map((n, i) => link(nodes[i].id, n.id, '确认'.repeat(i * 12)))
  for (const [sourceHandle, targetHandle] of [
    ['left', 'right'],
    ['right', 'left'],
  ]) {
    const scene = annotated({
      name: '侧边连线',
      nodes,
      edges: edges.map((e) => ({ ...e, sourceHandle, targetHandle })),
    })
    assert.ok(scene.lines.every((line) => line.targetSide === targetHandle))
  }
  annotated({ name: '未连线', nodes, edges: [] })
})
test('Agent frames grow with their contents and collapsed nodes remain hidden', () => {
  const project = parseProject(readFileSync('examples/multi-agent.json', 'utf8'))
  const [a] = agentsOf(project)
  annotated(project)
  const folded = toggleFold(project, a.id)
  const scene = annotated(folded)
  assert.ok(!scene.nodes.some((n) => n.data.agentId === a.id))
  annotated(agentFlow(folded, a))
})
