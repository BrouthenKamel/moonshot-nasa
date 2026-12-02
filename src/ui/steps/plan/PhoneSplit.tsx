import type { CSSProperties, ReactNode } from 'react'
import { Btn } from '../../kit'

/*
 * The phone layout of a step that is a picture plus controls (Plan, Science, Orbit): the picture on
 * top at a fixed share of the height, the controls in a column of their own that scrolls under it,
 * and the way on floating at the foot where a thumb reaches it. On its side (a short, wide window)
 * the picture takes the left part with the way on under it, and the controls fill the right.
 * Desktop never renders this: each screen switches on usePhone().
 */

export function PhoneSplit({
  view,
  next,
  children,
  viewShare = 38,
  sideShare = 46,
}: {
  /** The picture: a relative box that clips (a canvas with its overlays) */
  view: ReactNode
  /** The way on (PhoneNext) */
  next: ReactNode
  /** The controls; they scroll */
  children: ReactNode
  /** Share of the height the picture takes upright, in percent */
  viewShare?: number
  /** Share of the width the picture takes on its side, in percent */
  sideShare?: number
}) {
  const vars = { '--phone-view': `${viewShare}%`, '--phone-side': `${sideShare}%` } as CSSProperties
  return (
    <div
      style={vars}
      className="grid h-full min-h-0 grid-cols-1 grid-rows-[var(--phone-view)_minmax(0,1fr)] bg-ink-0 short:grid-cols-[var(--phone-side)_minmax(0,1fr)] short:grid-rows-[minmax(0,1fr)_auto]"
    >
      <div className="relative min-h-0 overflow-hidden short:col-start-1 short:row-start-1">{view}</div>
      <div className="col-start-1 row-start-2 min-h-0 overflow-y-auto overscroll-contain px-3 pb-20 pt-3 short:col-start-2 short:row-span-2 short:row-start-1 short:pb-3">
        {children}
      </div>
      {next}
    </div>
  )
}

/**
 * The way on, floating over the foot of the controls (upright) or under the picture (on its side).
 * Full width but for the left corner, which the narrator's portrait keeps.
 */
export function PhoneNext({ label, onClick, disabled = false, testId }: { label: ReactNode; onClick: () => void; disabled?: boolean; testId?: string }) {
  return (
    <div className="pointer-events-none z-10 col-start-1 row-start-2 self-end bg-gradient-to-t from-ink-0 from-60% to-transparent px-3 pb-3 pt-6 short:self-auto short:bg-none short:pb-2 short:pt-2">
      <Btn
        variant="primary"
        type="button"
        data-testid={testId}
        disabled={disabled}
        onClick={onClick}
        className="pointer-events-auto ml-auto flex min-h-11 w-[calc(100%-3.25rem)] justify-center"
      >
        {label}
      </Btn>
    </div>
  )
}
