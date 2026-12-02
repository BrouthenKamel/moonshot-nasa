import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { getGlossaryEntry } from '../data/glossary'

interface TooltipProps {
  term: string
  children: React.ReactNode
}

/** Space kept between a popup and the window edge, in pixels */
const EDGE = 8

/**
 * Keeps an open popup inside the window. The popup sits centred above its word; when that would
 * run past the left or right edge (a word near the edge of a phone screen) it slides sideways, and
 * when there is no room above it opens below. Nothing moves when it already fits, so the desktop
 * placement is unchanged. `dx` is the sideways slide; the arrow slides back by the same amount.
 */
function useKeepInView(open: boolean, triggerRef: RefObject<HTMLElement | null>, popRef: RefObject<HTMLElement | null>) {
  const [fit, setFit] = useState({ dx: 0, below: false })
  useLayoutEffect(() => {
    if (!open) return
    const pop = popRef.current
    const trigger = triggerRef.current
    if (!pop || !trigger) return
    const p = pop.getBoundingClientRect()
    const t = trigger.getBoundingClientRect()
    const vw = document.documentElement.clientWidth
    const vh = document.documentElement.clientHeight
    // Where it would sit without the slide it already has
    const left = p.left - fit.dx
    const right = p.right - fit.dx
    let dx = 0
    if (left < EDGE) dx = EDGE - left
    else if (right > vw - EDGE) dx = vw - EDGE - right
    const room = p.height + 12
    const below = t.top < room && vh - t.bottom > t.top
    if (dx !== fit.dx || below !== fit.below) setFit({ dx, below })
    // Measured once per opening: the popup does not change size while it is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  return fit
}

/**
 * A word with its glossary explanation. It opens on hover and on keyboard focus, and on a tap
 * on a touch screen (a second tap, a tap elsewhere or Escape closes it); screen readers read the
 * explanation as its description.
 */
export function Tooltip({ term, children }: TooltipProps) {
  const [isOpen, setIsOpen] = useState(false)
  const timeoutRef = useRef<number | null>(null)
  const id = useId()
  const rootRef = useRef<HTMLSpanElement>(null)
  const popRef = useRef<HTMLSpanElement>(null)
  // A finger is on this word: the mouse and focus events a tap makes up must not fight the tap
  const touching = useRef(false)
  // Opened by a tap: stays open until a tap elsewhere. A phone makes up a mouse-leave a moment after a tap.
  const byTouch = useRef(false)

  const entry = useMemo(() => getGlossaryEntry(term) ?? null, [term])
  const fit = useKeepInView(isOpen, rootRef, popRef)

  const close = () => {
    byTouch.current = false
    setIsOpen(false)
  }
  const later = (open: boolean, ms: number) => {
    if (touching.current || (!open && byTouch.current)) return
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = window.setTimeout(() => setIsOpen(open), ms)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
  }

  // Open: a press anywhere outside the word closes it (touch has no mouse-leave)
  useEffect(() => {
    if (!isOpen) return
    const away = (e: PointerEvent) => {
      if (rootRef.current && e.target instanceof Node && rootRef.current.contains(e.target)) return
      byTouch.current = false
      setIsOpen(false)
    }
    window.addEventListener('pointerdown', away, true)
    return () => window.removeEventListener('pointerdown', away, true)
  }, [isOpen])

  if (!entry) {
    return <>{children}</>
  }

  return (
    <span
      ref={rootRef}
      tabIndex={0}
      aria-describedby={id}
      className="pointer-events-auto relative cursor-help border-b border-dotted border-current focus:outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-kapton"
      onPointerDown={(e) => {
        touching.current = e.pointerType === 'touch' || e.pointerType === 'pen'
      }}
      onClick={() => {
        if (!touching.current) return
        touching.current = false
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        byTouch.current = !isOpen
        setIsOpen(!isOpen)
      }}
      onPointerUp={() => {
        // The click of a tap follows at once; a long press makes none, and must not leave this set
        window.setTimeout(() => {
          touching.current = false
        }, 500)
      }}
      onPointerCancel={() => {
        touching.current = false
      }}
      onMouseEnter={() => later(true, 300)}
      onMouseLeave={() => later(false, 100)}
      onFocus={() => {
        if (touching.current) return
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        setIsOpen(true)
      }}
      onBlur={close}
      onKeyDown={onKeyDown}
    >
      {children}
      <span
        ref={popRef}
        id={id}
        role="tooltip"
        style={fit.dx ? { marginLeft: fit.dx } : undefined}
        className={`absolute left-1/2 z-50 block w-72 max-w-[calc(100vw-1rem)] -translate-x-1/2 rounded-[2px] border border-rule-strong bg-ink-3 p-3 text-left text-sm font-normal normal-case tracking-normal text-paper ${
          fit.below ? 'top-full mt-2' : 'bottom-full mb-2'
        } ${isOpen ? '' : 'hidden'}`}
        onMouseEnter={() => later(true, 0)}
        onMouseLeave={() => later(false, 100)}
      >
        <span className="fp-label block text-kapton">{entry.term}</span>
        <span className="mt-1 block text-paper">{entry.definition}</span>
        {entry.example && <span className="mt-2 block border-t border-rule pt-1.5 text-xs text-paper-dim">Example: {entry.example}</span>}
        <span
          style={fit.dx ? { marginLeft: -fit.dx } : undefined}
          className={`absolute left-1/2 -translate-x-1/2 border-4 border-transparent ${fit.below ? 'bottom-full border-b-rule-strong' : 'top-full border-t-rule-strong'}`}
        />
      </span>
    </span>
  )
}

interface ExplainProps {
  children: React.ReactNode
  explanation: string
}

export function Explain({ children, explanation }: ExplainProps) {
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const fit = useKeepInView(isOpen, rootRef, popRef)

  return (
    <span ref={rootRef} className="relative">
      {/* 16 px picture; on a touch screen the tap target grows to about 40 px around it */}
      <button
        type="button"
        className="fp-data relative ml-1 inline-flex h-4 w-4 items-center justify-center border border-rule-strong text-[10px] text-paper-dim hover:border-kapton hover:text-paper touch:after:absolute touch:after:-inset-3 touch:after:content-['']"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Explain"
        aria-expanded={isOpen}
      >
        ?
      </button>
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div
            ref={popRef}
            style={fit.dx ? { marginLeft: fit.dx } : undefined}
            className={`absolute left-1/2 z-50 w-64 max-w-[calc(100vw-1rem)] -translate-x-1/2 rounded-[2px] border border-rule-strong bg-ink-3 p-3 text-sm text-paper ${
              fit.below ? 'top-full mt-2' : 'bottom-full mb-2'
            }`}
          >
            <div className="fp-label text-kapton">{children}</div>
            <div className="mt-1 text-paper-dim">{explanation}</div>
            <div
              style={fit.dx ? { marginLeft: -fit.dx } : undefined}
              className={`absolute left-1/2 -translate-x-1/2 border-4 border-transparent ${fit.below ? 'bottom-full border-b-rule-strong' : 'top-full border-t-rule-strong'}`}
            />
          </div>
        </>
      )}
    </span>
  )
}
