import type { NodeChange, NodePositionChange } from '@xyflow/react'
import { boxOf, isAgent, sameScope, type Block } from './model.ts'

type Line = { at: number; from: number; to: number; fraction: number }
export type Guides = { x?: Line; y?: Line }

// Tolerances are screen pixels, with hysteresis so a snapped node stays put
// through small pointer movements. The same offset applies to the entire selection.
export function snapMoves(nodes: Block[], changes: NodeChange<Block>[], zoom: number, locked: Guides = {}) {
  const moves = changes.filter((c): c is NodePositionChange => c.type === 'position' && !!c.position)
  const positions = new Map(moves.map((m) => [m.id, m.position!]))
  const moving = nodes
    .filter((n) => positions.has(n.id))
    .map((n) => ({ ...n, position: positions.get(n.id)! }))
  if (!moving.length) return { changes, guides: {} }
  const frame = boxOf(moving)
  const others = nodes.filter((n) => !n.hidden && !positions.has(n.id) && sameScope(moving[0], n))
  const guides: Guides = {}
  const offset = { x: 0, y: 0 }
  for (const axis of ['x', 'y'] as const) {
    const vertical = axis === 'x'
    const length = vertical ? 'width' : 'height',
      cross = vertical ? 'y' : 'x',
      span = vertical ? 'height' : 'width'
    let best = Infinity
    for (const other of others) {
      for (const fraction of [0.5, 0, 1]) {
        const at = other.position[axis] + other[length]! * fraction
        const delta = at - (frame[axis] + frame[length] * fraction)
        const distance = Math.abs(delta) * zoom
        const sticky = locked[axis]?.at === at && locked[axis]?.fraction === fraction
        const score = distance - (sticky ? 2 : 0)
        if (distance > (sticky ? 11 : 6) || score >= best) continue
        best = score
        offset[axis] = delta
        guides[axis] = {
          at,
          fraction,
          from: Math.min(frame[cross], other.position[cross]) - 12 / zoom,
          to: Math.max(frame[cross] + frame[span], other.position[cross] + other[span]!) + 12 / zoom,
        }
      }
    }
  }
  const adjusted = changes.map((c) =>
    c.type === 'position' && c.position
      ? { ...c, position: { x: c.position.x + offset.x, y: c.position.y + offset.y } }
      : c,
  )
  return { changes: adjusted, guides }
}

// Move hidden and visible children exactly once, even if the selection includes the frame.
export function translateChildren(previous: Block[], updated: Block[]) {
  const offsets = new Map<string, { x: number; y: number }>()
  for (const n of updated.filter(isAgent)) {
    const old = previous.find((p) => p.id === n.id)
    if (old && n.position !== old.position)
      offsets.set(n.id, { x: n.position.x - old.position.x, y: n.position.y - old.position.y })
  }
  if (!offsets.size) return updated
  const old = new Map(previous.map((n) => [n.id, n.position]))
  return updated.map((n) => {
    const d = n.data.agentId && offsets.get(n.data.agentId)
    const before = old.get(n.id)
    if (!d || !before) return n
    return { ...n, position: { x: before.x + d.x, y: before.y + d.y } }
  })
}
