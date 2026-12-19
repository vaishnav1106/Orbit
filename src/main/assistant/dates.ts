import { dayKey, shiftDay } from '../../shared/productivity'

export interface ResolvedTime { title: string; date?: string; time?: string; question?: string }
const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday']
const two = (n: number) => String(n).padStart(2,'0')

export function resolveWhen(input: string, now = new Date()): ResolvedTime {
  let title = input.trim()
  let date: string | undefined
  let time: string | undefined
  const today = dayKey(now)
  const question = (message: string) => ({ title, question: message })
  const minutes = title.match(/(?:^|\s)in (\d+) (minutes?|mins?|hours?|days?)$/i)
  if (minutes) {
    const n = Number(minutes[1])
    const unit = minutes[2].toLowerCase()
    if (!Number.isSafeInteger(n) || n < 1 || n > 100000) return question('What future date and time should I use?')
    const later = new Date(now.getTime() + n * (unit.startsWith('h') ? 3600000 : 60000))
    date = unit.startsWith('d') ? shiftDay(today,n) : dayKey(later)
    if (!unit.startsWith('d')) time = two(later.getHours()) + ':' + two(later.getMinutes())
    title = title.slice(0,minutes.index).trim()
  }
  const clock = title.match(/(?:^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|(?:^|\s)at (\d{1,2})(?::(\d{2}))?\b/i)
  if (clock) {
    if (time) return question('Which one time should I use?')
    let hour = Number(clock[1] ?? clock[4])
    const min = Number(clock[2] ?? clock[5] ?? 0)
    if (min > 59 || hour > 23 || (clock[3] && (hour < 1 || hour > 12))) return question('What valid time should I use?')
    if (!clock[3] && !clock[5] && hour >= 1 && hour <= 12) return question('Do you mean AM or PM?')
    if (clock[3]) hour = hour % 12 + (clock[3].toLowerCase() === 'pm' ? 12 : 0)
    time = two(hour) + ':' + two(min)
    title = title.replace(clock[0], ' ').trim()
  }
  if (/\b(morning|afternoon|evening|tonight)\b/i.test(title)) {
    if (!time) return question('What exact time should I use for that part of the day?')
    title = title.replace(/\b(morning|afternoon|evening|tonight)\b/i,'').trim()
  }
  const matches = [...title.matchAll(/\b(?:today|tomorrow|next (?:week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d{4}-\d{2}-\d{2})\b/gi)]
  if (matches.length > 1 || (matches.length && date)) return question('Which one date should I use?')
  if (matches[0]) {
    const word = matches[0][0].toLowerCase()
    date = word === 'today' ? today : word === 'tomorrow' ? shiftDay(today,1) :
      word === 'next week' ? shiftDay(today,7) : word.startsWith('next ') ?
        shiftDay(today, (days.indexOf(word.slice(5)) + 7 - now.getDay()) % 7 || 7) : word
    title = title.replace(matches[0][0],' ').trim()
  }
  if (time && !date) {
    if (time <= two(now.getHours()) + ':' + two(now.getMinutes())) return question('That time has passed today. Which date do you mean?')
    date = today
  }
  if (date && time) {
    const resolved = new Date(date + 'T' + time)
    if (dayKey(resolved) !== date || resolved.getHours() !== Number(time.slice(0,2))) return question('That local time is unavailable. Which time should I use?')
  }
  title = title.replace(/\s+(?:due|for|on)$/i,'').replace(/^(?:for |on |to )/i,'').replace(/\s+/g,' ').trim()
  return { title, date, time }
}
