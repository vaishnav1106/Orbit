import { useEffect, useRef } from 'react'
import { ArrowUp, Check, History, Activity, AudioLines, Orbit, Settings, Trash2, X } from 'lucide-react'
import { definitions } from '../../../shared/assistant/actions'
import { IconButton } from '../components/IconButton'
import { ask, askAI, cancel, execute, request, useAssistant } from './store'

import { VoiceButton, VoiceStatus } from './Speech'
import { useVoice } from './voice'

import { WorkflowControls } from './Builder'

import {usePersonal} from '../personal/store'
import {readable} from '../../../shared/personal/theme'

export const examples = ['Give me today’s summary', 'What should I work on today?', 'Check CPU usage', 'What music is playing?', 'Start a 25 minute focus session']
export function Core({ active }: { active: boolean }) {
  const {accent,style}=usePersonal(s=>s.identity)
  const error=useAssistant(s=>s.messages.at(-1)?.kind==='error')
  const Icon=style==='Minimal pulse'?Activity:style==='Digital waveform'?AudioLines:Orbit
  const high=usePersonal(s=>s.look.highContrast||s.high)
  const color=accent&&!high?readable(accent,[getComputedStyle(document.documentElement).getPropertyValue('--color-card').trim()]):undefined
  return <span className="orbital-core" data-style={style} style={{color:error&&!active?'var(--color-error)':color}} data-active={active&&style!=='Static icon'}><Icon size={26} aria-hidden="true" /></span>
}

export function AssistantPage({ settings }: { settings: () => void }) {
  const identity=usePersonal(s=>s.identity)
  const { config, messages, draft, plan, busy, progress } = useAssistant()
  const { listening, starting, speaking, error } = useVoice()
  const status = listening ? 'Listening' : starting ? 'Requesting microphone' : speaking !== 'Ready' ? speaking : ''
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [messages,plan])
  return <section className="suite assistant">
    <header className="suite-line">
      <div className="suite-tools"><Core active={busy || !!status} /><div>
        <h2>{config.preferences.display} Assistant</h2><p className="subtle" role="status">{progress || status || (plan ? 'Ready for review' : error || messages.at(-1)?.kind === 'error' ? 'Check last response' : 'Ready · Offline commands')}</p>
      </div></div>
      <div className="suite-tools">
        <IconButton label="Clear conversation" icon={Trash2} disabled={busy} onClick={() => {
          cancel(); useAssistant.setState({ draft: '' }); void request({ type: 'clearChat' })
        }} />
        <IconButton label="Assistant settings" icon={Settings} onClick={settings} />
      </div>
    </header>
    <section className="suite-card assistant-panel">
      <div className="conversation" role="log" aria-label="Conversation">
        {!messages.length && <div className="assistant-intro">
          <h2>{identity.greeting ? identity.greeting+' ' : config.preferences.name ? 'Hello, ' + config.preferences.name + '. ' : ''}What would you like to do?</h2>
          <p className="subtle">Choose an example or describe one action. Review the details before you run it.</p>
        </div>}
        {messages.map((m,i) => <article key={m.at + '-' + i} data-role={m.role} data-kind={m.kind}>
          <small>{m.role === 'user' ? 'You' : m.kind === 'result' ? 'Result' : m.kind === 'clarify' ? 'Clarification' :
            m.kind === 'preview' ? 'Requested' : m.kind} · {new Date(m.at).toLocaleTimeString(config.preferences.language, { hour: '2-digit',minute: '2-digit' })}</small>
          {m.kind === 'result' && config.preferences.style === 'Concise' && m.text.includes('\n')
            ? <details><summary>{m.text.split('\n')[0]}</summary><p>{m.text.slice(m.text.indexOf('\n')+1)}</p></details> : <p>{m.text}</p>}
        </article>)}
        {plan && <article className="plan" data-kind="preview">
          <small>Action preview · {definitions[plan.action.id].risk} risk · {plan.origin}</small>
          <p>{plan.detail}</p>
          <p className="subtle">{definitions[plan.action.id].capability}{plan.asks ? ' · Permission required' : ''}</p>
          <div className="suite-tools mt-3">
            <button className="primary-button" onClick={() => void execute()}><Check size={16} />Run action</button>
            <button className="secondary-button" onClick={cancel}>Cancel</button>
          </div>
        </article>}
        <div ref={end} />
      </div>
      <div className="suite-tools prompts">
        {(identity.suggestions.length?identity.suggestions:examples).map(text => <button key={text} disabled={busy} onClick={() => void ask(text.replace('’',"'"))}>{text}</button>)}
      </div>
      <WorkflowControls />
      <VoiceStatus />
      <form className="assistant-composer" onSubmit={e => { e.preventDefault(); void ask(draft) }}>
        <VoiceButton />
        <input value={draft} aria-label="Assistant command" placeholder="Ask ORBIT or type a command…" maxLength={2000}
          onChange={e => useAssistant.setState({ draft: e.target.value })} />
        {config.ai.provider !== 'Off' && !busy && <button type="button" className="secondary-button" disabled={!draft.trim()} onClick={() => void askAI()}>Ask AI</button>}
        {busy ? <IconButton label="Cancel operation" icon={X} onClick={cancel} /> :
          <IconButton type="submit" label="Preview command" disabled={!draft.trim()} icon={ArrowUp} />}
      </form>
    </section>
    <details className="suite-card">
      <summary className="cursor-pointer font-semibold"><History className="inline text-accent mr-2" size={17} />Action history</summary>
      {config.log.map((entry,i) => <div className="log-row" key={i}><span>{entry.action} · {entry.status}</span>
        <span className="subtle">{entry.origin} · {new Date(entry.at).toLocaleString()}</span></div>)}
      <button className="secondary-button mt-3" disabled={!config.log.length} onClick={() => void request({ type: 'clear' })}>Clear action history</button>
    </details>
  </section>
}
