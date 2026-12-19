import { create } from 'zustand'
import { initialSpeech, quiet, type SpeechInfo, type SpeechPreferences, type SpeechRequest, type SpeechState } from '../../../shared/assistant/speech'
import { ask, message, useAssistant } from './store'

export const useVoice = create<SpeechInfo & SpeechState & { checked: boolean; starting: boolean }>(() => ({
  languages: [], voices: [], settings: initialSpeech, ...quiet, checked: false, starting: false
}))
const { getState, setState } = useVoice
let timer: number | undefined
let generation = 0

export async function checkVoice() {
  if (getState().checked) return
  try {
    const info = await window.orbit.speech({ type: 'info' })
    if ('languages' in info) setState({ ...info, checked: true })
  } catch { setState({ checked: true }) }
}

export async function saveVoice(patch: Partial<SpeechPreferences>) {
  const settings = { ...getState().settings, ...patch }
  const result = await window.orbit.speech({ type: 'save', settings }).catch(() => null)
  if (!result || ('error' in result && result.error)) { message('error','Speech preferences could not be saved.'); return }
  setState({ settings })
  if (settings.mode === 'Off') void voice({ type: 'quiet' })
}

export async function voice(op: SpeechRequest) {
  clearTimeout(timer)
  const token = ++generation
  const capturing = op.type === 'listen' || op.type === 'finish' || (op.type === 'status' && getState().listening)
  if (op.type === 'listen') {
    setState({ starting: true, error: '' })
    await checkVoice()
    if (token !== generation) return
  }
  const result = await window.orbit.speech(op).catch(() => ({ ...quiet, error: 'Voice service unavailable. Use a text command.' }))
  if (token !== generation || !('listening' in result)) return
  setState({ ...result, starting: false })
  if (result.error) message('error',result.error)
  if (result.listening || result.speaking !== 'Ready' || (op.type === 'say' && !result.error)) {
    timer = window.setTimeout(() => void voice({ type: 'status' }),350)
  } else if (capturing && result.text && !result.error) {
    if (result.confidence < 0.7) {
      useAssistant.setState({ draft: result.text })
      message('clarify','I’m unsure of that transcription. Review the text before submitting.')
    } else void ask(result.text,true)
  }
}

export function listen() {
  if (!getState().listening && !getState().starting) void voice({ type: 'listen' })
}

export function bindVoice() {
  let fromVoice = false
  const off = useAssistant.subscribe((state,old) => {
    if (!old.messages.length && state.messages.length && !state.busy && state.messages[0].at < Date.now() - 100) return
    if (state.config !== old.config && state.messages !== old.messages) return
    if (!state.config.speechEnabled && !getState().checked) return
    if (state.plan) fromVoice = state.plan.origin === 'voice'
    const last = state.messages.at(-1)
    if (!last || old.messages.at(-1) === last || !['result','clarify'].includes(last.kind)) return
    const speak = fromVoice
    fromVoice = false
    void checkVoice().then(() => {
      const { mode } = getState().settings
      if (!getState().listening && !getState().starting && (mode === 'All responses' || (mode === 'Voice only' && speak)))
        void voice({ type: 'say', text: last.text.slice(0,1200) })
    })
  })
  window.addEventListener('pagehide', () => { off(); clearTimeout(timer) },{ once: true })
}
