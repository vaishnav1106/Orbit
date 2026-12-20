import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const events = ['startup','shutdown','initialization','database','timer','native','assistant','automation','update','renderer','unhandled','restore','backup'] as const
type Event = typeof events[number]
type Level = 'info'|'warn'|'error'
const codes = ['ENOENT','EACCES','EPERM','ENOSPC','ERR_SQLITE_ERROR','ETIMEDOUT','ECONNRESET']
export function record(event: Event,level: Level,detail?:unknown) {
  const code=detail instanceof Error && 'code' in detail && typeof detail.code==='string' && codes.includes(detail.code) ? detail.code : undefined
  return JSON.stringify({time:new Date().toISOString(),level,event,code})+'\n'
}
let folder=''
const recent=new Map<Event,number>()
export function configureLogs(dir:string){ folder=dir }
export function log(event:Event,level:Level='info',error?:unknown){
  if(!folder || Date.now()-(recent.get(event)??0)<5000)return
  recent.set(event,Date.now())
  try{
    mkdirSync(folder,{recursive:true})
    const file=join(folder,'orbit.log')
    if(existsSync(file)&&statSync(file).size>=262144)renameSync(file,join(folder,'previous.log'))
    appendFileSync(file,record(event,level,error),{encoding:'utf8',mode:0o600})
  }catch{ /* Failure to write local diagnostics must never block shutdown. */ }
}
