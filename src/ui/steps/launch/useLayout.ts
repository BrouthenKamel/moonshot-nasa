import { useMedia } from '../../kit/useMedia'

/**
 * Which arrangement a design step takes (mobile pass, Dec 2026):
 * - 'wide': desktop and big tablets, the scene full-bleed with panels floating over it (unchanged);
 * - 'portrait': a phone held upright (or a tablet upright): the scene on top at a fixed share of the
 *   height, everything else stacked under it, one page that scrolls;
 * - 'landscape': a phone on its side: the scene on the left, one scrolling column on the right.
 *
 * The same media queries as the `short:` variant of index.css, so CSS and this hook agree. Anything
 * that is only a size or spacing change is a Tailwind variant; this hook is for the screens whose
 * parts are arranged in a different order or nesting. No window (server rendering, tests): 'wide'.
 */
export type Layout = 'wide' | 'portrait' | 'landscape'

const LANDSCAPE = '(max-height: 520px) and (orientation: landscape) and (max-width: 1023px)'
const PORTRAIT = '(max-width: 767px), (max-width: 1023px) and (orientation: portrait)'

/** The arrangement for the current window */
export function useLayout(): Layout {
  const landscape = useMedia(LANDSCAPE)
  const portrait = useMedia(PORTRAIT)
  return landscape ? 'landscape' : portrait ? 'portrait' : 'wide'
}
