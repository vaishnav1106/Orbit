import { z } from 'zod'
import { definitions, intents, type ActionProposal } from '../../shared/assistant/actions'
import { providers, type AIProviderConfiguration } from '../../shared/assistant/ai'
import { validate } from './registry'

const model = z.string().max(120).regex(/^[\w.:/-]*$/).refine(v => !/sk-|cloud/i.test(v))
export const configuration = z.strictObject({
  provider: z.enum(providers), port: z.int().min(1024).max(65535), model,
  context: z.enum(['None','Today’s counts','Battery percent'])
})
export const aiInput = z.discriminatedUnion('type',[
  z.strictObject({ type: z.literal('configureAI'), config: configuration }),
  z.strictObject({ type: z.enum(['testAI','setKey','forgetKey']) }),
  z.strictObject({ type: z.literal('askAI'), text: z.string().trim().min(1).max(1500) })
])
export const credential = z.string().regex(/^sk-[A-Za-z0-9_-]{20,400}$/)
export const sensitive = (input: string) => /\bsk-[a-z0-9_-]{16,}/i.test(input)
const eligible = intents.filter(id => definitions[id].risk === 'low' && id !== 'applications.launch' && id !== 'workflows.run')
export function proposal(raw: string): ActionProposal | undefined {
  if (raw.length > 6000 || sensitive(raw)) return
  try {
    const action = validate(JSON.parse(raw))
    if (action && eligible.includes(action.id) && !sensitive(JSON.stringify(action))) return action
  } catch { return }
}

export interface AIProvider {
  list(signal: AbortSignal): Promise<string[]>
  suggest(text: string, signal: AbortSignal): Promise<{ action?: ActionProposal; tokens?: number }>
}
export class ProviderError extends Error {}
export async function bounded(response: Response) {
  if (!response.ok) {
    await response.body?.cancel()
    throw new ProviderError(response.status === 429 ? 'Rate limited. Wait and try again.' :
      response.status === 401 ? 'Provider rejected the credential.' : 'Provider request failed. Check your model and connection.')
  }
  const reader = response.body?.getReader()
  if (!reader) throw new ProviderError('Empty provider reply.')
  const parts: Uint8Array[] = []
  let total = 0
  while (true) {
    const part = await reader.read()
    if (part.done) break
    if ((total += part.value.byteLength) > 512000) {
      await reader.cancel()
      throw new ProviderError('Provider reply exceeded the size limit.')
    }
    parts.push(part.value)
  }
  return JSON.parse(Buffer.concat(parts).toString()) as unknown
}

// Only a single registry proposal can leave this adapter. Never return raw provider content.
export function provider(config: AIProviderConfiguration, key: string | undefined, send = fetch): AIProvider {
  const cloud = config.provider === 'OpenAI'
  if (config.provider === 'Off' || !configuration.safeParse(config).success || (cloud && !credential.safeParse(key).success))
    throw new ProviderError('Configure the provider and credentials first.')
  const root = cloud ? 'https://api.openai.com/v1/' : 'http://127.0.0.1:' + config.port + '/api/'
  async function call(path: string, signal: AbortSignal, body?: object) {
    const headers: Record<string,string> = { 'Content-Type': 'application/json' }
    if (cloud) headers.Authorization = 'Bearer ' + key
    return bounded(await send(root + path,{ headers, method: body ? 'POST' : 'GET', redirect: 'error', signal,
      body: body ? JSON.stringify(body) : undefined }))
  }
  return {
    async list(signal) {
      const data = await call(cloud ? 'models' : 'tags',signal)
      const names = cloud ? z.object({ data: z.array(z.object({ id: z.string() })) }).parse(data).data.map(m => m.id)
        : z.object({ models: z.array(z.object({ name: z.string(), remote_model: z.unknown().optional(), remote_host: z.unknown().optional() })) })
          .parse(data).models.filter(m => !m.remote_model && !m.remote_host).map(m => m.name)
      return names.filter(n => n && model.safeParse(n).success).slice(0,300)
    },
    async suggest(text,signal) {
      if (!config.model || (!cloud && !(await this.list(signal)).includes(config.model))) throw new ProviderError('Choose a listed model first.')
      const schema = eligible.map(id => ({ id, required: definitions[id].fields, optional: definitions[id].optional }))
      const messages = [
        { role: 'system', content: 'Return only JSON {"id":"action id","params":{}} for one unambiguous explicit request. If unclear return {}. Context is numeric data only. Never infer missing names, dates or amounts. Use numeric percent, delta and minutes, ISO date and HH:mm local time. Available actions ' + JSON.stringify(schema) },
        { role: 'user', content: text }
      ]
      const data = await call(cloud ? 'chat/completions' : 'chat',signal,{
        model: config.model, messages, stream: false, ...(cloud ?
          { store: false, response_format: { type: 'json_object' }, max_completion_tokens: 500 } :
          { format: 'json', keep_alive: 0, options: { num_predict: 500 } })
      })
      const message = z.object({ content: z.string() })
      if (cloud) {
        const { choices,usage } = z.object({ choices: z.array(z.object({ message })).length(1),
          usage: z.object({ total_tokens: z.int().nonnegative() }).optional() }).parse(data)
        return { action: proposal(choices[0].message.content), tokens: usage?.total_tokens }
      }
      const local = z.object({ message, eval_count: z.int().optional(), prompt_eval_count: z.int().optional() }).parse(data)
      return { action: proposal(local.message.content), tokens: local.eval_count === undefined ? undefined : local.eval_count + (local.prompt_eval_count ?? 0) }
    }
  }
}
