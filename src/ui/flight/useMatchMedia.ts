import { useSyncExternalStore } from 'react'

/** A CSS media query, live: for the few layout choices that classes alone cannot make */
export function useMatchMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {}
      const mq = window.matchMedia(query)
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    },
    () => (typeof window !== 'undefined' && !!window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  )
}

/** A phone on its side: little height (the `short:` variant in index.css) */
export const SHORT_QUERY = '(max-height: 520px) and (orientation: landscape)'
/** The desktop layout: the base's panels float over the map from here (Tailwind `lg`) */
export const WIDE_QUERY = '(min-width: 1024px)'
