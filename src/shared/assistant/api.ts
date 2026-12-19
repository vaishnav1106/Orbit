import type { ActionProposal, ActionResult, Origin, PermissionRule } from './actions'
import type { Note, Workspace } from '../productivity'

import type { AutomationRequest, AutomationState } from './workflow'

import type { AIRequest, AIProviderConfiguration } from './ai'

import type { ContextRequest, AssistantPreferences } from './context'

export interface AssistantMessage {
  role: 'user' | 'assistant'
  kind: 'text' | 'clarify' | 'error' | 'preview' | 'result' | 'denied' | 'cancelled' | 'workflow'
  text: string
  at: number
}
export interface Entry { at: number; action: string; origin: string; status: string }
export interface AssistantState {
  preferences: AssistantPreferences
  speechEnabled: boolean
  ai: AIProviderConfiguration
  hasKey: boolean
  automation: AutomationState
  rules: PermissionRule
  log: Entry[]
}
export interface Plan { token: string; action: ActionProposal; origin: Origin; detail: string; asks: boolean }
export type AssistantRequest = ContextRequest | AIRequest | AutomationRequest
  | { type: 'read' | 'cancel' | 'clear' }
  | { type: 'plan'; text: string; voice: boolean }
  | { type: 'execute'; token: string }
  | { type: 'rules'; rules: PermissionRule }
  | { type: 'response'; token: string; result: ActionResult }
export interface AssistantResponse {
  messages?: AssistantMessage[]
  models?: string[]
  state?: AssistantState
  result?: ActionResult
  plan?: Plan
}
export type AssistantEvent =
  | { type: 'client'; token: string; action: ActionProposal }
  | { type: 'workspace'; workspace?: Workspace; note?: Note }
  | { type: 'workflow'; progress: string; summary?: string }
  | { type: 'progress'; message: string }
