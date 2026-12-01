import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * A full-screen layer (a modal, a minigame) drawn on the page itself, so no box around the flight
 * (overflow, a transform, a narrower side-panel layout) can cut it off. Where there is no page to draw
 * on (server rendering, tests) or `when` is off, the layer stays where it is written.
 */
export function BodyPortal({ children, when = true }: { children: ReactNode; when?: boolean }) {
  return when && typeof document !== 'undefined' ? createPortal(children, document.body) : <>{children}</>
}
