import { useEffect, useState } from 'react'
import { MoonStar, Sun, Sunrise, Sunset } from 'lucide-react'

import type { WidgetConfiguration } from '../../../shared/personal/widgets'

import {usePersonal} from '../personal/store'
import {useAssistant} from '../assistant/store'

function timeOfDay(hour: number) {
  if (hour < 5 || hour >= 20) return { scene: 'moonlight', icon: MoonStar, text: 'Good evening' }
  if (hour < 12) return { scene: 'sunrise', icon: Sunrise, text: 'Good morning' }
  if (hour < 17) return { scene: 'daylight', icon: Sun, text: 'Good afternoon' }
  return { scene: 'sunset', icon: Sunset, text: 'Good evening' }
}

export function ClockWidget({config={}}:{config?:WidgetConfiguration}) {
  const o=usePersonal(s=>s.options)
  const interval=config.seconds?1000:60000
  const clock = new Intl.DateTimeFormat(o.locale,{hour:'numeric',minute:'2-digit',second:config.seconds?'2-digit':undefined,hour12:(!config.clock||config.clock==='System'?o.clock:config.clock)==='12 hour'})
  const date = new Intl.DateTimeFormat(o.locale,{dateStyle:(!config.format||config.format==='Default'?o.date:config.format)==='Short'?'short':'full'})
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timeout: number
    function update() {
      const time = new Date()
      setNow(time)
      window.clearTimeout(timeout)
      if(!document.hidden)timeout = window.setTimeout(update, interval - time.getTime() % interval)
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', update)
    }
  }, [interval])

  const custom=usePersonal(s=>s.identity.greeting)
  const name=useAssistant(s=>s.config.preferences.name)
  const { scene, icon: Icon, text } = timeOfDay(now.getHours())
  const [time, period] = clock.format(now).split(/\s/)
  return (
    <section className="clock-widget" data-scene={scene} aria-label="Local time">
      <h2 className="flex items-center gap-2 font-medium">
        <Icon size={18} aria-hidden="true" />
        {custom||text}{name&&', '+name}
      </h2>
      <time dateTime={now.toISOString()} className="clock-time">
        {time}<span>{period}</span>
      </time>
      {config.date!==false && <p>{date.format(now)}</p>}
    </section>
  )
}
