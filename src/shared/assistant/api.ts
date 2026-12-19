import type { ActionProposal, ActionResult, Origin, PermissionRule } from './actions'
import type { Note, Workspace } from '../productivity'

export interface AssistantMessage {
  role: 'user' | 'assistant'
  kind: 'text' | 'clarify' | 'error' | 'preview' | 'result' | 'denied' | 'cancelled' | 'workflow'
  text: string
  at: number
}
export interface Entry { at: number; action: string; origin: string; status: string }
export interface AssistantState {
  rules: PermissionRule
  log: Entry[]
}
export interface Plan { token: string; action: ActionProposal; origin: Origin; detail: string; asks: boolean }
export type AssistantRequest =
  | { type: 'read' | 'cancel' | 'clear' }
  | { type: 'plan'; text: string; voice: boolean }
  | { type: 'execute'; token: string }
  | { type: 'rules'; rules: PermissionRule }
  | { type: 'response'; token: string; result: ActionResult }
export interface AssistantResponse {
  state?: AssistantState
  result?: ActionResult
  plan?: Plan
}
export type AssistantEvent =
  | { type: 'client'; token: string; action: ActionProposal }
  | { type: 'workspace'; workspace?: Workspace; note?: Note }
  | { type: 'progress'; message: string }
