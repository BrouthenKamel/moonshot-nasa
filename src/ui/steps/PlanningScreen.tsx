import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useGameStore } from '../../state/gameStore'
import { useUiStore } from '../../state/uiStore'
import { turnConstants } from '../../data/brief'
import type { PlanningChoices } from '../../sim/types'
import { percent } from '../../sim/odds'
import { usePlanningOdds } from '../useOdds'
import { useDesignPreview } from '../useDesignPreview'
import { DesignDeltaLine } from '../../viz/DesignDeltaLine'
import { canUseWebGL } from '../../scene/webgl'
import { prefersReducedMotion } from '../../scene/space/quality'
import type { ControlFocus } from '../../scene/ControlRoom'
import { useDragStore } from '../interaction/dragStore'
import { useDragPart, useDropTarget } from '../interaction/drag'
import { Btn, Details, DetailsPanel, DetailsToggle, Eng, LineItem, Sheet, nextLabel, stepNumber } from '../kit'
import { PLAN_DETAILS_ID } from '../../viz/planning/planningView'
import { usePhone } from '../kit/useMedia'
import { PhoneNext, PhoneSplit } from './plan/PhoneSplit'

const ControlRoom = lazy(() => import('../../scene/ControlRoom').then((m) => ({ default: m.ControlRoom })))

const TEST_MONTH_OPTIONS = [0, 1, 2, 3]
const RESERVE_OPTIONS = [0, 5, 10, 15, 20]

/** Falls back to the plain controls if the 3D room throws. */
class RoomBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/**
 * F2 (Jakob, 14 Nov): what a control really does to the chance of full success.
 * Story view: the one line for the current setting. Engineer view: every other setting too.
 */
function OddsRow({ byValue, current, label }: { byValue?: Record<number, number>; current: number; label: (v: number) => string }) {
  if (!byValue || byValue[current] === undefined)
    return <div className="mt-2 fp-data text-xs text-paper-faint">Working out the chance of full success…</div>
  const others = Object.keys(byValue)
    .map(Number)
    .filter((v) => v !== current)
    .sort((a, b) => a - b)
  return (
    <div className="mt-2.5 text-sm" aria-live="polite">
      <div className="fp-data text-sm font-medium text-paper">{`Chance of full success: about ${percent(byValue[current])}`}</div>
      <Eng as="div" className="mt-0.5 fp-data text-[11px] text-paper-faint">
        {others.map((v) => `${label(v)}: about ${percent(byValue[v])}`).join(' · ')}
      </Eng>
    </div>
  )
}

function SegmentedOption({
  v,
  active,
  odd,
  unit,
  recommended,
  field,
  planning,
  onPick,
  onHover,
  onFocusField,
  phone,
}: {
  v: number
  active: boolean
  odd: number | undefined
  unit: (v: number) => string
  recommended?: number
  field: 'test' | 'reserve'
  planning: PlanningChoices
  onPick: (v: number) => void
  onHover: (v: number | null) => void
  onFocusField?: (f: ControlFocus) => void
  /** On a phone a swipe along the page scrolls it: the pick is a tap, not a drag */
  phone: boolean
}) {
  const dragProps = useDragPart(
    {
      field: field === 'test' ? 'planning-test' : 'planning-reserve',
      value: String(v),
      label: field === 'test' ? `Test · ${unit(v)}` : `Reserve · ${unit(v)}`,
      patch: {
        planning:
          field === 'test'
            ? { ...planning, testTurns: v }
            : { ...planning, reservePercent: v },
      },
      sound: 'sfx.snap',
    },
    { disabled: phone },
  )
  return (
    <button
      {...dragProps}
      type="button"
      data-testid={field === 'test' ? `test-block-${v}` : `reserve-coin-${v}`}
      aria-pressed={active}
      onClick={() => onPick(v)}
      onMouseEnter={() => {
        if (!useDragStore.getState().held) onHover(v)
      }}
      onFocus={() => {
        onHover(v)
        onFocusField?.(field)
      }}
      onBlur={() => {
        if (!useDragStore.getState().held) onHover(null)
        onFocusField?.(null)
      }}
      style={phone ? { touchAction: 'manipulation' } : dragProps.style}
      className={`flex min-w-[3.25rem] cursor-grab flex-col items-center justify-center border-r border-rule px-2.5 py-1.5 last:border-r-0 active:cursor-grabbing focus:outline-none ${
        phone ? 'min-h-12 min-w-0 flex-1 px-1' : ''
      } focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-kapton ${
        active ? 'bg-kapton text-kapton-ink' : 'text-paper-dim hover:bg-ink-3 hover:text-paper'
      }`}
    >
      <span className="fp-data text-xs font-semibold">
        {unit(v)}
        {v === recommended && (
          <span aria-hidden="true" title="CubeSat 101 recommended" className="ml-0.5">
            ★
          </span>
        )}
      </span>
      <Eng className={`fp-data text-[10px] ${active ? 'text-kapton-ink' : 'text-paper-faint'}`}>
        {odd !== undefined ? percent(odd) : '…'}
      </Eng>
    </button>
  )
}

/** Flat segmented quick-picks: one row, the chosen segment in Kapton; draggable onto the schedule/reserve slots */
function Segmented({
  options,
  current,
  unit,
  recommended,
  oddsByValue,
  planning,
  onPick,
  onHover,
  onFocusField,
  field,
  ariaLabel,
  phone = false,
}: {
  options: number[]
  current: number
  unit: (v: number) => string
  recommended?: number
  oddsByValue?: Record<number, number>
  planning: PlanningChoices
  onPick: (v: number) => void
  onHover: (v: number | null) => void
  onFocusField?: (f: ControlFocus) => void
  field: 'test' | 'reserve'
  ariaLabel: string
  phone?: boolean
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`flex border border-rule-strong ${phone ? 'w-full' : 'w-fit'}`}
      onMouseLeave={() => {
        if (!useDragStore.getState().held) onHover(null)
      }}
    >
      {options.map((v) => (
        <SegmentedOption
          key={v}
          v={v}
          active={current === v}
          odd={oddsByValue?.[v]}
          unit={unit}
          recommended={recommended}
          field={field}
          planning={planning}
          onPick={onPick}
          onHover={onHover}
          onFocusField={onFocusField}
          phone={phone}
        />
      ))}
    </div>
  )
}

const N = stepNumber('planning')

/** The schedule and the money, as two ruled drop zones: magnetic schedule wall and sealed reserve box. */
function ScheduleAndReserveVisuals({ testMonths, compact = false }: { testMonths: number; compact?: boolean }) {
  const phone = usePhone()
  const design = useGameStore((s) => s.design)
  const updateDesign = useGameStore((s) => s.updateDesign)
  const { budgets, previewBudgets, previewPatch } = useDesignPreview()
  const active = previewBudgets ?? budgets
  const shownReservePct = previewPatch?.planning?.reservePercent ?? design.planning.reservePercent
  const scaleMax = Math.max(active.rideTurn + 1, active.readyTurn + 1, 8)
  const pct = (m: number) => `${(m / scaleMax) * 100}%`
  const ridePct = Math.min(100, (active.rideTurn / scaleMax) * 100)
  const cap = Math.max(active.budgetCap, 1)
  const planPct = Math.min(100, (active.totalCost / cap) * 100)
  const reservePct = Math.min(100 - planPct, (active.reserveAmount / cap) * 100)
  const overBudget = active.totalCost > active.spendable
  const missed = active.timeMarginTurns < 0
  const reduced = prefersReducedMotion()
  const seg = 'flex items-center justify-center border-r border-ink-1 fp-data text-[10px] font-semibold'

  const scheduleDrop = useDropTarget({
    id: 'planning:schedule-wall',
    accepts: ['planning-test'],
    onDrop: (p) => updateDesign({ planning: { ...design.planning, testTurns: Number(p.value) } }),
  })
  const reserveDrop = useDropTarget({
    id: 'planning:reserve-box',
    accepts: ['planning-reserve'],
    onDrop: (p) => updateDesign({ planning: { ...design.planning, reservePercent: Number(p.value) } }),
  })

  return (
    <div className={`grid gap-3 ${phone ? '' : 'md:grid-cols-2'}`}>
      <style>{`@keyframes ride-depart { 0% { transform: translateX(0); opacity: 1 } 100% { transform: translateX(18px); opacity: 0.25 } }`}</style>
      <div
        {...scheduleDrop.handlers}
        className={`border bg-ink-1/95 transition-colors ${compact ? 'p-3' : 'p-4'} ${
          scheduleDrop.state.over
            ? 'border-kapton'
            : scheduleDrop.state.compatible
              ? 'border-dashed border-rule-strong'
              : 'border-rule'
        }`}
      >
        <LineItem
          n={`${N}.2`}
          label="Schedule wall"
          aside={
            <span className={!missed ? 'text-go' : 'text-nogo'}>
              {!missed ? 'Ready in time' : 'Leaves without you'}
              <Eng>{!missed ? ` · +${active.timeMarginTurns} mo margin` : ` · ${active.timeMarginTurns} mo late`}</Eng>
            </span>
          }
        />
        <div className="relative mt-2.5 h-7 overflow-hidden border border-rule bg-ink-0">
          <div className="flex h-full">
            <div style={{ width: pct(1) }} className={`${seg} bg-ink-3 text-paper-dim`} title="Design: 1 month">
              D
            </div>
            <div style={{ width: pct(active.buildTurns) }} className={`${seg} bg-rule-strong text-paper`} title={`Build: ${active.buildTurns} months (fixed by design)`}>
              Build ({active.buildTurns}m fixed)
            </div>
            {testMonths > 0 && (
              <div style={{ width: pct(testMonths) }} className={`${seg} bg-kapton-dim text-paper`} title={`Test: ${testMonths} months`}>
                Test ({testMonths}m)
              </div>
            )}
            <div style={{ width: pct(1) }} className={`${seg} bg-ink-3 text-paper-dim`} title="Launch pad fitting: 1 month">
              Fit
            </div>
          </div>
          <div
            className={`pointer-events-none absolute inset-y-0 w-0.5 ${missed ? 'bg-nogo' : 'bg-kapton'}`}
            style={{ left: `${ridePct}%` }}
            title={`Ride departs Month ${active.rideTurn}`}
          />
        </div>
        {missed && (
          <div data-testid="ride-missed" className="mt-1.5 flex items-center justify-between border-l-2 border-nogo bg-ink-2 px-2 py-1 text-[11px] font-semibold text-nogo">
            <span>NO-GO · Ride leaves without you (M{active.rideTurn})</span>
            <span aria-hidden style={reduced ? undefined : { animation: 'ride-depart 1.4s ease-out infinite' }}>
              🚀→
            </span>
          </div>
        )}
        <Eng as="div" className="mt-1.5 flex items-center justify-between fp-data text-[11px] text-paper-faint">
          <span>Ready: M{active.readyTurn} (Build {active.buildTurns} mo fixed)</span>
          <span className={missed ? 'text-nogo' : 'text-kapton'}>Ride departs: M{active.rideTurn}</span>
        </Eng>
      </div>

      <div
        {...reserveDrop.handlers}
        className={`border bg-ink-1/95 transition-colors ${compact ? 'p-3' : 'p-4'} ${
          reserveDrop.state.over
            ? 'border-kapton'
            : reserveDrop.state.compatible
              ? 'border-dashed border-rule-strong'
              : 'border-rule'
        }`}
      >
        <LineItem
          n={`${N}.3`}
          label="Sealed reserve box"
          aside={
            <span className={overBudget ? 'text-nogo' : 'text-go'}>
              {overBudget ? 'Over budget' : 'Within budget'}
              <Eng>{` · $${(active.spendable - active.totalCost).toFixed(1)}M free`}</Eng>
            </span>
          }
        />
        <div className="relative mt-2.5 h-7 overflow-hidden border border-rule bg-ink-0">
          <div className="flex h-full">
            <div
              style={{ width: `${planPct}%` }}
              className={`flex items-center justify-center fp-data text-[10px] font-semibold transition-all ${
                overBudget ? 'bg-nogo text-paper' : 'bg-rule-strong text-paper'
              }`}
            >
              Plan<Eng>{` $${active.totalCost.toFixed(1)}M`}</Eng>
            </div>
            {reservePct > 0 && (
              <div
                style={{ width: `${reservePct}%` }}
                className="flex items-center justify-center border-l border-ink-1 bg-kapton fp-data text-[10px] font-semibold text-kapton-ink transition-all"
              >
                Locked {shownReservePct}%<Eng>{` ($${active.reserveAmount.toFixed(1)}M)`}</Eng>
              </div>
            )}
          </div>
        </div>
        <Eng as="div" className="mt-1.5 flex items-center justify-between fp-data text-[11px] text-paper-faint">
          <span>Spendable: ${active.spendable.toFixed(1)}M</span>
          <span>Cap: ${active.budgetCap}M</span>
        </Eng>
      </div>
    </div>
  )
}

/**
 * The plain planning controls. Always rendered: visible when there is no 3D
 * room, and kept for keyboard and screen-reader users (visually hidden) when there is.
 */
function PlanningControls({ hidden, onFocus }: { hidden: boolean; onFocus: (f: ControlFocus) => void }) {
  const phone = usePhone()
  const design = useGameStore((s) => s.design)
  const updateDesign = useGameStore((s) => s.updateDesign)
  const getBudgets = useGameStore((s) => s.getBudgets)
  const difficulty = useGameStore((s) => s.difficulty)
  const setPreviewPatch = useUiStore((s) => s.setPreviewPatch)
  const budgets = getBudgets()
  const odds = usePlanningOdds(design, difficulty)
  const p = design.planning
  const set = (patch: Partial<typeof p>) => updateDesign({ planning: { ...p, ...patch } })

  useEffect(() => () => setPreviewPatch(null), [setPreviewPatch])

  return (
    <div className={hidden ? 'sr-only' : `mx-auto max-w-3xl ${phone ? 'space-y-3' : 'space-y-4'}`}>
      <Eng as="div" className="block">
        <Sheet tone="flat" className={phone ? 'p-3' : 'p-4'}>
          <LineItem n={`${N}.1`} label="Build time" aside={`${budgets.buildEffort} effort pts = ${budgets.buildTurns} months`} />
          <p className="mt-2 text-sm text-paper-dim">
            Set by what you build: {budgets.buildEffort} effort points = {budgets.buildTurns} months. Simpler parts build faster.
          </p>
        </Sheet>
      </Eng>

      {!hidden && (
        <Details id={PLAN_DETAILS_ID} className={phone ? '[&_.fp-details-toggle]:min-h-10' : ''} panelClassName="pt-3">
          <ScheduleAndReserveVisuals testMonths={p.testTurns} />
        </Details>
      )}

      <Sheet className={phone ? 'p-3.5' : 'p-5'}>
        <LineItem n={`${N}.4`} label={<label htmlFor="planning-test">Test time</label>} aside={<Eng>0.4 M per test month</Eng>} />
        <p className="mt-2 text-sm text-paper-dim">Testing finds faults on the ground, where they are cheap to fix. It costs time before the ride.</p>
        <input
          id="planning-test"
          type="range"
          aria-label="Test time in months"
          min={turnConstants.minTestTurns}
          max={turnConstants.maxTestTurns}
          value={p.testTurns}
          onChange={(e) => set({ testTurns: Number(e.target.value) })}
          onFocus={() => onFocus('test')}
          onBlur={() => onFocus(null)}
          className={hidden ? 'tactical-range' : 'tactical-range sr-only'}
        />
        {!hidden && (
          <div className="mt-3">
            <Segmented
              field="test"
              phone={phone}
              ariaLabel="Test months"
              options={TEST_MONTH_OPTIONS}
              unit={(v) => `${v} mo`}
              current={p.testTurns}
              planning={p}
              oddsByValue={odds?.test}
              onPick={(v) => set({ testTurns: v })}
              onHover={(v) => setPreviewPatch(v === null ? null : { planning: { ...p, testTurns: v } })}
              onFocusField={onFocus}
            />
          </div>
        )}
        <OddsRow byValue={odds?.test} current={p.testTurns} label={(v) => `${v} test month${v === 1 ? '' : 's'}`} />
      </Sheet>

      <Sheet className={phone ? 'p-3.5' : 'p-5'}>
        <LineItem
          n={`${N}.5`}
          label={<label htmlFor="planning-reserve">Budget reserve</label>}
          aside={<Eng>${budgets.reserveAmount.toFixed(1)}M held</Eng>}
        />
        <p className="mt-2 text-sm text-paper-dim">
          Money held back for surprises. CubeSat 101 recommends {turnConstants.recommendedReservePercent}% (★).
        </p>
        <input
          id="planning-reserve"
          type="range"
          aria-label="Budget reserve in percent"
          min={0}
          max={20}
          step={5}
          value={p.reservePercent}
          onChange={(e) => set({ reservePercent: Number(e.target.value) })}
          onFocus={() => onFocus('reserve')}
          onBlur={() => onFocus(null)}
          className={hidden ? 'tactical-range' : 'tactical-range sr-only'}
        />
        {!hidden && (
          <div className="mt-3">
            <Segmented
              field="reserve"
              phone={phone}
              ariaLabel="Budget reserve"
              options={RESERVE_OPTIONS}
              unit={(v) => `${v}%`}
              recommended={turnConstants.recommendedReservePercent}
              current={p.reservePercent}
              planning={p}
              oddsByValue={odds?.reserve}
              onPick={(v) => set({ reservePercent: v })}
              onHover={(v) => setPreviewPatch(v === null ? null : { planning: { ...p, reservePercent: v } })}
              onFocusField={onFocus}
            />
          </div>
        )}
        <Eng as="div" className="mt-2.5 fp-data text-xs text-paper-faint">
          Recommended: {turnConstants.recommendedReservePercent}%. Reserve ${budgets.reserveAmount.toFixed(1)}M, spendable $
          {budgets.spendable.toFixed(1)}M, plan costs ${budgets.totalCost.toFixed(1)}M of the ${budgets.budgetCap}M cap.
        </Eng>
        <OddsRow byValue={odds?.reserve} current={p.reservePercent} label={(v) => `${v}% reserve`} />
      </Sheet>

      {!hidden && <DesignDeltaLine />}

      <div className="border-l-2 border-kapton pl-3 text-sm text-paper" aria-live="polite">
        {budgets.timeMarginTurns >= 0 ? (
          <span className="font-semibold text-go">Ready before the ride leaves.</span>
        ) : (
          <span className="font-semibold text-nogo">Will miss the ride by {-budgets.timeMarginTurns} month(s)!</span>
        )}{' '}
        <Eng className="fp-data text-xs text-paper-dim">
          Ready in month {budgets.readyTurn} (design 1 + build {budgets.buildTurns} + test {p.testTurns} + fitting 1). Ride leaves in month{' '}
          {budgets.rideTurn}. {budgets.timeMarginTurns >= 0 ? `${budgets.timeMarginTurns} month(s) spare.` : ''}
        </Eng>
      </div>
    </div>
  )
}

/**
 * Over the 3D room: the desk's knob and fader are the only controls (Jakob, 15 Nov: "remove the panel at
 * the bottom that duplicates the desk controls"; the desk readouts already show the chance of full
 * success). Keyboard and screen-reader users reach the same two values through PlanningControls' range
 * inputs, which light up the matching desk control when focused. What stays here: the Details toggle in
 * the corner beside the desk and the Details panel above the desk (schedule wall, reserve box, and the
 * "what this choice changed" line, which would otherwise sit over the desk's own readouts).
 */
function PlanningQuickHudOverlay() {
  const testMonths = useGameStore((s) => s.design.planning.testTurns)
  return (
    <>
      <div className="pointer-events-auto absolute right-3 bottom-3">
        <DetailsToggle id={PLAN_DETAILS_ID} />
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-14 flex justify-center">
        <DetailsPanel id={PLAN_DETAILS_ID} className="pointer-events-auto w-full max-w-4xl">
          <ScheduleAndReserveVisuals testMonths={testMonths} compact />
          <DesignDeltaLine className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 border border-rule bg-ink-1/95 px-3 py-2 text-xs" />
        </DetailsPanel>
      </div>
    </>
  )
}

function StepButtons({ overlay, rowRef }: { overlay: boolean; rowRef?: RefObject<HTMLDivElement | null> }) {
  const setDesignStep = useGameStore((s) => s.setDesignStep)
  const next = (
    <Btn variant="primary" type="button" onClick={() => setDesignStep('instruments')}>
      {nextLabel('planning')}
    </Btn>
  )
  // One row across the top of the room; the camera keeps the big screen below its measured height.
  // On short windows the title card drops its question line so the row (and the room's shrink) stays small.
  if (overlay)
    return (
      <div ref={rowRef} className="pointer-events-none absolute inset-x-3 top-3 grid grid-cols-[1fr_auto_1fr] items-start gap-3">
        <div />
        <div />
        <div className="pointer-events-auto col-start-3 justify-self-end">{next}</div>
      </div>
    )
  return (
    <div className="mx-auto mt-6 flex max-w-3xl justify-end">
      {next}
    </div>
  )
}

export function PlanningScreen() {
  const phone = usePhone()
  const setDesignStep = useGameStore((s) => s.setDesignStep)
  // The 3D room starts only in a browser with WebGL; server rendering and tests take the plain path
  const [room, setRoom] = useState(canUseWebGL)
  const [focus, setFocus] = useState<ControlFocus>(null)
  // How far down the overlay row reaches into the room view, for the camera fit
  const rowRef = useRef<HTMLDivElement>(null)
  const [topInset, setTopInset] = useState(0)
  useEffect(() => {
    const row = rowRef.current
    if (!row || typeof ResizeObserver === 'undefined') return
    const measure = () => setTopInset(Math.ceil(row.offsetTop + row.offsetHeight))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(row)
    return () => ro.disconnect()
  }, [room, phone])

  if (!room)
    return (
      <div className="h-full overflow-auto p-4 max-sm:p-3">
        <PlanningControls hidden={false} onFocus={() => {}} />
        <StepButtons overlay={false} />
      </div>
    )

  // A phone: the room is a picture on top (or on the left, on its side) and the controls scroll under it,
  // with the way on always in reach. The desk's own knob and fader still turn there, but the
  // pick buttons below are the controls that are easy to hit.
  if (phone)
    return (
      <PhoneSplit
        view={
          <RoomBoundary onError={() => setRoom(false)}>
            <Suspense fallback={<div className="flex h-full items-center justify-center text-paper-faint">Opening mission control…</div>}>
              <ControlRoom focus={focus} />
            </Suspense>
          </RoomBoundary>
        }
        next={<PhoneNext label={nextLabel('planning')} onClick={() => setDesignStep('instruments')} />}
      >
        <PlanningControls hidden={false} onFocus={setFocus} />
      </PhoneSplit>
    )

  return (
    <div className="relative h-full min-h-[480px] w-full overflow-hidden bg-ink-0">
      <RoomBoundary onError={() => setRoom(false)}>
        <Suspense fallback={<div className="flex h-full items-center justify-center text-paper-faint">Opening mission control…</div>}>
          <ControlRoom focus={focus} topInset={topInset} />
        </Suspense>
      </RoomBoundary>
      <PlanningControls hidden onFocus={setFocus} />
      <PlanningQuickHudOverlay />
      <StepButtons overlay rowRef={rowRef} />
    </div>
  )
}
