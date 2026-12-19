export const providers = ['Off','Ollama','OpenAI'] as const
export interface AIProviderConfiguration {
  provider: typeof providers[number]
  model: string
  port: number
  context: 'None' | 'Today’s counts' | 'Battery percent'
}
export const off: AIProviderConfiguration = { provider: 'Off', model: '', port: 11434, context: 'None' }
export type AIRequest =
  | { type: 'configureAI'; config: AIProviderConfiguration }
  | { type: 'testAI' | 'setKey' | 'forgetKey' }
  | { type: 'askAI'; text: string }
