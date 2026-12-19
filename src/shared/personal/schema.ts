import { z } from 'zod'
import { themes, appearance, colors, densities, fonts, type AppearancePreferences, type ThemeDefinition } from './theme'

export const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
export const label = z.string().trim().min(1).max(64).regex(/^[^<>\\/\x00-\x1f\u202a-\u202e\u2066-\u2069:]+$/).refine(s => !/sk-[a-z0-9_-]{16}/i.test(s))
export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const range = (min: number,max: number) => z.int().min(min).max(max)
export const themeSchema: z.ZodType<ThemeDefinition> = z.strictObject({
  id: label, name: label, tokens: z.record(z.enum(colors),hex), radius: range(0,28), density: z.enum(densities)
}).refine(t => ['bg','sidebar','card'].every(key => {
  const surface = t.tokens[key as 'bg']
  return contrast(surface,t.tokens.primary) >= 4.5
}))
import { contrast } from './theme'
const look: z.ZodType<AppearancePreferences> = z.strictObject({
  selection: label, mode: z.enum(['Manual','Windows','Schedule']), day: label, night: label, sunrise: clock, sunset: clock,
  custom: z.array(themeSchema).max(32), accent: z.union([hex,z.literal('')]), radius:range(0,28), density:z.enum(densities),
  spacing:range(8,32), width:range(184,300), font:z.enum(fonts), size:range(13,18), scale:range(90,150),
  motion:z.enum(['Full','Subtle','Off']), highContrast:z.boolean()
}).refine(a => a.mode !== 'Schedule' || a.sunrise !== a.sunset).refine(a=>{
  const all=[...themes,...a.custom]
  return new Set(all.map(t=>t.id)).size===all.length&&new Set(all.map(t=>t.name.toLowerCase())).size===all.length
})
import { initialProfiles,profileSet } from './profiles'
import { layoutSchema } from './widgets'

import { defaultKeys,desktopSchema,identity,identitySchema,keysSchema,windowDefaults,type DesktopStatus,type DesktopCommand,type GlobalKeys } from './desktop'
import { options,optionsSchema,type Alert,type About } from './preferences'
export const personalSchema = z.strictObject({
  options:optionsSchema.default(options),window:desktopSchema.default(windowDefaults),identity:identitySchema.default(identity),keys:keysSchema.default(defaultKeys),
  version: z.literal(1), profiles:profileSet, look, onboarded: z.boolean()
})
export type Personal = z.infer<typeof personalSchema>
export function defaults(existing=true): Personal {
  return { options,window:windowDefaults,identity,keys:defaultKeys,version: 1, profiles:initialProfiles(), look: structuredClone(appearance), onboarded: existing }
}
export function recover(input: unknown): Personal {
  return restore(input) ?? defaults()
}
export function restore(input: unknown) {
  const old=z.strictObject({version:z.literal(1),look,onboarded:z.boolean(),layout:layoutSchema.optional()}).safeParse(input).data
  if(old){
    const profiles=initialProfiles()
    if(old.layout)profiles.list[0].layout=old.layout
    return {...defaults(),profiles,look:old.look,onboarded:old.onboarded}
  }
  return personalSchema.safeParse(input).data
}
import type { Archive,Kind } from './backup'
export type PersonalRequest = {type:'importConfig'|'normalBounds'}|{type:'exportConfig';kind:Kind}| {type:'alerts'|'clearAlerts'|'mediaEnded'}|{type:'snooze';id:string}| {type:'register';keys:GlobalKeys} | {type:'login';enabled:boolean} | { type: 'read' | 'importTheme' } | { type: 'exportTheme'; theme: ThemeDefinition } | { type: 'save'; value: Personal }
export interface PersonalReply { file?:Archive; exported?:boolean; history?:Alert[]; about?:About; desktop?:DesktopStatus; value?: Personal; theme?: ThemeDefinition; error?: string; recovered?: boolean }
export type PersonalEvent = {type:'alert';alert:Alert}| {type:'command';command:DesktopCommand;id?:string} | { type: 'appearance'; dark: boolean; high: boolean }
