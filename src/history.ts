import { useCallback, useEffect, useState } from 'react'
import { parseProject, serialize, currentTemplates, localizeTemplate, type Project } from './model.ts'

type Snapshot = { graph: Project; reframe: boolean }
type Timeline = {
  past: Snapshot[]
  present: Project
  future: Snapshot[]
  group?: string
  timestamp: number
}
const storageKey = 'langgraph-builder:canvas:state:1'
const clean = (p: Project) => ({
  ...p,
  nodes: p.nodes.map((n) => ({ ...n, selected: false, dragging: false })),
  edges: p.edges.map((e) => ({ ...e, selected: false })),
})
function initial(): Timeline {
  let present = currentTemplates()[0].graph
  try {
    const saved = localStorage.getItem(storageKey) ?? localStorage.getItem('langgraph-builder:canvas:1')
    if (saved) present = localizeTemplate(parseProject(saved))
  } catch {
    /* Storage is optional in private or local-file windows. */
  }
  return { past: [], present, future: [], timestamp: 0 }
}

export function useProject(remote?: Project) {
  const [history, setHistory] = useState<Timeline>(() =>
    remote ? { past: [], present: remote, future: [], timestamp: 0 } : initial(),
  )
  const [saved, setSaved] = useState(true)
  const graph = history.present
  useEffect(() => {
    if (remote) return
    const store = () => {
      try {
        localStorage.setItem(storageKey, serialize(graph))
        setSaved(true)
      } catch {
        setSaved(false)
      }
    }
    const timer = setTimeout(store, 150)
    window.addEventListener('pagehide', store)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pagehide', store)
    }
  }, [graph, remote])

  // Merge a typing session or a single drag into one undo step.
  const change = useCallback((edit: (graph: Project) => Project, group?: string, transient = false) => {
    const time = Date.now()
    setHistory((h) => {
      const present = edit(h.present)
      if (transient || present === h.present) return { ...h, present }
      const reframe = group === 'layout'
      const merge =
        !reframe && group && h.group === group && (group.startsWith('drag') || time - h.timestamp < 1200)
      const past = merge ? h.past : [...h.past.slice(-79), { graph: clean(h.present), reframe }]
      return { past, present, future: [], group, timestamp: time }
    })
  }, [])
  function refreshLanguage() {
    if (remote) return
    const translate = (s: Snapshot) => ({ ...s, graph: localizeTemplate(s.graph) })
    setHistory((h) => ({
      ...h,
      present: localizeTemplate(h.present),
      past: h.past.map(translate),
      future: h.future.map(translate),
    }))
  }
  function step(redo: boolean) {
    const src = redo ? history.future : history.past
    const snapshot = src.at(-1)
    if (!snapshot) return
    const remaining = src.slice(0, -1)
    const other = [
      ...(redo ? history.past : history.future),
      { graph: clean(graph), reframe: snapshot.reframe },
    ]
    setHistory({
      past: redo ? other : remaining,
      future: redo ? remaining : other,
      present: snapshot.graph,
      timestamp: 0,
    })
    return snapshot
  }
  return {
    graph,
    saved,
    change,
    step,
    refreshLanguage,
    canUndo: !!history.past.length,
    canRedo: !!history.future.length,
  }
}
