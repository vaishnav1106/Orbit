import {z} from 'zod'
import {id,name,grants,capabilities,identity,type Permission,type Capability,type Identity,type Invitation} from '../../packages/protocol'
export const preferences=z.strictObject({
  port:z.int().min(1024).max(65535),seconds:z.int().min(2).max(60),limit:z.int().min(1).max(8),
  lifetime:z.int().min(30).max(300),days:z.int().min(1).max(30),notifications:z.boolean(),
  local:z.boolean(),privateNetwork:z.boolean(),qr:z.boolean()
})
export type Preferences=z.infer<typeof preferences>
export const defaults:Preferences={port:47832,seconds:2,limit:3,lifetime:120,days:7,notifications:true,local:false,privateNetwork:false,qr:true}
export const peer=z.strictObject({identity,capabilities,permissions:grants,alias:name,paired:z.int(),last:z.int(),revoked:z.boolean()})
export type Peer=z.infer<typeof peer>
export const operation=z.discriminatedUnion('type',[
  z.strictObject({type:z.enum(['status','stop','invite','cancel','clear'])}),
  z.strictObject({type:z.literal('start'),address:z.ipv4(),settings:preferences}),
  z.strictObject({type:z.literal('approve'),id,permissions:grants}),
  z.strictObject({type:z.literal('rename'),id,name}),
  z.strictObject({type:z.literal('permissions'),id,permissions:grants}),
  z.strictObject({type:z.enum(['disconnect','revoke','remove']),id})
])
export type Operation=z.infer<typeof operation>
export type Binding={address:string;kind:'loopback'|'local'|'private'}
export interface Pending {id:string;identity:Identity;code:string;expires:number}
export interface Status {
  features?:Capability[];identity?:Identity;addresses:Binding[];settings:Preferences;listening?:Binding
  devices:(Peer&{online:boolean;requested?:Permission[]})[];audit:{at:number;event:string;device:string}[]
  invite?:Invitation;pending?:Pending;clients:number;error?:string;enabled:boolean
}
