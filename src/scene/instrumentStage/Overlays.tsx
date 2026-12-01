import type { ReactNode } from 'react'
import { Eng, Tag } from '../../ui/kit'
import { COVERAGE_TARGET, activityText, passesText, type StageForecast, type InstrumentView } from './stageModel'

/** A matte read-out sheet over the 3D stage: ink, hairline, no blur */
// Not .fp-sheet: its unlayered position:relative would beat the absolute placement over the stage
const panel = 'border border-rule bg-ink-1/90'
const TAU = Math.PI * 2

/** Coverage dial: the arc is ice (cyan) once the forecast meets the target, caution below it */
function Ring({ value, ok, className = 'h-16 w-16' }: { value: number; ok: boolean; className?: string }) {
  const r = 30
  const c = TAU * r
  const tone = ok ? 'var(--color-ice)' : 'var(--color-caution)'
  return (
    <svg viewBox="0 0 80 80" className={`shrink-0 ${className}`} aria-hidden>
      <circle cx="40" cy="40" r={r} fill="none" stroke="var(--color-rule)" strokeWidth="6" />
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke={tone}
        strokeWidth="6"
        strokeDasharray={`${(Math.min(100, value) / 100) * c} ${c}`}
        transform="rotate(-90 40 40)"
        style={{ transition: 'stroke-dasharray 500ms' }}
      />
      <line x1="40" y1="6" x2="40" y2="16" stroke="var(--color-paper)" strokeWidth="1.5" transform={`rotate(${(COVERAGE_TARGET / 100) * 360} 40 40)`} />
      <text x="40" y="45" textAnchor="middle" fontSize="15" fontWeight="600" fontFamily="var(--font-mono)" fill={tone}>
        {value.toFixed(0)}%
      </text>
    </svg>
  )
}

/** The building's title line, in the format every building uses. */
export function TitleLine() {
  return (
    <div className="flex items-center gap-2 border border-b-0 border-rule bg-ink-1 px-4 py-2">
      <span aria-hidden className="h-2 w-2 bg-[var(--role-accent)]" />
      <span className="fp-label text-[11px] text-paper-dim">RESEARCH LAB · LUNAR ICE MAPPER · INSTRUMENTS</span>
    </div>
  )
}

/** Story: the coverage dial and one verdict. Engineer: what the forecast is made of. */
/** `inline` draws no sheet of its own: it sits inside the parent's panel (the Science step's one dashboard) */
export function ForecastPanel({ forecast, altitudeKm, inline = false }: { forecast: StageForecast; altitudeKm: number; inline?: boolean }) {
  return (
    <div className={`hud-fade pointer-events-none ${inline ? '' : `absolute left-3 top-3 max-w-sm p-2.5 pr-4 ${panel}`}`}>
      <div className="flex items-center gap-3">
        <Ring value={forecast.coverage} ok={forecast.meetsTarget} />
        <div className="text-xs text-paper-dim">
          <div className="fp-label text-[10px] text-paper-faint">Ice coverage forecast</div>
          <div className={`text-sm font-semibold ${forecast.meetsTarget ? 'text-ice' : 'text-caution'}`}>
            {forecast.meetsTarget ? 'Maps enough of the ice' : 'Not enough ice mapped'}
          </div>
          <Eng as="div" className="fp-data text-[11px]">
            <div>after 12 clean months · target {COVERAGE_TARGET}%</div>
            <div>
              sunlit ground {forecast.context.toFixed(0)}% · science data {forecast.dataMB.toFixed(0)} MB
            </div>
            <div>{passesText(forecast.passesPerTurn)}</div>
            {forecast.outreachMB > 0.5 && <div>pictures {forecast.outreachMB.toFixed(0)} MB</div>}
          </Eng>
        </div>
      </div>
      {/* The orbit is only the thing to change when something aboard can read ice */}
      {forecast.canMapIce && <div className="mt-2 text-[11px] text-paper-faint">Tested at your planned orbit, {altitudeKm} km over the pole: change it in Orbit</div>}
      {forecast.reasons.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-rule pt-2 text-xs text-caution">
          {forecast.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** On a phone: the forecast in one glance over the picture (the full panel sits in the column below it) */
export function ForecastChip({ forecast }: { forecast: StageForecast }) {
  return (
    <div className={`hud-fade pointer-events-none absolute left-2 top-2 flex items-center gap-2 py-1 pl-1 pr-3 ${panel}`}>
      <Ring value={forecast.coverage} ok={forecast.meetsTarget} className="h-11 w-11" />
      <div className="leading-tight">
        <div className="fp-label text-[0.56rem] text-paper-faint">Ice coverage forecast</div>
        <div className={`text-[0.78rem] font-semibold ${forecast.meetsTarget ? 'text-ice' : 'text-caution'}`}>
          {forecast.meetsTarget ? 'Maps enough of the ice' : 'Not enough ice mapped'}
        </div>
      </div>
    </div>
  )
}

export function PassChip({ overShadow }: { overShadow: boolean }) {
  return (
    <Tag tone={overShadow ? 'ice' : 'neutral'} className="bg-ink-1/90">
      {overShadow ? 'Over a crater that never sees the Sun' : 'Over sunlit ground'}
    </Tag>
  )
}

function countsAsText(v: InstrumentView): string {
  if (v.countsAs === 'ice') return `maps ice: ${(v.iceRatePerTurn * 100).toFixed(1)}% of what is left, per month`
  if (v.countsAs === 'context') return 'maps sunlit ground only: adds no ice coverage'
  return 'pictures only: adds no ice coverage'
}

/**
 * `top` puts them in the top-right corner, for a stage with the instrument picks along its foot.
 * `inline` lays them in the page's own column (a phone), a full-width list without the pass chip.
 */
export function ReadOuts({ views, overShadow, top = false, inline = false }: { views: InstrumentView[]; overShadow: boolean; top?: boolean; inline?: boolean }) {
  return (
    <div className={inline ? 'flex w-full flex-col gap-1.5' : `hud-fade pointer-events-none absolute right-3 flex w-80 flex-col items-end gap-1.5 ${top ? 'top-3' : 'bottom-3'}`}>
      {!inline && <PassChip overShadow={overShadow} />}
      {views.length === 0 && <div className={`w-full px-3 py-2 text-sm text-paper-dim ${panel}`}>The instrument bay is empty. Pick one or two.</div>}
      {views.map((v) => {
        const text = activityText(v, overShadow)
        const tone = v.outOfRange || v.veryWeak ? 'text-nogo' : text.startsWith('Blind') ? 'text-paper-faint' : v.countsAs === 'ice' ? 'text-ice' : 'text-paper'
        return (
          <div key={v.id} className={`w-full px-3 py-2 text-xs ${panel}`}>
            <div className="flex items-center gap-2">
              <span aria-hidden className="h-2 w-2" style={{ background: v.color }} />
              <span className="font-semibold text-paper">{v.name}</span>
              <Eng
                className={`ml-auto fp-data ${v.strength >= 0.99 ? 'text-go' : v.strength >= 0.2 ? 'text-caution' : 'text-nogo'}`}
              >
                {Math.round(v.strength * 100)}% strength
              </Eng>
            </div>
            <div className={tone}>{text}</div>
            <Eng as="div" className="mt-0.5 text-paper-faint">
              {countsAsText(v)}
            </Eng>
            {v.problems.map((p) => (
              <div key={p} className="text-caution">
                {p}
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

/**
 * The top-left dashboard of the Science stage: the forecast, and under it whatever `topLeft` holds.
 * It needs no 3D, so the screen shows it at once while the scene loads (LiveForecastCorner).
 */
export function ForecastCorner({ forecast, altitudeKm, topLeft }: { forecast: StageForecast; altitudeKm: number; topLeft?: ReactNode }) {
  return (
    <div className="hud-panel pointer-events-none absolute left-3 top-3 flex w-[23rem] max-w-[40%] flex-col gap-2.5 rounded-xl p-3.5">
      <ForecastPanel forecast={forecast} altitudeKm={altitudeKm} inline />
      {topLeft && <div className="border-t border-rule pt-2.5">{topLeft}</div>}
    </div>
  )
}
