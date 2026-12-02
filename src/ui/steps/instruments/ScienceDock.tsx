import { useRef } from 'react'
import { usePhone } from '../../kit/useMedia'
import { instruments, type InstrumentPart } from '../../../data/parts'
import { audio } from '../../../assets/audio'
import { assetUrl } from '../../../assets/url'
import { choiceArt } from '../../../assets/catalogueArt'
import { instrumentLock } from '../../../scene/instrumentStage/labLocks'
import { MAX_INSTRUMENTS } from '../../../scene/instrumentStage/stageModel'
import { useUiStore } from '../../../state/uiStore'
import {
  altitudeText,
  blockedThud,
  instrumentCardView,
  instrumentColor,
  instrumentShortName,
  lessonText,
  readsLabel,
  playToggle,
  rowFocusKey,
} from '../../../scene/instrumentStage/instrumentCards'

/*
 * The Science step's picks, laid over the foot of the 3D stage: the four instruments as small
 * tiles (the hovered one's details float in the top-left corner, InstrumentSpec). A click puts an instrument
 * aboard or takes it off; hover (or focus) previews it on the stage.
 */

function Tile({
  inst,
  on,
  day,
  index,
  setRef,
  focusAt,
  onToggle,
  onHover,
  phone = false,
}: {
  inst: InstrumentPart
  on: boolean
  day: number
  index: number
  setRef: (index: number, el: HTMLButtonElement | null) => void
  focusAt: (index: number) => void
  onToggle: (id: string) => void
  onHover: (id: string | null) => void
  /** A row tile (picture beside the words) that fills its grid cell, for a phone's two-by-two tray */
  phone?: boolean
}) {
  const view = instrumentCardView(inst, on, instrumentLock(inst.id, day))
  const portrait = choiceArt(inst.id)?.portrait
  const color = instrumentColor(inst.id)
  // The hint ladder: after the same instrument failure twice, the cards that see into shadow stand out
  const hint = useUiStore((s) => s.fixHint)
  const hinted = hint?.decision === 'Instrument choice' && inst.seesShadow && !on
  return (
    <div {...blockedThud(view.blocked)}>
      <button
        ref={(el) => setRef(index, el)}
        type="button"
        aria-pressed={on}
        aria-label={view.ariaLabel}
        disabled={view.blocked}
        title={view.reason ?? undefined}
        data-choice-id={inst.id}
        onPointerEnter={(e) => {
          // A finger "enters" on every tap and the pick makes its own sound: no hover tick on touch
          if (!view.blocked && e.pointerType !== 'touch') audio.play('sfx.hover')
          onHover(inst.id)
        }}
        onFocus={() => onHover(inst.id)}
        onKeyDown={(e) => {
          const next = rowFocusKey(e.key, index, instruments.length)
          if (next === null) return
          e.preventDefault()
          focusAt(next)
        }}
        onClick={() => {
          playToggle(inst.id, on)
          onToggle(inst.id)
        }}
        className={`relative flex overflow-hidden rounded-lg border text-left transition-colors disabled:opacity-40 ${phone ? 'min-h-[4.75rem] w-full flex-row' : 'w-32 flex-col'} ${hinted ? 'animate-pulse ring-2 ring-kapton ' : ''}${
          on ? 'border-kapton bg-ink-2 shadow-[0_0_0_1px_var(--color-kapton)]' : 'border-rule bg-ink-1/80 hover:border-rule-strong hover:bg-ink-2'
        }`}
      >
        <div className={`relative bg-ink-1 ${phone ? 'w-[4.5rem] shrink-0' : 'h-20 w-full'}`}>
          {portrait && <img src={assetUrl(portrait)} alt="" draggable={false} className="h-full w-full object-contain p-1.5" />}
          {on && <span className={`absolute rounded-sm bg-kapton px-1 py-px fp-label text-[0.56rem] font-bold text-ink-0 ${phone ? 'left-1 top-1' : 'right-1.5 top-1.5'}`}>Aboard</span>}
        </div>
        <div className={phone ? 'min-w-0 flex-1 px-2 pb-2 pt-1.5' : 'px-2 pb-2 pt-1'}>
          <div className={`text-[0.8rem] font-semibold leading-tight text-paper ${phone ? '' : 'min-h-[2.1em]'}`}>{instrumentShortName(inst)}</div>
          <div className={`text-[0.64rem] leading-tight ${phone ? 'mt-0.5' : 'min-h-[2.4em]'} ${inst.seesShadow ? 'text-ice' : 'text-paper-faint'}`}>
            {readsLabel(inst)}
          </div>
          {/* A tap has no hover text: a locked instrument says why in the tile itself */}
          {phone && view.reason && <div className="mt-0.5 text-[0.62rem] leading-tight text-caution">{view.reason}</div>}
        </div>
        {/* Its beam colour, lit when aboard: the same colour as its beam and read-out on the stage */}
        <span aria-hidden className={`h-[3px] w-full ${phone ? 'absolute inset-x-0 bottom-0' : ''}`} style={{ background: color, opacity: on ? 0.9 : 0.25 }} />
      </button>
    </div>
  )
}

/** The hovered instrument's details: the Science step shows them in its dashboard, under the forecast */
export function InstrumentSpec({ inst, on }: { inst: InstrumentPart; on: boolean }) {
  const phone = usePhone()
  const rows: [string, string][] = [
    ['Works', altitudeText(inst)],
    ['Data', `${inst.dataPerTurn} MB/month`],
    ['Power', `${Math.abs(inst.power)} W`],
    ['Mass', `${inst.mass} kg`],
    ['Size', `${inst.volume} U`],
    ['Cost', `$${inst.cost}M`],
  ]
  return (
    <div aria-live="polite" className="text-paper">
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 font-display text-base font-bold leading-tight">{inst.name}</span>
        <span className={`shrink-0 fp-label text-[0.6rem] ${on ? 'text-kapton' : 'text-paper-faint'}`}>{on ? 'Aboard' : phone ? 'Tap to add' : 'Click to add'}</span>
      </div>
      <div className="fp-label text-[0.6rem] text-paper-faint">Like {inst.flownOn}</div>
      <p className={`mt-2 text-[0.74rem] font-semibold ${inst.seesShadow ? 'text-ice' : 'text-caution'}`}>{lessonText(inst)}</p>
      <p className="mt-1 line-clamp-3 text-[0.74rem] leading-snug text-paper-dim">{inst.description}</p>
      <dl className="mt-2.5 grid grid-cols-3 gap-1">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0 bg-ink-1 px-2 py-1">
            <dt className="text-[0.58rem] uppercase tracking-wider text-paper-faint">{k}</dt>
            <dd className="truncate fp-data text-[0.74rem] text-paper">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function ScienceDock({
  chosen,
  day,
  onToggle,
  onHover,
  next,
  overMass = null,
}: {
  chosen: string[]
  day: number
  onToggle: (id: string) => void
  /** The instrument under the pointer or focus (null when none): the step previews it and shows its details */
  onHover: (id: string | null) => void
  next: { label: string; onClick: () => void }
  /** One line under the tray when adding an ice instrument pushed the design over mass (see overMassHint) */
  overMass?: string | null
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const hover = onHover
  const fixHint = useUiStore((s) => s.fixHint)
  return (
    <div className="pointer-events-none absolute bottom-4 left-20 right-4 z-10 flex items-end gap-3">
      <div
        className="hud-panel pointer-events-auto rounded-xl p-3"
        onPointerLeave={() => hover(null)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hover(null)
        }}
      >
        {/* The hint ladder's note: at the tray's left edge, tray width, just above "Pick up to 2" */}
        {fixHint?.step === 'instruments' && (
          <div role="note" data-testid="fix-hint" className="pointer-events-none absolute bottom-full left-0 mb-2 w-full border border-kapton/60 bg-ink-1/95 px-3 py-1.5 text-xs text-paper">
            <span className="fp-label mr-2 text-kapton">Fix this here</span>
            {fixHint.why}
          </div>
        )}
        <div className="flex items-baseline justify-between gap-4">
          <span className="fp-label text-[0.68rem] tracking-[0.16em] text-paper">Pick up to {MAX_INSTRUMENTS}</span>
          <span className="fp-data text-[0.68rem] text-paper-faint">
            {chosen.length} of {MAX_INSTRUMENTS} aboard · a third swaps out the oldest
          </span>
        </div>
        <div role="group" aria-label={`Instruments: pick up to ${MAX_INSTRUMENTS}`} className="mt-2 flex gap-2">
          {instruments.map((inst, i) => (
            <Tile
              key={inst.id}
              inst={inst}
              on={chosen.includes(inst.id)}
              day={day}
              index={i}
              setRef={(at, el) => {
                refs.current[at] = el
              }}
              focusAt={(at) => refs.current[at]?.focus()}
              onToggle={onToggle}
              onHover={hover}
            />
          ))}
        </div>
        {overMass && (
          <p role="status" data-testid="over-mass" className="mt-2 text-xs font-semibold text-nogo">
            {overMass}
          </p>
        )}
      </div>

      <div className="pointer-events-auto ml-auto flex flex-col items-end gap-2">
        {chosen.length === 0 && <div className="hud-panel rounded-lg px-3 py-2 text-sm text-nogo">Pick at least one instrument to go on.</div>}
        <button type="button" onClick={next.onClick} disabled={chosen.length === 0} className="tactical-btn-next whitespace-nowrap px-6 disabled:opacity-40">
          {next.label}
        </button>
      </div>
    </div>
  )
}

/**
 * The picks on a phone, in the page's own column: the four instruments as a two-by-two grid of row
 * tiles, the over-mass line and the reason the way on is shut. A tap picks (or takes off) and the
 * screen shows the tapped one's details under the grid.
 */
export function PhoneTray({
  chosen,
  day,
  onToggle,
  overMass = null,
}: {
  chosen: string[]
  day: number
  onToggle: (id: string) => void
  overMass?: string | null
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const fixHint = useUiStore((s) => s.fixHint)
  return (
    <div>
      {fixHint?.step === 'instruments' && (
        <div role="note" data-testid="fix-hint" className="mb-2 border border-kapton/60 bg-ink-1/95 px-3 py-1.5 text-xs text-paper">
          <span className="fp-label mr-2 text-kapton">Fix this here</span>
          {fixHint.why}
        </div>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <span className="fp-label text-[0.68rem] tracking-[0.16em] text-paper">Pick up to {MAX_INSTRUMENTS}</span>
        <span className="fp-data text-right text-[0.68rem] text-paper-faint">{chosen.length} of {MAX_INSTRUMENTS} aboard</span>
      </div>
      <div role="group" aria-label={`Instruments: pick up to ${MAX_INSTRUMENTS}`} className="mt-2 grid grid-cols-2 gap-2">
        {instruments.map((inst, i) => (
          <Tile
            key={inst.id}
            inst={inst}
            on={chosen.includes(inst.id)}
            day={day}
            index={i}
            phone
            setRef={(at, el) => {
              refs.current[at] = el
            }}
            focusAt={(at) => refs.current[at]?.focus()}
            onToggle={onToggle}
            onHover={() => {}}
          />
        ))}
      </div>
      <p className="mt-1.5 text-[0.68rem] text-paper-faint">A third one swaps out the oldest.</p>
      {overMass && (
        <p role="status" data-testid="over-mass" className="mt-2 text-xs font-semibold text-nogo">
          {overMass}
        </p>
      )}
      {chosen.length === 0 && <p className="mt-2 text-sm text-nogo">Pick at least one instrument to go on.</p>}
    </div>
  )
}
