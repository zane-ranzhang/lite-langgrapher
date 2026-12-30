import { t } from './i18n.ts'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MessageSquareText } from 'lucide-react'

export function Remark({ text, agent = false }: { text: string; agent?: boolean }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const [open, setOpen] = useState<'hover' | 'focus' | 'pinned' | null>(null)
  const label = agent ? t('Agent 备注') : t('节点备注')

  // A portal keeps the text at reading size regardless of canvas zoom.
  useLayoutEffect(() => {
    if (!open) return
    const anchor = button.current!.getBoundingClientRect()
    const tip = card.current!
    const margin = 12
    const below = window.innerHeight - anchor.bottom - margin
    const above = anchor.top - margin
    const up = below < tip.offsetHeight && above > below
    const x = anchor.left + anchor.width / 2
    const left = Math.max(
      margin,
      Math.min(x - tip.offsetWidth / 2, window.innerWidth - tip.offsetWidth - margin),
    )
    tip.style.left = left + 'px'
    tip.style.top = (up ? anchor.top - tip.offsetHeight : anchor.bottom) + 'px'
    tip.style.setProperty('--arrow', Math.max(16, Math.min(tip.offsetWidth - 16, x - left)) + 'px')
    tip.dataset.side = up ? 'above' : 'below'
  }, [open, text])

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(null)
    const outside = (event: Event) => {
      const target = event.target as Node
      if (!button.current?.contains(target) && !card.current?.contains(target)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        close()
      }
    }
    window.addEventListener('keydown', escape, true)
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('wheel', outside, true)
    window.addEventListener('resize', close)
    return () => {
      window.clearTimeout(timer.current)
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('wheel', outside, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  const leave = () => {
    if (open === 'hover') timer.current = window.setTimeout(() => setOpen(null), 120)
  }
  const enter = () => {
    window.clearTimeout(timer.current)
    setOpen((current) => current ?? 'hover')
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        title=""
        className="remark-button nodrag nopan"
        aria-label={agent ? t('查看 Agent 备注') : t('查看节点备注')}
        aria-expanded={!!open}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'touch') enter()
        }}
        onPointerLeave={leave}
        onFocus={() => setOpen('focus')}
        onBlur={(e) => {
          if (open === 'focus' || (e.relatedTarget && !card.current?.contains(e.relatedTarget))) setOpen(null)
        }}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((value) => (value === 'pinned' ? null : 'pinned'))
        }}
      >
        <MessageSquareText size={15} />
      </button>
      {open &&
        createPortal(
          <div
            ref={card}
            className="remark-popover"
            role="tooltip"
            id={id}
            onPointerEnter={enter}
            onPointerLeave={leave}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="remark-card">
              <strong>
                <MessageSquareText size={15} />
                {label}
              </strong>
              <div className="remark-content">{text}</div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
