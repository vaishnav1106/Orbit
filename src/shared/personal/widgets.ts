import { z } from 'zod'

const options = {
  clock: z.enum(['System','12 hour','24 hour']), seconds:z.boolean(), date:z.boolean(), format:z.enum(['Default','Full','Short']),
  metrics:z.array(z.enum(['CPU','RAM','Battery'])).min(1).max(3), chart:z.boolean(), refresh:z.enum(['Live','5 seconds','15 seconds']),
  duration:z.int().min(1).max(180), task:z.boolean(), goal:z.boolean(),
  project:z.uuid().or(z.literal('')), filter:z.enum(['Today','Upcoming','Priority','All']), limit:z.int().min(1).max(20), completed:z.boolean(),
  source:z.string().max(128).regex(/^[^<>:/\\\x00-\x1f]*$/), art:z.boolean(), progress:z.boolean(), compact:z.boolean(),
  commands:z.boolean(), suggestions:z.boolean(), animate:z.boolean()
}
export type WidgetConfiguration = Partial<z.infer<z.ZodObject<typeof options>>>
type Option = keyof WidgetConfiguration
export const categories = ['Essentials','System','Productivity','Media','Assistant'] as const
function define(category: typeof categories[number],description:string, width=2, config:Option[]=[],duplicate=true) {
  return {category,description,width,min:width===6?3:width,max:6,config,duplicate}
}
const tasks:Option[]=['project','filter','limit','completed']
const metrics:Option[]=['chart','refresh']
export const widgets = {
  'Clock and date':define('Essentials','Local time and greeting',6,['clock','seconds','date','format']),
  Greeting:define('Essentials','Personal welcome'),
  'Now playing':define('Media','Control a selected player',2,['source','art','progress','compact']),
  'Quick controls':define('System','Audio and supported displays'),
  'System health':define('System','Live Windows readings',2,['metrics',...metrics]),
  Focus:define('Productivity','Shared focus timer',3,['duration','task','goal']),
  'Today’s tasks':define('Productivity','Tasks due today and inbox',3,tasks),
  Assistant:define('Assistant','Daily summary and commands',6,['commands','suggestions','animate'],false),
  CPU:define('System','Processor utilization',2,metrics), RAM:define('System','Memory utilization',2,metrics),
  Battery:define('System','Charge and power status'),Storage:define('System','Free disk space'),Network:define('System','Current transfers'),
  Volume:define('System','Default output volume'),Brightness:define('System','Supported display controls'),
  'Audio mixer':define('Media','Open Windows session controls',3,[],false),
  'Upcoming tasks':define('Productivity','Plan upcoming work',3,tasks),Agenda:define('Productivity','Upcoming events',2,['limit']),
  Reminders:define('Productivity','Upcoming reminders',2,['limit']),'Quick notes':define('Productivity','Recent notes',2,['limit']),
  Habits:define('Productivity','Daily habit check-ins',2,['limit']),Routines:define('Productivity','Daily checklist',2,['limit']),
  Productivity:define('Productivity','Today’s completed work'),Listening:define('Media','Recorded listening activity'),
  'Quick commands':define('Assistant','Preview a command'),Applications:define('Assistant','Approved destinations',2,['limit']),
  Workflows:define('Assistant','Enabled workflows',2,['limit']),'Music library':define('Media','Library and playlists'),
  'Sleep timer':define('Media','Pause the selected player',3,[],false),'Mini player':define('Media','Open compact playback')
}
export type WidgetType = keyof typeof widgets
export const kinds = Object.keys(widgets) as WidgetType[]
export interface WidgetInstance {
  id:string; kind: WidgetType; width:number; height:number; hidden:boolean; config:WidgetConfiguration
}
export type DashboardLayout = WidgetInstance[]
export function widget(kind: WidgetType,config: WidgetConfiguration={}):WidgetInstance {
  return { kind,id:crypto.randomUUID(),width:widgets[kind].width,height:1,hidden:false,config }
}
export const original: WidgetType[] = ['Clock and date','Now playing','Quick controls','System health','Focus','Today’s tasks','Assistant']
export const initialLayout = () => original.map(kind=>widget(kind))
const configuration = z.strictObject(options).partial()
export const layoutSchema: z.ZodType<DashboardLayout> = z.array(z.strictObject({
  id:z.uuid(),kind:z.enum(kinds),width:z.int().min(2).max(6),height:z.int().min(1).max(3),hidden:z.boolean(),config:configuration
})).min(1).max(32).refine(items=>{
  const seen=new Set<string>()
  return items.every(i=>{
    const def=widgets[i.kind]
    if (!def || seen.has(i.id) || (!def.duplicate && seen.has(i.kind)) || i.width<def.min) return false
    seen.add(i.id); seen.add(i.kind)
    return Object.keys(i.config).every(key=>def.config.includes(key as Option))
  })
})
export function move<T>(items:T[],from:number,to:number) {
  const list=items.slice()
  if(from>=0 && to>=0 && from<list.length && to<list.length) list.splice(to,0,...list.splice(from,1))
  return list
}
export function span(width:number,available:number) {
  return available<660 ? 6 : available<920 ? Math.max(3,width) : width
}
