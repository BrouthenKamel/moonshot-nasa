import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { audio, useAudioSettings } from '../../assets/audio'
import { usePhone } from './useMedia'

/**
 * Where the voice loop's caption shows. By default a toast under the top bar (App renders it once).
 * A screen can host it in its own body instead (Go/No-Go, QC 15 Nov: the toast covered the header chips
 * and the step tabs); while such a host is mounted, the toast at the top stands aside.
 * A full-screen show can hide every caption while it plays (useHideCaptions).
 */
const useCaptionHosts = create<{ hosts: number; hidden: number }>(() => ({ hosts: 0, hidden: 0 }))

/**
 * While a full-screen show plays (the mission payoff), no voice-loop caption is drawn over it, and the
 * lines still queued from the flight are dropped: they no longer apply (QC 15 Nov: "Radiation hit…" was
 * drawn over the payoff's first shot).
 */
export function useHideCaptions() {
  useEffect(() => {
    audio.hush()
    useCaptionHosts.setState((s) => ({ hidden: s.hidden + 1 }))
    return () => useCaptionHosts.setState((s) => ({ hidden: s.hidden - 1 }))
  }, [])
}

function Line({ caption }: { caption: string }) {
  return (
    <div className="fp-sheet caption-in flex max-w-xl items-baseline gap-3 border-l-[3px] border-l-go px-4 py-2 text-sm text-paper max-sm:gap-2 max-sm:px-3 max-sm:py-1.5 max-sm:text-[13px] max-sm:leading-snug short:max-w-md short:py-1">
      <span className="fp-label shrink-0 text-[0.62rem] text-go">Loop</span>
      <span>{caption}</span>
    </div>
  )
}

/**
 * Phones: the bottom edge of the top bar, so the toast sits under it whatever the bar holds
 * (one row on the report, two with the step bar while designing) and never on its buttons.
 * null until measured; the desktop top (72 px) stays as it was.
 */
function useHeaderBottom(on: boolean): number | null {
  const [bottom, setBottom] = useState<number | null>(null)
  useEffect(() => {
    if (!on) return
    let box: Element | null = null
    let ro: ResizeObserver | undefined
    const measure = () => {
      const header = document.querySelector('header')
      setBottom(header ? Math.round(header.getBoundingClientRect().bottom) : null)
      if (header !== box) {
        ro?.disconnect()
        box = header
        if (header && typeof ResizeObserver !== 'undefined') {
          ro = new ResizeObserver(measure)
          ro.observe(header)
        }
      }
    }
    measure()
    // The bar is swapped when the screen changes: look again when the page changes shape
    const watch = new MutationObserver(measure)
    watch.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('resize', measure)
    return () => {
      ro?.disconnect()
      watch.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [on])
  return bottom
}

/** Subtitles for the voice loop: what mission control just said. Shown even with the sound off. */
export function Captions() {
  const caption = useAudioSettings((s) => s.caption)
  const aside = useCaptionHosts((s) => s.hosts > 0 || s.hidden > 0)
  const phone = usePhone()
  const headerBottom = useHeaderBottom(phone && !aside)
  if (aside) return null
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[72px] z-[60] flex justify-center px-4 max-sm:px-2"
      style={phone && headerBottom !== null ? { top: headerBottom + 4 } : undefined}
    >
      {caption && <Line caption={caption} />}
    </div>
  )
}

/** The caption inside a screen's body; it keeps its height while empty so nothing below jumps */
export function InlineCaptions({ className = '' }: { className?: string }) {
  const caption = useAudioSettings((s) => s.caption)
  const hidden = useCaptionHosts((s) => s.hidden > 0)
  useEffect(() => {
    useCaptionHosts.setState((s) => ({ hosts: s.hosts + 1 }))
    return () => useCaptionHosts.setState((s) => ({ hosts: s.hosts - 1 }))
  }, [])
  return (
    <div aria-live="polite" data-testid="inline-captions" className={`flex min-h-[2.4rem] justify-center ${className}`}>
      {caption && !hidden && <Line caption={caption} />}
    </div>
  )
}
