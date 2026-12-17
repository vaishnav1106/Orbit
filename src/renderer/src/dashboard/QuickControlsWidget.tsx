import { useState } from 'react'
import { SlidersHorizontal, Sun, Volume1, Volume2, VolumeX } from 'lucide-react'
import { Slider } from '../components/Slider'
import { Badge, WidgetCard } from '../components/WidgetCard'

export function QuickControlsWidget() {
  const [volume, setVolume] = useState(65)
  const [brightness, setBrightness] = useState(80)

  return (
    <WidgetCard
      title="Quick controls"
      icon={SlidersHorizontal}
      action={<Badge label="Local preview" detail="These sliders do not change Windows settings." />}
    >
      <div className="flex flex-1 flex-col justify-evenly gap-3 pt-3">
        <Slider label="Volume" icon={!volume ? VolumeX : volume < 50 ? Volume1 : Volume2}
          value={volume} onChange={setVolume} />
        <Slider label="Brightness" icon={Sun} value={brightness} onChange={setBrightness} />
      </div>
    </WidgetCard>
  )
}
