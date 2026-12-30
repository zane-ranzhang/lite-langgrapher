import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Sparkles, TriangleAlert } from 'lucide-react'
import { parseProject, serialize, checkGraph, type Project } from './model.ts'
import { DiagramImage, toPNG } from './Diagram.tsx'
import { Modal } from './Panels.tsx'
import { reviewItems } from './changes.ts'
import { download } from './generate.ts'
import { t } from './i18n.ts'

export type Snapshot = { version: number; graph: Project; draft: null | { id: string; graph: Project } }
const id = location.pathname.match(/^\/workflow\/([0-9a-f-]+)$/)?.[1]
const options = new URLSearchParams(location.search)
const decode = (raw: unknown) => parseProject(JSON.stringify(raw))
async function request(method: string, body?: object, tag?: string): Promise<Snapshot | null> {
  const response = await fetch('/api/workflows/' + id, {
    method,
    headers: {
      Authorization: 'Bearer ' + location.hash.slice(1),
      'Content-Type': 'application/json',
      ...(tag ? { 'If-None-Match': tag } : {}),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  })
  if (response.status === 304) return null
  if (!response.ok) throw new Error(String(response.status))
  const result = await response.json()
  return {
    version: result.version,
    graph: decode(result.graph),
    draft: result.draft && { id: result.draft.id, graph: decode(result.draft.graph) },
  }
}

function ImageRenderer({ graph }: { graph: Project }) {
  const content = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState('')
  useEffect(() => {
    const svg = content.current!.querySelector<SVGSVGElement>('svg.diagram-preview')!
    void document.fonts.ready
      .then(() => toPNG(svg))
      .then((blob) => {
        const reader = new FileReader()
        reader.onload = () => setUrl(String(reader.result))
        reader.readAsDataURL(blob)
      })
  }, [])
  return (
    <div ref={content}>
      {url ? (
        <img className="rendered-png" src={url} />
      ) : (
        <DiagramImage
          graph={graph}
          showIO={options.get('io') === '1'}
          showRemarks={options.get('remarks') === '1'}
        />
      )}
    </div>
  )
}
export function Workspace({ render }: { render: (initial?: Snapshot) => ReactNode }) {
  const [loaded, setLoaded] = useState<Snapshot>()
  const [error, setError] = useState(false)
  useEffect(() => {
    if (id)
      request('GET')
        .then((s) => {
          if (s) setLoaded(s)
        })
        .catch(() => setError(true))
  }, [])
  if (!id) return render()
  if (error)
    return (
      <div className="workspace-loading">
        <TriangleAlert />
        {t('无法打开本地流程。请确认服务正在运行，并让 Agent 重新获取完整链接。')}
      </div>
    )
  if (!loaded) return <div className="workspace-loading">{t('正在打开本地流程…')}</div>
  if (options.get('render') === 'png') return <ImageRenderer graph={loaded.graph} />
  return render(loaded)
}

// Keep one write in flight. Only acknowledged snapshots can advance the base version.
export function useWorkspace(initial: Snapshot | undefined, graph: Project) {
  const [current, setCurrent] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const data = initial ? serialize(graph) : ''
  const live = useRef(data)
  live.current = data
  const base = useRef(data)
  const state = useRef(initial)
  const inFlight = useRef(false)
  const conflict = useRef(false)
  const [review, setReview] = useState(!!initial?.draft)
  const [original, setOriginal] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const dirty = !!current && base.current !== data
  useEffect(() => {
    if (!initial) return
    let stopped = false
    let nextPoll = 0
    let lastData = live.current
    let lastInput = Date.now()
    const sync = async () => {
      if (stopped || inFlight.current || conflict.current) return
      const text = live.current
      if (lastData !== text) {
        lastInput = Date.now()
        lastData = text
      }
      const write = base.current !== text
      if (write ? Date.now() - lastInput < 300 : Date.now() < nextPoll) return
      inFlight.current = true
      const prev = state.current!
      try {
        const response = write
          ? await request('PUT', { version: prev.version, graph: JSON.parse(text) })
          : await request('GET', undefined, '"' + prev.version + '-' + (prev.draft?.id ?? '') + '"')
        if (stopped) return
        setError('')
        if (response) {
          if (write) base.current = text
          else if (live.current !== base.current) throw new Error('409')
          else if (response.version !== prev.version) {
            location.reload()
            return
          }
          state.current = response
          setCurrent(response)
          if (response.draft?.id !== prev.draft?.id) {
            setOriginal(false)
            setReview(!!response.draft)
          }
        }
      } catch (e) {
        conflict.current = e instanceof Error && e.message === '409'
        setError(conflict.current ? 'conflict' : 'unavailable')
        lastInput = Date.now() + 1200
      } finally {
        nextPoll = Date.now() + 1500
        inFlight.current = false
      }
    }
    const protect = (e: BeforeUnloadEvent) => {
      if (live.current !== base.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', protect)
    const timer = setInterval(sync, 120)
    return () => {
      stopped = true
      clearInterval(timer)
      window.removeEventListener('beforeunload', protect)
    }
  }, [initial])
  const version = current?.version
  if (!current) return { version, panel: null, locked: false, dirty: false, error: '' }
  const draft = current.draft
  async function decide(action: 'accept' | 'discard') {
    if (!draft || !current || dirty || busy) return
    setBusy(true)
    // A pending read cannot approve a stale draft. The server compares both IDs.
    try {
      await request('POST', { action, version: current.version, draft_id: draft.id })
      location.reload()
    } catch (e) {
      setBusy(false)
      setError(e instanceof Error && e.message === '409' ? 'stale' : 'unavailable')
    }
  }
  const locked = !!draft || error === 'conflict'
  const retry = () => {
    base.current = live.current
    location.reload()
  }
  if (error)
    return {
      version,
      dirty,
      locked,
      error,
      panel: (
        <div className="workspace-banner problem">
          <TriangleAlert size={18} />
          <span>
            {error === 'conflict'
              ? t('另一个编辑者已更新流程，本页修改尚未保存。')
              : error === 'stale'
                ? t('预览已更新，请重新查看。')
                : t('本地服务未连接，修改尚未保存。')}
          </span>
          <button
            className="btn"
            onClick={() => download(graph.name + '.json', new Blob([data], { type: 'application/json' }))}
          >
            {t('另存为 JSON')}
          </button>
          {!dirty && (
            <button className="btn" onClick={retry}>
              {t('重新加载')}
            </button>
          )}
          {dirty && error === 'conflict' && (
            <button
              className="btn"
              onClick={() => {
                if (confirm(t('重新加载会丢弃本页未保存的修改，确定继续吗？'))) retry()
              }}
            >
              {t('重新加载')}
            </button>
          )}
        </div>
      ),
    }
  if (!draft) return { version, dirty, locked, error, panel: null }
  const summary = reviewItems(current.graph, draft.graph)
  const issues = checkGraph(draft.graph)
  return {
    version,
    locked,
    dirty,
    error,
    panel: (
      <>
        <div className="workspace-banner">
          <Sparkles size={17} />
          <span>{t('AI 修改待确认，当前流程只读')}</span>
          <button className="btn primary" onClick={() => setReview(true)}>
            {t('查看变更')}
          </button>
        </div>
        {review && (
          <Modal wide name={t('AI 修改预览')} close={() => setReview(false)}>
            <div className="review-meta">
              <strong>
                {t('变更摘要')} · {summary.length}
              </strong>
              <button onClick={() => setOriginal(!original)}>
                {original ? t('查看修改后') : t('对比原流程')}
              </button>
            </div>
            <div className="review-list">
              {summary.map(({ summary, details }, i) =>
                details?.length ? (
                  <details key={draft.id + i}>
                    <summary>{summary}</summary>
                    {details.map((line, j) => (
                      <p key={j}>{line}</p>
                    ))}
                  </details>
                ) : (
                  <div key={i}>{summary}</div>
                ),
              )}
            </div>
            {issues.length > 0 && (
              <details className="review-issues">
                <summary>{t('流程有 {count} 处待完善，可先导出草稿。', { count: issues.length })}</summary>
                {issues.map((v, i) => (
                  <p key={i}>{v.message}</p>
                ))}
              </details>
            )}
            <div className="review-meta">
              <span>
                {original ? t('原流程') : t('修改后')} · {(original ? current.graph : draft.graph).name}
              </span>
              <button onClick={() => setExpanded(!expanded)}>
                {expanded ? t('适应窗口') : t('放大预览')}
              </button>
            </div>
            <div className={'preview png review-image' + (expanded ? ' zoomed' : '')}>
              <DiagramImage graph={original ? current.graph : draft.graph} showIO showRemarks />
            </div>
            <div className="modal-footer">
              <button className="btn" disabled={busy} onClick={() => decide('discard')}>
                {t('放弃修改')}
              </button>
              <button className="btn primary" disabled={busy} onClick={() => decide('accept')}>
                <Check />
                {t('接受修改')}
              </button>
            </div>
          </Modal>
        )}
      </>
    ),
  }
}
