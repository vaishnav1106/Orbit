import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { providers, type AIProviderConfiguration, type AIRequest } from '../../../shared/assistant/ai'
import { Select } from '../productivity/Common'
import { cancel, request, useAssistant } from './store'

export function Providers() {
  const { ai, hasKey } = useAssistant(s => s.config)
  const [form, edit] = useState(ai)
  const [models, list] = useState<string[]>([])
  const [info, show] = useState('')
  const [busy, wait] = useState(false)
  const patch = (change: Partial<AIProviderConfiguration>) => { edit({ ...form,...change }); show('') }
  async function run(op: AIRequest) {
    wait(true)
    const r = await request(op)
    if (r?.models) list(r.models)
    show(r?.result?.message ?? 'Provider operation failed.')
    wait(false)
  }
  return <section className="suite-card builder">
    <h3><Sparkles size={17} />Optional AI</h3>
    <p className="subtle">Direct commands always work offline. Save settings before testing. Choose a model, save again, then use Ask AI in Assistant.</p>
    <div className="key-grid my-3">
      <label>Provider<Select label="Provider" options={providers} value={form.provider}
        set={provider => { patch({ provider, model: '', context: 'None' }); list([]) }} /></label>
      {form.provider === 'Ollama' && <label>127.0.0.1 port<input className="field" type="number" value={form.port} onChange={e => patch({ port: +e.target.value })} /></label>}
      {form.provider !== 'Off' && <>
        <label>Chat model<input className="field" list="ai-models" value={form.model} onChange={e => patch({ model: e.target.value })} /></label>
        <datalist id="ai-models">{models.map(m => <option key={m} value={m} />)}</datalist>
        <label>Include with each request<Select label="Share counts" value={form.context} options={['None','Today’s counts','Battery percent'] as const}
          set={context => patch({ context })} /></label>
      </>}
    </div>
    {form.provider === 'Ollama' && <p className="subtle">Requires an existing trusted local service. Allow RAM for model weights plus context and runtime overhead. CPU usage can be high during inference. ORBIT installs nothing.</p>}
    {form.provider === 'OpenAI' && <p className="text-warning">OpenAI API usage may cost money. A ChatGPT subscription does not guarantee API access or credits. Set cloud permissions above. Never paste a key into a chat.</p>}
    <div className="suite-tools my-3">
      <button className="primary-button" disabled={busy} onClick={() => void run({ type: 'configureAI', config: form })}>Save provider</button>
      {form.provider !== 'Off' && <button className="secondary-button" disabled={busy || JSON.stringify(form) !== JSON.stringify(ai)}
        onClick={() => void run({ type: 'testAI' })}>Test connection</button>}
      {form.provider === 'OpenAI' && <button className="secondary-button" disabled={busy} onClick={() => void run({ type: 'setKey' })}>{hasKey ? 'Replace key' : 'Set API key'}</button>}
      {hasKey && <button className="secondary-button" disabled={busy} onClick={() => void run({ type: 'forgetKey' })}>Remove key</button>}
      {busy && <button className="secondary-button" onClick={cancel}>Cancel request</button>}
    </div>
    <p role="status">{info}</p>
  </section>
}
