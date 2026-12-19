import { useEffect } from 'react'
import { AudioLines, Mic, MicOff, Pause, Play, Square, X } from 'lucide-react'
import { IconButton } from '../components/IconButton'
import { Select } from '../productivity/Common'
import { checkVoice, listen, saveVoice, useVoice, voice } from './voice'
import { useAssistant } from './store'

export function VoiceButton({ open }: { open?: () => void }) {
  const { listening, starting } = useVoice()
  const enabled = useAssistant(s => s.config.rules.microphone !== 'Disabled')
  return <IconButton icon={!enabled ? MicOff : listening ? Square : Mic}
    label={!enabled ? 'Microphone disabled in Settings' : listening ? 'Finish listening' : 'Start listening'}
    disabled={!enabled || starting} className={listening ? 'text-error' : ''}
    onClick={() => { open?.(); if (listening) void voice({ type: 'finish' }); else listen() }} />
}

export function VoiceStatus() {
  const { listening, starting, speaking, text } = useVoice()
  const enabled = useAssistant(s => s.config.rules.microphone !== 'Disabled')
  const release = () => void voice({ type: useVoice.getState().starting ? 'cancel' : 'finish' })
  if (speaking !== 'Ready') return <div className="suite-tools" role="status">{speaking}
    <IconButton label={speaking === 'Paused' ? 'Resume speech' : 'Pause speech'} icon={speaking === 'Paused' ? Play : Pause}
      onClick={() => void voice({ type: speaking === 'Paused' ? 'resume' : 'pause' })} />
    <IconButton icon={Square} label="Stop speech" onClick={() => void voice({ type: 'quiet' })} />
  </div>
  return <div className="suite-tools">
    {enabled && <button type="button" className="secondary-button touch-none" onPointerDown={e => {
      e.currentTarget.setPointerCapture(e.pointerId); listen()
    }} onPointerUp={release} onPointerCancel={() => void voice({ type: 'cancel' })}
      onKeyDown={e => { if (e.key === ' ' && !e.repeat) { e.preventDefault(); listen() } }}
      onKeyUp={e => { if (e.key === ' ') release() }}><Mic size={15} />Hold to talk</button>}
    {(listening || starting) ? <>
      <span role="status" className="text-accent flex-1">{starting ? 'Requesting microphone…' : 'Listening · ' + (text || 'Speak now')}</span>
      <IconButton label="Cancel listening" icon={X} onClick={() => void voice({ type: 'cancel' })} />
    </> : <span className="subtle">{enabled ? 'English · On-device recognition' : 'Microphone off · Enable in Settings'}</span>}
  </div>
}

export function SpeechSettings() {
  const { languages, voices, settings, checked } = useVoice()
  useEffect(() => { void checkVoice() },[])
  return <section className="suite-card">
    <h3><AudioLines size={16} />Windows voice</h3>
    <p className="subtle">One command at a time, up to 15 seconds. No recording or cloud audio. Windows microphone privacy settings also apply.</p>
    <div className="key-grid mt-4">
      <label className="grid gap-2">Recognition language
        {languages.length ? <Select label="Recognition language" options={languages} value={settings.language}
          set={language => void saveVoice({ language })} /> : <span>{checked ? 'No English recognizer detected' : 'Checking…'}</span>}
      </label>
      <label className="grid gap-2">Spoken responses
        <Select label="Spoken responses" options={['Off','Voice only','All responses'] as const} value={settings.mode}
          set={mode => void saveVoice({ mode })} />
      </label>
      <label className="grid gap-2">Voice and language
        <select className="field" value={settings.voice} onChange={e => void saveVoice({ voice: e.target.value })}>
          <option value="">Windows default</option>
          {voices.map(v => <option key={v.name} value={v.name}>{v.name} · {v.language}</option>)}
        </select>
      </label>
      <label className="grid gap-2">Speech rate
        <select className="field" value={settings.rate} onChange={e => void saveVoice({ rate: Number(e.target.value) })}>
          {Array.from({ length: 21 },(_,i) => <option key={i}>{i - 10}</option>)}
        </select>
      </label>
      <label className="grid gap-2">Speech volume
        <select className="field" value={settings.volume} onChange={e => void saveVoice({ volume: Number(e.target.value) })}>
          {Array.from({ length: 21 },(_,i) => <option key={i} value={i*5}>{i*5}%</option>)}
        </select>
      </label>
    </div>
  </section>
}
