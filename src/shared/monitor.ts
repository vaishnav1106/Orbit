import {z} from 'zod'
import {groups,range,type Metric,type Task,type Point,type Incident,type Phone} from '../../packages/protocol/monitor'
export const rule=z.strictObject({id:z.uuid(),device:z.string().max(50),metric:z.string().regex(/^[a-zA-Z0-9._-]{1,78}$/),
  operator:z.enum(['above','below']),threshold:z.number(),recovery:z.number(),duration:z.int().min(0).max(86400),
  severity:z.enum(['Info','Warning','Critical']),cooldown:z.int().min(30).max(86400),enabled:z.boolean(),notify:z.boolean()
}).refine(r=>r.operator==='above'?r.recovery<r.threshold:r.recovery>r.threshold)
export type Rule=z.infer<typeof rule>
export const preferences=z.strictObject({
  enabled:z.array(z.enum(groups)).max(9),processes:z.boolean(),record:z.boolean(),remoteProcesses:z.boolean(),remoteHardware:z.boolean(),remoteHistory:z.boolean(),
  rawHours:z.int().min(1).max(48),days:z.int().min(1).max(365),budget:z.int().min(16).max(512),
  interval:z.union([z.literal(0),z.int().min(2).max(8)]),fahrenheit:z.boolean(),chart:z.enum(['Line','Area','Bars']),
  rules:z.array(rule).max(32),notifications:z.boolean()
})
export type Preferences=z.infer<typeof preferences>
export const initial:Preferences={enabled:[...groups],processes:false,record:false,remoteProcesses:false,remoteHardware:false,remoteHistory:false,
  rawHours:24,days:90,budget:128,interval:0,fahrenheit:false,chart:'Area',rules:[],notifications:false}
export const formats=['JSON','CSV','HTML','PDF'] as const
export const reports=['Snapshot','Hardware','CPU','GPU','Memory','Storage','Battery','Network','Thermal','History','Alerts'] as const
export const request=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('read'),processes:z.boolean().optional(),range:range.optional()}),
  z.strictObject({type:z.literal('save'),prefs:preferences}),
  z.strictObject({type:z.enum(['clear','reset'])}),
  z.strictObject({type:z.literal('alert'),id:z.uuid(),action:z.enum(['Acknowledged','Dismissed','Snoozed'])}),
  z.strictObject({type:z.literal('report'),range,report:z.enum(reports),format:z.enum(formats),save:z.boolean()})
])
export type MonitorRequest=z.infer<typeof request>
export interface PhoneReading {device:string;name:string;at:number;info:Phone}
export interface MonitorState {
  device:string;at:number;mode:string;items:Metric[];tasks:Task[];prefs:Preferences;events:{message:string;at:number}[]
  alerts:Incident[];points:Point[];prior:Point[];phones:PhoneReading[];bytes:number;issue?:string;preview?:string
  sessions:{start:number;end:number;charging:boolean;first:number;last:number}[]
}
