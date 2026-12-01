import { useSyncExternalStore } from 'react'

/**
 * A CSS media query as a React value, for the few places where a phone needs different behaviour
 * rather than different styles (the mentor folds, the caption toast follows the header).
 * Styles alone belong in Tailwind classes (`max-sm:`, `short:`, `touch:`, see src/index.css).
 * Server rendering and unit tests (no window) read it as false, so they see the desktop layout.
 */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
      const m = window.matchMedia(query)
      m.addEventListener('change', onChange)
      return () => m.removeEventListener('change', onChange)
    },
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    () => false,
  )
}

/** The same two cases as the `max-sm:` and `short:` classes: a phone upright, or on its side */
export const PHONE_QUERY = '(max-width: 639px), (max-height: 520px) and (orientation: landscape)'

export function usePhone(): boolean {
  return useMedia(PHONE_QUERY)
}
