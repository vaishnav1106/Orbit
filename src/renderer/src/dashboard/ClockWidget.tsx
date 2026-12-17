import { useEffect, useState } from 'react'
import { MoonStar, Sun, Sunrise, Sunset } from 'lucide-react'

const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'full' })

function greeting(hour: number) {
  if (hour < 5 || hour >= 20) return { icon: MoonStar, text: 'Good evening' }
  if (hour < 12) return { icon: Sunrise, text: 'Good morning' }
  if (hour < 17) return { icon: Sun, text: 'Good afternoon' }
  return { icon: Sunset, text: 'Good evening' }
}

export function ClockWidget() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timeout: number
    function update() {
      const time = new Date()
      setNow(time)
      window.clearTimeout(timeout)
      timeout = window.setTimeout(update, 60000 - time.getTime() % 60000)
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  const { icon: Icon, text } = greeting(now.getHours())
  const [time, period] = clock.format(now).split(/\s/)
  return (
    <section className="clock-widget" aria-label="Local time">
      <h2 className="flex items-center gap-2 font-medium">
        <Icon size={18} className="text-[#ffd89f]" aria-hidden="true" />
        {text}
      </h2>
      <time dateTime={now.toISOString()} className="clock-time">
        {time}<span>{period}</span>
      </time>
      <p>{date.format(now)}</p>
    </section>
  )
}
