import { app, safeStorage } from 'electron'
import { existsSync } from 'node:fs'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { failure, success, definitions } from '../../shared/assistant/actions'
import { off, type AIRequest } from '../../shared/assistant/ai'
import type { AssistantResponse } from '../../shared/assistant/api'
import type { AssistantService } from './service'
import type { NativeHost } from '../system/windows'
import { provider, configuration, credential, ProviderError, sensitive } from './provider'
import { stats } from '../../shared/assistant/context'
import { decision } from './registry'

export class AIService {
  private file = join(app.getPath('userData'),'assistant-credential.bin')
  private pending?: AbortController
  constructor(private service: AssistantService, private host: NativeHost) {}
  get config() { return configuration.safeParse(this.service.data.read('ai')).data ?? off }
  get hasKey() { return existsSync(this.file) }
  cancel() { this.pending?.abort() }

  private async key() {
    if (!this.hasKey || !await safeStorage.isAsyncEncryptionAvailable()) throw new ProviderError('Set a key using Windows secure storage first.')
    const { result } = await safeStorage.decryptStringAsync(await readFile(this.file))
    return result
  }

  async handle(op: AIRequest): Promise<AssistantResponse> {
    const s = this.service
    const fail = (text: string) => ({ result: failure(text) })
    const saved = (text: string) => ({ result: success(text), state: s.snapshot() })
    if (!s.window.isFocused() || s.busy || this.pending) return fail('Bring ORBIT to the foreground and finish the current request.')
    const controller = this.pending = new AbortController()
    const { signal } = controller
    let timer: NodeJS.Timeout | undefined
    try {
      if (op.type === 'configureAI') {
        s.data.save('ai',op.config)
        return saved('Provider settings saved.')
      }
      if (op.type === 'forgetKey') {
        if (!await s.confirm('Remove the encrypted API key?', 'Cloud requests will stop working until another key is saved.')) return fail('Cancelled.')
        await rm(this.file,{ force: true })
        return saved('Credential removed.')
      }
      if (op.type === 'setKey') {
        if (process.platform !== 'win32' || !await safeStorage.isAsyncEncryptionAvailable()) return fail('Windows encryption is unavailable.')
        if (!await s.confirm('Store an OpenAI API key?', 'Enter your key in the masked Windows prompt. Saving replaces the existing credential. API charges may apply.')) return fail('Cancelled.')
        const secret = credential.safeParse(await this.host.promptSecret?.(signal))
        if (!secret.success || signal.aborted) return fail('No valid credential received.')
        const encrypted = await safeStorage.encryptStringAsync(secret.data)
        await writeFile(this.file + '.new',encrypted,{ mode: 0o600 })
        await rename(this.file + '.new',this.file)
        return saved('Encrypted credential saved.')
      }
      const config = this.config
      const cloud = config.provider === 'OpenAI'
      if (config.provider === 'Off') return fail('Enable a provider first.')
      const rules = s.data.rules()
      if (cloud && rules.cloud === 'Disabled') return fail('Cloud access is disabled.')
      let payload = ''
      if (op.type === 'askAI') {
        if (!config.model || sensitive(op.text)) return fail('Select a model and avoid secrets in requests.')
        const context = config.context
        if (context !== 'None' && (rules.share === 'Disabled' ||
          rules[context === 'Battery percent' ? 'system' : 'tasks'] !== 'Allow low risk')) return fail('Allow context sharing and read access or choose no context.')
        const extra = context === 'None' ? undefined : context === 'Battery percent'
          ? { battery: s.monitor.snapshot.battery?.percent ?? null } : stats(s.db.snapshot())
        payload = JSON.stringify({ request: op.text, context: extra })
      }
      const prompt = [cloud ? 'OpenAI API · Charges may apply' : 'Ollama · 127.0.0.1 port ' + config.port,
        payload ? 'Model · ' + config.model + '\nA static command schema and this exact input will be sent.\n' + payload :
          'List available models. No conversation data will be sent.'].join('\n')
      if (prompt.length > 4800 || !await s.confirm('Connect to ' + config.provider + '?',prompt)) return fail('Provider request cancelled.')
      if (signal.aborted || JSON.stringify(s.data.rules()) !== JSON.stringify(rules)) return fail('Request cancelled or permissions changed.')
      timer = setTimeout(() => controller.abort(),30000)
      const api = provider(config,cloud ? await this.key() : undefined)
      if (op.type === 'testAI') {
        const models = await api.list(signal)
        return { models, result: success('Connected · ' + models.length + ' models listed. Select a chat model with JSON support.') }
      }
      const { action, tokens } = await api.suggest(payload,signal)
      if (signal.aborted) return fail('Request cancelled or timed out.')
      if (!action || s.available(action) || decision(definitions[action.id].permission,s.data.rules()) === 'deny')
        return fail('No permitted, supported proposal. Try a direct command.')
      const plan = s.propose(action,'ai')
      plan.detail += '\n' + config.provider + ' proposal' + (tokens === undefined ? '' : ' · ' + tokens + ' tokens reported')
      return { plan }
    } catch (error) {
      return fail(signal.aborted ? 'Cancelled or timed out. Direct commands are available.' :
        error instanceof ProviderError ? error.message : 'Provider unavailable or invalid reply. Check the connection or use a direct command.')
    } finally { clearTimeout(timer); this.pending = undefined }
  }
}
