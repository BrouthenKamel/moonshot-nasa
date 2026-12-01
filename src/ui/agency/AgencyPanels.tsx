import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useGameStore } from '../../state/gameStore'
import { buildReport, lostForWantOfReserve } from '../../sim/evaluate'
import { topCauses } from '../report/fixIt'
import { decisionTiming } from '../../viz/decisionTiming'
import { RESERVE_FIX, fixLabel } from '../report/fixIt'
import { LaunchCostLine } from './LaunchCostLine'
import { FixAction } from '../report/FixAction'
import { useWorldStore, type Speed } from '../../state/worldStore'
import { fundingPerDay, grantShare, missionFunding, popularityEffects } from '../../game/economy'
import { lunarPapers } from '../../game/research'
import { failedLine, missionResult, type MissionResult } from '../../game/result'
import { useUiStore } from '../../state/uiStore'
import { useCampaignStore } from '../../state/campaignStore'
import { hqProgress } from '../../campaign/progress'
import type { FeedItem } from '../../game/world'
import { difficultyPresets } from '../../data/brief'
import { computeBudgets } from '../../sim/budgets'
import { isSimComplete } from '../../sim/simulate'
import type { Design, SimState } from '../../sim/types'
import { getPartById, type InstrumentPart } from '../../data/parts'
import { getOrbitById } from '../../data/orbits'
import { FlightPlan, FlightViewToggle } from '../flight/FlightStage'
import { STAGE_NAMES, missionClockLabel, type MissionLogEntry, type MissionStage, type MissionStatusView } from '../../viz/missionMap'
import { Eng, Sheet, Stamp, Tag, type StampVerdict, type TagTone } from '../kit'

/*
 * The agency layer on the base screen (numbers from src/game through useWorldStore):
 * the clock and the wallet in the top bar, the mission card on the right, news on the left,
 * and the Headquarters label (the campaign ladder itself is src/ui/campaign).
 * FLIGHT PLAN look: ink sheets, hairline rules, fp-data readouts, Kapton for the one action.
 * Story view keeps the decisions (the budget); detail breakdowns sit in <Eng>.
 */

const money = (m: number) => `$${m.toFixed(1)}M`

/* ------------------------------------------------------------------ */
/* Icons (line icons, no emoji)                                        */
/* ------------------------------------------------------------------ */

const PATHS = {
  pause: 'M7 5v14M17 5v14',
  play: 'M7 5l12 7-12 7z',
  fast: 'M4 6l8 6-8 6zM12 6l8 6-8 6z',
  coins: 'M12 3c4.4 0 8 1.6 8 3.5S16.4 10 12 10 4 8.4 4 6.5 7.6 3 12 3zM4 6.5v5C4 13.4 7.6 15 12 15s8-1.6 8-3.5v-5M4 11.5v5c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5v-5',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z',
  rocket: 'M12 3c3 2 5 6 5 10l-2 3H9l-2-3c0-4 2-8 5-10zM9 16l-2 4M15 16l2 4M12 9.5a1.5 1.5 0 100 3 1.5 1.5 0 000-3z',
  flask: 'M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3',
  news: 'M5 5h11v14H6a1 1 0 01-1-1zM16 9h3v9a1 1 0 01-1 1h-2M8 9h5M8 12h5M8 15h3',
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.5',
  lock: 'M7 11V8a5 5 0 0110 0v3M6 11h12v9H6z',
  check: 'M5 12l5 5L20 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  chevronUp: 'M6 15l6-6 6 6',
  chevronDown: 'M6 9l6 6 6-6',
} as const

function Icon({ name, className = 'h-4 w-4' }: { name: keyof typeof PATHS; className?: string }) {
  const filled = name === 'play' || name === 'fast'
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}


/** A ruled top-bar readout: a small label over an fp-data value */
export function Readout({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col justify-center border-l border-rule pl-3 leading-tight" title={title}>
      <span className="fp-label text-[0.62rem] text-paper-faint">{label}</span>
      <span className="fp-data text-base font-semibold text-paper">{children}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Clock                                                               */
/* ------------------------------------------------------------------ */

/** Runs the agency clock while the base screen is open */
export function useAgencyClock() {
  useEffect(() => {
    let last = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      useWorldStore.getState().tick(Math.min(1, (now - last) / 1000))
      last = now
    }, 200)
    return () => window.clearInterval(id)
  }, [])
}

export function AgencyClock({ className = '' }: { className?: string } = {}) {
  const day = useWorldStore((s) => Math.floor(s.day))
  const speed = useWorldStore((s) => s.speed)
  const setSpeed = useWorldStore((s) => s.setSpeed)
  const waiting = useGameStore((s) => !!s.simState?.pendingDecision)
  // A card on launch day reads against a mission panel that still says "Building": name the day
  const timing = useGameStore((s) => decisionTiming(s.simState))
  const buttons: [Speed, keyof typeof PATHS, string][] = [
    ['paused', 'pause', 'Pause time'],
    ['normal', 'play', 'Play: 1 day a second'],
    ['fast', 'fast', 'Fast: 10 days a second'],
  ]
  return (
    <div className={`flex items-center gap-3 max-sm:gap-2 ${className}`}>
      <Readout label={waiting ? 'Waiting' : 'Agency'} title={waiting ? 'Time waits for your decision' : 'Agency time'}>
        {/* Plain text, not a Flap: the day ticks every second and a constant roll would blur it */}
        <span className={waiting ? 'text-caution' : ''}>{`Day ${day}`}</span>
      </Readout>
      {timing && (
        <span data-testid="decision-timing" className="fp-label whitespace-nowrap border border-caution px-2 py-1 text-[0.62rem] text-caution">
          {timing}
        </span>
      )}
      <div className="flex border border-rule" role="radiogroup" aria-label="Time speed">
        {buttons.map(([s, icon, label], i) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={speed === s}
            aria-label={label}
            title={label}
            onClick={() => setSpeed(s)}
            className={`fp-btn-ghost h-7 w-8 justify-center !rounded-none !p-0 touch:h-9 touch:w-10 ${i > 0 ? 'border-l border-rule' : ''} ${
              speed === s ? '!bg-kapton !text-kapton-ink' : ''
            }`}
          >
            <Icon name={icon} className="h-3 w-3" />
          </button>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Wallet                                                              */
/* ------------------------------------------------------------------ */

/** A number that turns go or no-go for a moment when it changes */
function Flash({ value, children }: { value: number; children: ReactNode }) {
  const prev = useRef(value)
  const [dir, setDir] = useState<'up' | 'down' | null>(null)
  useEffect(() => {
    const d = value - prev.current
    prev.current = value
    if (Math.abs(d) < 0.05) return
    setDir(d > 0 ? 'up' : 'down')
    const id = window.setTimeout(() => setDir(null), 900)
    return () => window.clearTimeout(id)
  }, [value])
  return <span className={`transition-colors duration-500 ${dir === 'up' ? 'text-go' : dir === 'down' ? 'text-nogo' : ''}`}>{children}</span>
}

export function AgencyWallet({ className = '' }: { className?: string } = {}) {
  const funds = useWorldStore((s) => s.funds)
  const popularity = useWorldStore((s) => s.popularity)
  const detail = useUiStore((s) => s.agencyWalletDetail)
  const setDetail = useUiStore((s) => s.setAgencyWalletDetail)
  const toggle = (key: 'funds' | 'popularity') => setDetail(detail === key ? null : key)
  const cell = (active: boolean) =>
    `flex flex-col items-start border px-2.5 py-1 leading-tight transition-colors max-sm:min-w-0 max-sm:flex-1 max-sm:px-2 focus-visible:outline focus-visible:outline-1 focus-visible:outline-kapton ${
      active ? 'border-kapton bg-ink-3' : 'border-rule hover:border-rule-strong hover:bg-ink-2'
    }`
  return (
    <div className={`relative flex items-stretch gap-1.5 max-sm:min-w-0 max-sm:flex-[1_1_12rem] ${className}`} aria-label="Agency">
      <button
        type="button"
        onClick={() => toggle('funds')}
        aria-pressed={detail === 'funds'}
        className={cell(detail === 'funds')}
        title="Agency money. Click for where it comes from."
      >
        <span className="fp-label text-[0.62rem] text-paper-faint">FUNDS</span>
        <span className="fp-data text-base font-semibold text-paper">
          <Flash value={funds}>{money(funds)}</Flash>
        </span>
      </button>
      <button
        type="button"
        onClick={() => toggle('popularity')}
        aria-pressed={detail === 'popularity'}
        className={cell(detail === 'popularity')}
        title="How much the public backs the agency. Click for what it changes."
      >
        <span className="fp-label text-[0.62rem] text-paper-faint">POPULARITY</span>
        <span className="fp-data text-base font-semibold text-paper">
          <Flash value={Math.round(popularity)}>{Math.round(popularity)}%</Flash>
        </span>
      </button>
      {detail && <WalletBreakdown detail={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}

/** Where the money comes from, or what popularity changes (opened from the top bar) */
function WalletBreakdown({ detail, onClose }: { detail: 'funds' | 'popularity'; onClose: () => void }) {
  const popularity = useWorldStore((s) => s.popularity)
  const research = useWorldStore((s) => s.research)
  const difficulty = useGameStore((s) => s.difficulty)
  const budget = difficultyPresets[difficulty].budgetCap
  const next = missionFunding(budget, popularity)
  const papersLeft = lunarPapers
    .filter((spec) => !research.papers.some((p) => p.id === spec.id && p.publishedDay !== null))
    .reduce((sum, spec) => sum + spec.money, 0)
  const rows: [string, string][] =
    detail === 'funds'
      ? [
          ['Government funding', `+${money(fundingPerDay(popularity) * 30)} a month`],
          ['Papers still to publish', `+${money(papersLeft)}`],
          ['Your share of the next launch', `−${money(next.agencyPays)}`],
          ['Unspent mission budget', 'comes back after a success; a failure spends it all'],
        ]
      : [
          ['Government pays per mission', `${Math.round(grantShare(popularity) * 100)}% of the budget`],
          ['Funding multiplier', `${(0.5 + popularity / 100).toFixed(2)}×`],
          ['Launch / full success', `+${popularityEffects.launch}% / +${popularityEffects.missionSuccess}%`],
          ['Mission failed', `${popularityEffects.missionFailed}%`],
        ]
  return (
    <Sheet tone="raised" className="absolute right-0 top-full z-40 mt-2 w-72 p-3 text-paper max-sm:left-0 max-sm:right-auto max-sm:w-[min(18rem,calc(100vw-1.5rem))]">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="fp-label">{detail === 'funds' ? 'Where money comes from' : 'What popularity changes'}</span>
        <button type="button" aria-label="Close" onClick={onClose} className="fp-btn-ghost !p-1 touch:!p-2.5">
          <Icon name="close" className="h-3.5 w-3.5" />
        </button>
      </div>
      <ul className="text-xs">
        {rows.map(([k, v]) => (
          <li key={k} className="flex justify-between gap-3 border-b border-rule py-1 last:border-b-0">
            <span className="text-paper-dim">{k}</span>
            <span className={`text-right text-paper ${/\d/.test(v) ? 'fp-data' : 'text-paper-dim'}`}>{v}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ */
/* Shared: ruled stat cell, ops-log tone rules                         */
/* ------------------------------------------------------------------ */

/** A ruled data cell: label over an fp-data value */
function Stat({ label, value, tone = 'text-paper' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="border-l border-rule px-2 py-1">
      <div className="fp-label text-[0.6rem] text-paper-faint">{label}</div>
      <div className={`fp-data text-sm font-semibold ${tone}`}>{value}</div>
    </div>
  )
}

/** The 3px left rule of an ops-log row */
const logRule: Record<MissionLogEntry['tone'], string> = {
  info: 'border-l-rule-strong',
  good: 'border-l-go',
  warning: 'border-l-caution',
  bad: 'border-l-nogo',
}

/* ------------------------------------------------------------------ */
/* Right: the current mission                                          */
/* ------------------------------------------------------------------ */

const STEPS = ['Plan', 'Build', 'Travel', 'Map', 'Done'] as const
const stepOf: Record<MissionStage, number> = {
  planning: 0,
  building: 1,
  transfer: 2,
  'in-orbit': 3,
  success: 4,
  partial: 4,
  failed: 4,
}
/** The stage tag on a phone, where "Flying to the Moon" would not fit beside the title */
const STAGE_SHORT: Partial<Record<MissionStage, string>> = { transfer: 'En route', partial: 'Partial' }
const stageTone: Record<MissionStage, TagTone> = {
  planning: 'neutral',
  building: 'kapton',
  transfer: 'kapton',
  'in-orbit': 'kapton',
  success: 'go',
  partial: 'caution',
  failed: 'nogo',
}

function Stepper({ stage }: { stage: MissionStage }) {
  const at = stepOf[stage]
  const failed = stage === 'failed'
  return (
    <ol className="grid grid-cols-5 border border-rule" aria-label="Mission steps">
      {STEPS.map((name, i) => {
        const done = i < at || (i === at && at === 4 && !failed)
        const now = i === at && !done
        return (
          <li
            key={name}
            aria-current={now ? 'step' : undefined}
            className={`flex flex-col gap-0.5 px-1.5 py-1 ${i > 0 ? 'border-l border-rule' : ''} ${now ? 'bg-ink-3' : ''}`}
          >
            <span className={`h-[3px] w-full ${done ? 'bg-go' : now ? (failed ? 'bg-nogo' : 'bg-kapton') : 'bg-rule'}`} />
            <span className={`fp-label text-[0.6rem] ${now ? 'text-paper' : done ? 'text-paper-dim' : 'text-paper-faint'}`}>{name}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function MissionPanel({
  status,
  onOpenStatus,
  log,
  sim,
  missionOpen,
  onNewMission,
}: {
  status: MissionStatusView
  onOpenStatus?: () => void
  log: MissionLogEntry[]
  sim: SimState | null
  missionOpen: boolean
  onNewMission: () => void
}) {
  const popularity = useWorldStore((s) => s.popularity)
  const difficulty = useGameStore((s) => s.difficulty)
  const design = useGameStore((s) => s.design)
  const visitedSteps = useGameStore((s) => s.visitedSteps)
  const budget = difficultyPresets[difficulty].budgetCap
  const over = !!sim && isSimComplete(sim)
  const pct = Math.round(status.progress * 100)
  // Phones: the panel is the status and its one action; the rest folds behind Details (from `sm` it is all shown)
  const [open, setOpen] = useState(false)
  const folded = open ? '' : 'max-sm:hidden'

  if (!missionOpen) {
    return (
      <Sheet as="section" tone="raised" aria-label="Current mission" className="z-20 p-4 text-paper max-sm:p-3">
        <h2 className="fp-label">Current mission</h2>
        <p className="mt-2 fp-display text-base text-paper max-sm:mt-1">No mission running</p>
        <p className="mt-1 text-xs text-paper-dim">Pick the next mission. The government pays part of its budget.</p>
        <button type="button" onClick={onNewMission} className="fp-btn-primary mt-3 w-full justify-center max-sm:min-h-11">
          <Icon name="plus" className="h-3.5 w-3.5" /> New mission
        </button>
      </Sheet>
    )
  }

  const f = missionFunding(budget, popularity)
  const action = status.opens === 'report' ? 'See the report' : status.opens ? 'Continue' : null
  // The core's projection for the design being planned or flown: 0% means it can never map ice
  const flownDesign = sim?.design ?? design
  const projectedIce = computeBudgets(flownDesign, difficulty).projectedCoverage
  const instrumentsChosen = !!sim || visitedSteps.includes('instruments')
  const cannotMapIce = instrumentsChosen && projectedIce < 0.5 && !(sim && sim.coveragePercent > 0)
  // The real cause: nothing aboard sees into shadow, or what does is too high in this orbit
  const iceBlock = iceBlockCause(flownDesign)

  return (
    <Sheet as="section" tone="raised" aria-label="Current mission" className="flex min-h-0 flex-col p-4 text-paper max-sm:relative max-sm:p-3">
      <div className="flex items-center justify-between gap-2 max-sm:absolute max-sm:right-3 max-sm:top-3 max-sm:z-10">
        <span className="fp-label text-[0.62rem] text-paper-faint max-sm:hidden">Current mission</span>
        <div className="flex items-center gap-1.5">
          <Tag tone={stageTone[status.stage]}>
            <span className="max-sm:hidden">{STAGE_NAMES[status.stage]}</span>
            <span className="sm:hidden">{STAGE_SHORT[status.stage] ?? STAGE_NAMES[status.stage]}</span>
          </Tag>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? 'Hide mission details' : 'Show mission details'}
            className="fp-btn-ghost h-9 w-9 justify-center !p-0 sm:hidden"
          >
            <Icon name={open ? 'chevronDown' : 'chevronUp'} className="h-4 w-4" />
          </button>
        </div>
      </div>
      <h2 className="mt-1 fp-display text-lg leading-tight text-paper max-sm:mt-0 max-sm:flex max-sm:min-h-9 max-sm:items-center max-sm:pr-32 max-sm:text-base">Lunar Ice Mapper</h2>
      <p className="text-[11px] text-paper-dim max-sm:hidden">Map water ice at the Moon's south pole</p>

      <div className={`mt-3 ${folded}`}>
        <Stepper stage={status.stage} />
      </div>

      <div className="mt-3 max-sm:mt-1.5">
        <div className="text-xs text-paper">{status.next}</div>
        <div
          className="mt-1.5 h-1.5 overflow-hidden border border-rule bg-ink-0"
          role="progressbar"
          aria-label="Mission progress"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full bg-kapton transition-[width] duration-700" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {cannotMapIce && (
        <div role="note" className={`mt-3 border-l-[3px] border-caution bg-caution/10 px-2.5 py-2 text-xs text-paper ${folded}`}>
          <span className="fp-label mr-1 text-caution">Caution</span>
          <span className="font-semibold">This craft cannot map ice.</span> {iceBlock.text}
          {sim && !over ? ' Ice mapped will stay at 0%.' : ' Change the instruments at the Research Lab.'}
        </div>
      )}

      {sim && (
        <div className="mt-3 max-sm:mt-2">
          <FlightViewToggle sim={sim} />
        </div>
      )}

      {sim ? (
        <div className={`mt-3 border-y border-rule py-2 ${folded}`}>
          <FlightPlan sim={sim} />
        </div>
      ) : (
        <div className={`mt-3 grid grid-cols-3 border-y border-rule py-1 ${folded}`}>
          <Stat label="Budget" value={money(budget)} />
          <Stat label="Gov pays" value={money(f.grant)} />
          <Stat label="You pay" value={money(f.agencyPays)} tone="text-kapton" />
        </div>
      )}

      {action && onOpenStatus && (
        <button type="button" onClick={onOpenStatus} className="fp-btn-primary mt-3 w-full justify-center max-sm:mt-2 max-sm:min-h-11">
          {action}
        </button>
      )}

      {sim && (
        <div className={`mt-3 flex min-h-0 flex-col ${folded}`}>
          <h3 className="fp-label border-b border-rule pb-1">Mission log</h3>
          {log.length === 0 ? (
            <p className="mt-1 text-xs text-paper-faint">Nothing yet.</p>
          ) : (
            <ul className="scroll-quiet min-h-0 overflow-y-auto">
              {log.slice(0, 6).map((e) => (
                <li key={e.id} className={`flex shrink-0 gap-2 border-b border-l-[3px] border-b-rule py-1 pl-2 text-xs ${logRule[e.tone]}`}>
                  <span className="fp-data shrink-0 text-[10px] text-paper-faint">{missionClockLabel(e.month)}</span>
                  <span className="min-w-0 text-paper">{e.title}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onNewMission}
        disabled={!over}
        title={over ? 'Choose the next mission' : 'One mission at a time: finish this one first'}
        className={`fp-btn-secondary mt-3 justify-center disabled:cursor-not-allowed disabled:opacity-40 max-sm:min-h-11 ${folded}`}
      >
        <Icon name="plus" className="h-3.5 w-3.5" /> New mission
      </button>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ */
/* Headquarters: the campaign (the ladder is src/ui/campaign)          */
/* ------------------------------------------------------------------ */

/** Campaign progress for the Headquarters label, 0-1 per phase, read from the ladder */
export function useCampaignProgress() {
  const progress = useCampaignStore((s) => s.progress)
  return useMemo(() => hqProgress(progress), [progress])
}

/* ------------------------------------------------------------------ */
/* Left: notifications, an ops-log teletype                            */
/* ------------------------------------------------------------------ */

type Kind = 'money' | 'popularity' | 'mission' | 'science' | 'warning' | 'bad' | 'news'

function kindOf(e: FeedItem): Kind {
  if (e.tone === 'bad') return 'bad'
  if (e.tone === 'warning') return 'warning'
  if (e.title.startsWith('Paper')) return 'science'
  if (e.title.includes('Lunar Ice Mapper') || e.title.includes('launched')) return 'mission'
  if ((e.money ?? 0) > 0) return 'money'
  if ((e.popularity ?? 0) !== 0) return 'popularity'
  return 'news'
}

/** Tone of each kind: the row's 3px left rule and its teletype code */
const kindLook: Record<Kind, { rule: string; code: string }> = {
  money: { rule: 'border-l-go', code: 'FUND' },
  popularity: { rule: 'border-l-go', code: 'PRESS' },
  mission: { rule: 'border-l-kapton', code: 'MSN' },
  science: { rule: 'border-l-go', code: 'SCI' },
  warning: { rule: 'border-l-caution', code: 'CAUT' },
  bad: { rule: 'border-l-nogo', code: 'ALRT' },
  news: { rule: 'border-l-rule-strong', code: 'NEWS' },
}

function ago(day: number, today: number): string {
  const d = Math.floor(today) - Math.floor(day)
  if (d <= 0) return 'Today'
  if (d === 1) return 'Yesterday'
  if (d < 30) return `${d} days ago`
  const m = Math.round(d / 30)
  return `${m} month${m === 1 ? '' : 's'} ago`
}

/** The real events of the agency and its mission, newest first. No events: nothing shown. */
export function useRealNews(): FeedItem[] {
  const feed = useWorldStore((s) => s.feed)
  return useMemo(() => feed.filter((e) => !e.quiet).slice(0, 12), [feed])
}

export function Notifications({ onHide }: { onHide?: () => void } = {}) {
  const items = useRealNews()
  const day = useWorldStore((s) => s.day)
  const today = Math.floor(day)
  if (items.length === 0) return null

  return (
    <Sheet as="section" tone="inset" aria-label="Notifications" className="flex min-h-0 flex-col text-paper">
      <div className="flex items-center justify-between border-b border-rule-strong px-3 py-2">
        <h2 className="fp-label">Notifications</h2>
        {onHide && (
          <button type="button" onClick={onHide} aria-label="Hide notifications" className="fp-label text-paper-dim hover:text-paper">
            Hide ◂
          </button>
        )}
      </div>
      <ul className="scroll-quiet fade-bottom flex min-h-0 flex-col overflow-y-auto pb-8">
        {items.map((e, i) => {
          const look = kindLook[kindOf(e)]
          return (
            <li key={e.id} className={`notif-in shrink-0 border-b border-l-[3px] border-b-rule px-3 py-2 ${look.rule} ${i === 0 ? 'bg-ink-2' : ''}`}>
              <div className="fp-data flex items-baseline justify-between gap-2 text-[10px] text-paper-faint">
                <span>{look.code}</span>
                <span>{ago(e.day, today)}</span>
              </div>
              <div className="text-sm font-semibold leading-snug text-paper">{e.title}</div>
              {e.detail && <div className="truncate text-xs text-paper-dim">{e.detail}</div>}
              {(!!e.money || !!e.popularity) && (
                <Eng as="div" className="fp-data mt-0.5 flex gap-3 text-[11px]">
                  {!!e.money && (
                    <span className={e.money > 0 ? 'text-go' : 'text-nogo'}>
                      {e.money > 0 ? '+' : '−'}
                      {money(Math.abs(e.money))}
                    </span>
                  )}
                  {!!e.popularity && (
                    <span className={e.popularity > 0 ? 'text-go' : 'text-nogo'}>
                      {e.popularity > 0 ? '+' : '−'}
                      {Math.abs(Math.round(e.popularity))}% popularity
                    </span>
                  )}
                </Eng>
              )}
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ */
/* Mission result                                                      */
/* ------------------------------------------------------------------ */

const OUTCOME_LOOK: Record<MissionResult['outcome'], { title: string; line: string; stamp: string; verdict: StampVerdict }> = {
  success: {
    title: 'Mission complete',
    line: 'Full success: the ice map is done and its data is home.',
    stamp: 'Success',
    verdict: 'go',
  },
  partial: {
    title: 'Mission over',
    line: 'Partial success: some of the ice map made it home.',
    stamp: 'Partial',
    verdict: 'caution',
  },
  failed: {
    title: 'Mission failed',
    line: 'The mission missed its goals. The report shows what went wrong.',
    stamp: 'Failed',
    verdict: 'nogo',
  },
}

const signedMoney = (x: number) => `${x >= 0 ? '+' : '−'}${money(Math.abs(x))}`
const signedPoints = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x))}%`

/** A ruled ledger: detail rows (engineer view) over a net line (always shown) */
function Ledger({
  title,
  rows,
  netLabel,
  net,
  fmt,
  total,
}: {
  title: string
  rows: { label: string; amount: number }[]
  net: number
  fmt: (x: number) => string
  /** Replaces the Net line when the headline is not a signed sum (money: left of the budget) */
  total?: { label: string; text: string }
  /** What the signed sum counts, instead of a bare "Net" */
  netLabel?: string
}) {
  return (
    <div className="border border-rule bg-ink-1 p-2.5">
      <div className="fp-label text-[0.62rem]">{title}</div>
      <Eng as="ul" className="mt-1 block text-xs">
        {rows.map((r) => (
          <li key={r.label} className="flex justify-between gap-2 border-b border-rule py-0.5">
            <span className="text-paper-dim">{r.label}</span>
            <span className={`fp-data ${r.amount >= 0 ? 'text-go' : 'text-nogo'}`}>{fmt(r.amount)}</span>
          </li>
        ))}
      </Eng>
      <div className="mt-1 flex justify-between text-sm font-semibold max-sm:flex-wrap max-sm:gap-x-2">
        <span className="text-paper">{total?.label ?? netLabel ?? 'Net'}</span>
        <span className={`fp-data whitespace-nowrap ${total ? 'text-paper' : net >= 0 ? 'text-go' : 'text-nogo'}`}>{total?.text ?? fmt(net)}</span>
      </div>
    </div>
  )
}

/** Pops up once when a mission ends, success or failure: results and what the agency gained or lost */
export function MissionResultDialog({
  sim,
  onReport,
  onNewMission,
}: {
  sim: SimState | null
  onReport?: () => void
  onNewMission: () => void
}) {
  const mission = useWorldStore((s) => s.mission)
  const research = useWorldStore((s) => s.research)
  const seen = useWorldStore((s) => s.resultSeenSeed)
  const markSeen = useWorldStore((s) => s.markResultSeen)
  const reviseAt = useGameStore((s) => s.reviseAt)
  const result = useMemo(() => missionResult({ mission, research }), [mission, research])
  if (!result || !mission || seen === mission.seed || !sim || sim.seed !== mission.seed) return null

  const look = OUTCOME_LOOK[result.outcome]
  // Say what actually happened: the craft lost, or a craft that flew but could not reach the goals
  // (the same end reason the report gives: failedLine)
  const line = result.outcome !== 'failed' ? look.line : failedLine(sim.flight.end, sim.phase === 'failed', result.coverage)
  const close = () => markSeen(mission.seed)
  // A failed mission names its top cause, from the report's first action: "…cannot see into shadowed craters. Fix at the Research Lab."
  const top = result.outcome === 'failed' ? topCauses(buildReport(sim))[0] : undefined
  const cause = top ? `${top.why.replace(/\.$/, '')}.` : null
  // Lost for want of a reserve ("Accept the loss"): one link to where the reserve is set (QC, 15 Nov)
  const reserveFix = result.outcome === 'failed' && lostForWantOfReserve(sim)
  return (
    <div className="fixed inset-0 z-50 flex overflow-y-auto overscroll-contain bg-ink-0/80 p-4 max-sm:p-3 short:p-3" onClick={close}>
      {/* m-auto centres the card and, when it is taller than the screen, lets the backdrop scroll from its top */}
      <Sheet
        tone="raised"
        role="dialog"
        aria-modal="true"
        aria-label={look.title}
        onClick={(e: MouseEvent) => e.stopPropagation()}
        className="m-auto w-full max-w-md text-paper short:max-w-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-rule p-5 pb-4">
          <div className="min-w-0">
            <div className="fp-label text-[0.62rem] text-paper-faint">{result.name}</div>
            <h2 className="fp-display mt-0.5 text-xl text-paper">{look.title}</h2>
            <p className="mt-1 text-sm text-paper-dim">{line}</p>
            {cause && (
              <p data-testid="result-cause" className="mt-1.5 text-sm text-paper">
                <span className="fp-label mr-1 text-[0.62rem] text-nogo">Cause</span>
                {cause}
              </p>
            )}
            {/* The report's own fix-it link, with the hint ladder: lands on that step with the design kept */}
            {top && <FixAction cause={top} onBefore={close} />}
            {top && <LaunchCostLine className="mt-1" />}
          </div>
          <Stamp verdict={look.verdict} animate className="mt-2 shrink-0 text-xl">
            {look.stamp}
          </Stamp>
        </div>

        <div className="grid grid-cols-3 border-b border-rule px-3 py-1.5">
          <Stat label="Ice mapped" value={`${result.coverage.toFixed(0)}%`} tone="text-ice" />
          <Stat label="Data home" value={`${Math.round(result.dataMb)} MB`} />
          <Stat label="Science months" value={`${sim.flight.scienceTurns}`} />
        </div>

        <div className="grid grid-cols-2 gap-2 px-5 pt-4">
          <Ledger
            title="Money"
            rows={result.money}
            net={result.moneyNet}
            fmt={signedMoney}
            total={{ label: 'Left', text: `${money(result.moneyLeft)} of ${money(result.budget)}` }}
          />
          {/* Only this mission's own popularity (launch, result, papers): not the drift and news between missions (QC, 16 Nov) */}
          <Ledger title="Popularity" rows={result.popularity} net={result.popularityNet} fmt={signedPoints} netLabel="This mission" />
        </div>

        {result.papers.length > 0 && (
          <div className="mx-5 mt-2 border border-rule bg-ink-1 p-2.5">
            <div className="fp-label text-[0.62rem]">Papers published</div>
            <ul className="mt-1 text-xs text-paper">
              {result.papers.map((p) => (
                <li key={p.title} className="truncate border-b border-rule py-0.5 last:border-b-0">
                  {p.title}
                </li>
              ))}
            </ul>
          </div>
        )}

        {reserveFix && (
          <div className="mx-5 mt-3">
            <button
              type="button"
              data-testid="reserve-fix"
              onClick={() => {
                close()
                reviseAt(RESERVE_FIX.step)
              }}
              className="text-sm font-semibold text-kapton underline decoration-2 underline-offset-4 hover:text-paper max-sm:py-2.5 touch:py-2.5"
            >
              {fixLabel({ step: RESERVE_FIX.step, action: RESERVE_FIX.action, buildingName: '' })}
            </button>
          </div>
        )}

        <div className="mt-4 flex gap-2 border-t border-rule p-4 short:sticky short:bottom-0 short:mt-2 short:bg-inherit short:py-2.5">
          {onReport && (
            <button
              type="button"
              onClick={() => {
                close()
                onReport()
              }}
              className="fp-btn-secondary flex-1 justify-center max-sm:min-h-11 touch:min-h-11"
            >
              See the report
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              close()
              onNewMission()
            }}
            className="fp-btn-primary flex-1 justify-center max-sm:min-h-11 touch:min-h-11"
          >
            New mission
          </button>
          <button type="button" onClick={close} aria-label="Close" className="fp-btn-ghost px-3 max-sm:min-h-11 max-sm:min-w-11 touch:min-h-11 touch:min-w-11">
            <Icon name="close" />
          </button>
        </div>
      </Sheet>
    </div>
  )
}

/** Why a craft cannot map ice, in one sentence: its instruments, or the height of its orbit */
export function iceBlockCause(design: Design): { cause: 'instruments' | 'orbit-height'; text: string } {
  const shadowSeers = design.instruments
    .map((id) => getPartById(id) as InstrumentPart | undefined)
    .filter((p): p is InstrumentPart => !!p && p.seesShadow)
  if (shadowSeers.length === 0)
    return {
      cause: 'instruments',
      text: 'The ice hides in craters that never see the Sun, and nothing aboard sees there: only a laser reflectometer or a neutron spectrometer does.',
    }
  const altitude = getOrbitById(design.orbit)?.altitude
  const limits = shadowSeers.map((p) => `${p.name.replace(/\s*\(.*\)/, '')} works below ${p.maxAltitudeKm ?? 'any'} km`).join('; ')
  return {
    cause: 'orbit-height',
    text: `The orbit is too high: ${altitude ?? '?'} km over the pole, and ${limits}. Lower the orbit at the Orbit step.`,
  }
}
