import { useMemo } from 'react'
import { useGameStore } from '../../state/gameStore'
import { useUiStore } from '../../state/uiStore'
import { ForecastPanel, ReadOuts } from './Overlays'
import { stageModel } from './stageModel'

/**
 * The Science step on a phone: what the stage shows in its corners (the forecast, and what each
 * instrument reads), laid in the page's own column under the picture. Same numbers as the stage's
 * overlays: both come from stageModel of the live design.
 */
export function PhoneStageInfo({ overShadow }: { overShadow: boolean }) {
  const design = useGameStore((s) => s.design)
  const previewPatch = useUiStore((s) => s.previewPatch)
  const difficulty = useGameStore((s) => s.difficulty)
  const live = useMemo(() => (previewPatch ? { ...design, ...previewPatch } : design), [design, previewPatch])
  const model = useMemo(() => stageModel(live, difficulty), [live, difficulty])
  return (
    <div className="space-y-3">
      <ReadOuts views={model.instruments} overShadow={overShadow} inline />
      <div className="border border-rule bg-ink-1/90 p-2.5">
        <ForecastPanel forecast={model.forecast} altitudeKm={model.altitudeKm} inline />
      </div>
    </div>
  )
}
