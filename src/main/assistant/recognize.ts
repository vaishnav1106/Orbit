import type { CommandIntent, Intent, Parameters } from '../../shared/assistant/actions'
import { resolveWhen } from './dates'
import { validate } from './registry'

const phrases: [RegExp,Intent][] = [
  [/^(?:(?:what(?:'s| is)|check|read|show|get) (?:my |the )?)?(?:system |windows )?volume(?: level)?$/i,'system.volume.get'],
  [/^(?:(?:what(?:'s| is)|check|read|show|get) (?:my |the )?)?(?:screen |display )?brightness(?: level)?$/i,'system.brightness.get'],
  [/^(?:mute|silence)(?: (?:my |the )?(?:computer|pc|audio|sound|volume|windows))?$/i,'system.volume.mute'],
  [/^unmute(?: (?:my |the )?(?:computer|pc|audio|sound|volume|windows))?$/i,'system.volume.unmute'],
  [/^(?:cpu|processor)(?: usage| load| utilization)?$/i,'system.cpu.get'],
  [/^(?:ram|memory)(?: usage| utilization)?$/i,'system.memory.get'],
  [/^(?:battery(?: status| level| percentage)?|is (?:my |the )?battery (?:running )?low)$/i,'system.battery.get'],
  [/^(?:available |free )?(?:storage|disk space|drive space)$/i,'system.storage.get'],
  [/^(?:network|internet)(?: activity| status| usage| speed)?$/i,'system.network.get'],
  [/^(?:hardware|system)(?: information| info| specs)?$/i,'system.hardware.get'],
  [/^(?:system )?uptime$/i,'system.uptime.get'],
  [/^(?:time|date|date and time|today's date|what time is it)$/i,'time.get'],
  [/^lock (?:my )?(?:computer|pc|windows|screen)$/i,'system.power.lock'],
  [/^(?:sleep (?:my )?(?:windows|pc|computer)|put (?:my )?(?:windows|pc|computer) to sleep)$/i,'system.power.sleep'],
  [/^(?:restart|reboot) (?:my )?(?:computer|windows|pc)$/i,'system.power.restart'],
  [/^shut ?down (?:my )?(?:computer|windows|pc)$/i,'system.power.shutdown'],
  [/^(?:what should i work on today|recommend a task)$/i,'tasks.recommend'],
  [/^(?:next deadline|when is my next deadline)$/i,'tasks.next'],
  [/^(?:today's summary|daily summary|summarize today|summary of today)$/i,'daily.summary'],
  [/^(?:productivity (?:statistics|stats)|focus time|how much focus time have i completed)$/i,'activity.stats'],
  [/^(?:daily )?routine progress$/i,'routines.progress'],
  [/^pause focus(?: session)?$/i,'focus.pause'],
  [/^resume focus(?: session)?$/i,'focus.resume'],
  [/^(?:stop|finish|end) focus(?: session)?$/i,'focus.stop'],
  [/^(?:play|resume)(?: my)? (?:music|media|playback)$/i,'media.play'],
  [/^pause (?:music|media|playback)$/i,'media.pause'],
  [/^(?:skip|next)(?: song| track)?$/i,'media.next'],
  [/^(?:previous|last) (?:song|track)$/i,'media.previous'],
  [/^(?:what(?: music| song)? is playing|what's playing|current (?:song|track)|now playing)$/i,'media.current'],
  [/^(?:open|show) (?:the )?mini ?player$/i,'media.mini'],
  [/^(?:cancel|stop) (?:the )?(?:media )?sleep timer$/i,'media.cancelTimer']
]

const targets: [RegExp,Intent][] = [
  [/^(?:complete|finish|mark done) (?:the )?task(?: called| named)? (.+)$/i,'tasks.complete'],
  [/^(?:complete|check off) (?:the )?habit (.+)$/i,'habits.complete'],
  [/^(?:select|switch to) (?:media )?(?:session|source) (.+)$/i,'media.select'],
  [/^play (?:my |local )?playlist (.+)$/i,'media.playlist'],
  [/^unmute (.+)$/i,'media.unmute'], [/^mute (.+)$/i,'media.mute'],
  [/^(?:open|launch) (.+)$/i,'applications.launch'],
  [/^(?:execute|run|start) (?:my )?(?:workflow |routine )?(.+)$/i,'workflows.run']
]

export function recognize(input: string, now = new Date()): CommandIntent {
  const ask = (message: string): CommandIntent => ({ status: 'clarify', message })
  function action(id: Intent, params: Parameters = {}): CommandIntent {
    const parsed = validate({ id, params })
    return parsed ? { status: 'recognized', action: parsed } : ask('Check the requested values, date or title and try again.')
  }
  if (!input.trim() || input.length > 2000) return ask('Enter one short command.')
  const text = input.trim().replaceAll('’',"'").replace(/^(?:hey orbit[, ]+|hello orbit[, ]+)?(?:please )?/i,'').replace(/[.?!]+$/,'').trim()
  if (/\b(?:and then|then (?:open|play|run|start|set|shutdown|restart))\b/i.test(text))
    return ask('Please send one action at a time, or combine steps in a workflow.')
  const question = text.replace(/^(?:what(?:'s| is| are)|how much is|read|check|give me|list|tell me|show|get)(?: me)? (?:the |my )?/i,'')
  for (const [pattern,id] of phrases) {
    if (pattern.test(text) || (id.endsWith('.get') || ['tasks.next','daily.summary','activity.stats','routines.progress','media.current'].includes(id)) &&
      pattern.test(question)) return action(id)
  }

  let m = text.match(/^(?:set|change|make|turn) (?:my |the )?(?:system |screen |display |windows )?(volume|brightness)(?: level)?(?: to| at)? (-?\d+)\s*(?:%|percent)?$/i)
  if (m) return action(m[1].toLowerCase() === 'volume' ? 'system.volume.set' : 'system.brightness.set',{ level: Number(m[2]) })
  m = text.match(/^(increase|raise|decrease|reduce|lower|turn up|turn down|turn) (?:my |the )?(?:screen |display |system )?(volume|brightness)(?: (up|down))?(?: (?:by )?(\d+)\s*(?:%|percent)?)?$/i)
  if (m) {
    if (!m[4] || (/^turn$/i.test(m[1]) && !m[3])) return ask('By how many percentage points should I change it? Include the direction.')
    if (m[3] && !/^turn$/i.test(m[1])) return ask('Which direction should I use? Say increase or decrease with one amount.')
    const down = /lower|reduce|decrease|down/i.test(m[1] + (m[3] ?? ''))
    return action(m[2].toLowerCase() === 'volume' ? 'system.volume.adjust' : 'system.brightness.adjust',
      { delta: Number(m[4]) * (down ? -1 : 1) })
  }
  m = text.match(/^(?:set|change) (.+?) volume to (\d+)\s*(?:%|percent)?$/i)
  if (m) return action('media.volume',{ target: m[1], level: Number(m[2]) })
  if (/^(?:set|change|make) (?:the )?(?:volume|brightness)\b/i.test(text)) return ask('What percentage between 0 and 100 should I set?')

  m = text.match(/^(?:start |begin )?(?:a )?(?:(\d+)[ -]minutes? )?(?:focus|pomodoro|deep work)(?: session| timer)?(?: (?:for )?(\d+) (?:mins?|minutes?))?$/i)
  if (m) {
    if (m[1] && m[2]) return ask('Choose one focus duration in minutes.')
    const duration = m[1] || m[2] || (/pomodoro/i.test(text) ? '25' : /deep work/i.test(text) ? '45' : '')
    return action('focus.start',duration ? { minutes: Number(duration) } : {})
  }
  m = text.match(/^(?:start|set) (?:a )?(?:media )?sleep timer(?: for)? (\d+) (?:mins?|minutes?)$/i)
  if (m) return action('media.timer',{ minutes: Number(m[1]) })
  if (/^(?:start|set) (?:a )?(?:media )?sleep timer$/i.test(text)) return ask('How many minutes until playback should pause?')
  m = question.match(/^(today(?:'s)?|upcoming|completed|unfinished|priority|all) tasks$/i)
  if (m || /^tasks today$/i.test(question)) return action('tasks.list',{ view: (m?.[1] ?? 'today').toLowerCase().replace("'s",'') })
  if (/^tasks$/i.test(question)) return ask('Which tasks should I show — today, upcoming, completed or all?')
  m = text.match(/^(?:search|find)(?: my)? (tasks|notes|local music|music|tracks)(?: for)? (.+)$/i)
  if (m) return action(/^tasks$/i.test(m[1]) ? 'tasks.search' : /^notes$/i.test(m[1]) ? 'notes.search' : 'media.search',{ query: m[2] })
  m = text.match(/^(?:create|add|write|make|new) (?:a |an )?(note|project)(?: called| named)?(?: (.+))?$/i)
  if (m) {
    if (!m[2]) return ask('What title should I use?')
    if (m[1].toLowerCase() === 'project') return action('projects.create',{ title: m[2] })
    const [title,...body] = m[2].split(/:\s*/)
    return action('notes.create',body.length ? { title, body: body.join(': ') } : { title })
  }
  m = question.match(/^(?:upcoming )?(?:calendar events|events|schedule|calendar)(?: (?:for )?(.+))?$/i)
  if (m) {
    if (!m[1]) return action('calendar.list')
    const when = resolveWhen(m[1], now)
    return when.date && !when.title ? action('calendar.list',{ date: when.date }) : ask('Which date should I check?')
  }
  m = text.match(/^(?:(?:add|create|set|schedule|new|make) (?:a |an )?(task|calendar event|event|reminder)(?: called| named)?|remind me)(?: (.+))?$/i)
  if (m) {
    const kind = m[1]?.toLowerCase() ?? 'reminder'
    const { title, date, time, question } = resolveWhen(m[2] ?? '',now)
    if (question) return ask(question)
    if (!title) return ask('What should the ' + kind + ' be called?')
    if (kind !== 'task' && (!date || !time)) return ask('Which local date and exact time should I use for “' + title + '”?')
    if (kind === 'reminder' && new Date(date + 'T' + time).getTime() <= now.getTime()) return ask('When in the future should I remind you?')
    return action(kind === 'task' ? 'tasks.create' : kind === 'reminder' ? 'reminders.create' : 'calendar.create',
      { title, ...(date ? { date } : {}), ...(time ? { time } : {}) })
  }
  for (const [pattern,id] of targets) {
    const match = text.match(pattern)
    if (match) return action(id,{ target: match[1].trim() })
  }
  if (/^(open|complete task|complete habit|run workflow|play playlist|start|mute app|select session|launch|search notes|search tasks)$/i.test(text))
    return ask('Which exact name or search text should I use?')
  return { status: 'unknown', message: 'I couldn’t identify one supported action. Try a suggestion or rephrase your request.' }
}
