import {DatabaseSync} from 'node:sqlite'
import {randomUUID,timingSafeEqual,X509Certificate} from 'node:crypto'
import {createIdentity,nonce,signer,type Label} from '../../../packages/sdk/node/keys'
import {grants,name,type Endpoint,type Invitation,type Permission,type Identity,type Capability} from '../../../packages/protocol'
import {defaults,peer,preferences,type Preferences,type Peer,type Pending} from '../../shared/connect'

export interface Vault {seal:(s:string)=>Buffer|Promise<Buffer>;open:(b:Buffer)=>string|Promise<string>}
const events=['invite','attempt','approved','cancelled','expired','denied','invalid','limit','connected','disconnected',
  'revoked','removed','permissions','permission request','command','completed','rejected','timeout','duplicate','started','stopped'] as const
type Event=typeof events[number]

export class Trust {
  readonly db:DatabaseSync
  private keys?:ReturnType<typeof signer>
  get local(){return this.keys!}
  settings:Preferences
  invite?:Invitation
  pending?:Pending
  private candidate?:{identity:Identity;capabilities:Capability[]}
  static async open(path:string,vault:Vault,label:Label,now=Date.now){
    const registry=new Trust(path,vault,now)
    try{
      const key=await registry.read('identity')??await registry.save('identity',createIdentity())
      registry.keys=signer(key,label)
      return registry
    }catch(error){registry.close();throw error}
  }
  private constructor(path:string,private vault:Vault,private now:()=>number){
    this.db=new DatabaseSync(path,{allowExtension:false})
    const db=this.db
    try{
      db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=1500; PRAGMA synchronous=FULL')
      const version=db.prepare('PRAGMA user_version').get()!.user_version
      if(version===0)db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE vault (id TEXT PRIMARY KEY, value BLOB NOT NULL) STRICT;
        CREATE TABLE peers (id TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;
        CREATE TABLE history (at INTEGER NOT NULL,event TEXT NOT NULL,device TEXT NOT NULL) STRICT;
        CREATE TABLE seen (sender TEXT NOT NULL, request TEXT NOT NULL, until INTEGER NOT NULL,PRIMARY KEY(sender,request)) STRICT;
        CREATE TABLE settings (id INTEGER PRIMARY KEY,body TEXT NOT NULL) STRICT;
        PRAGMA user_version=1; COMMIT;`)
      else if(version!==1)throw Error('Unsupported Connect schema')
      db.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=128; PRAGMA journal_size_limit=1048576')
      const row=db.prepare('SELECT body FROM settings WHERE id=1').get()
      this.settings=row?preferences.parse(JSON.parse(String(row.body))):{...defaults}
      this.prune()
    }catch(error){db.close();throw error}
  }
  private async read(id:string){
    const row=this.db.prepare('SELECT value FROM vault WHERE id=?').get(id)
    return row?JSON.parse(await this.vault.open(Buffer.from(row.value as Uint8Array))):undefined
  }
  private async save<T>(id:string,value:T):Promise<T>{
    const sealed=await this.vault.seal(JSON.stringify(value))
    this.db.prepare('INSERT INTO vault VALUES (?,?)').run(id,sealed)
    return value
  }
  async certificate():Promise<{cert:string;private:string;authority:string}>{
    const existing=await this.read('tls')
    if(existing){
      if(Date.parse(new X509Certificate(existing.cert).validTo)<=this.now())throw Error('Expired certificate')
      return existing
    }
    const {generate}=await import('selfsigned')
    // Per-device trust anchor. The issuer's signing key is discarded after issuing one leaf.
    const issuer=await generate([{name:'commonName',value:'ORBIT '+this.local.identity.id}],{
      keyType:'ec',curve:'P-256',algorithm:'sha256',notAfterDate:new Date(Date.now()+366*86400000),
      extensions:[{name:'basicConstraints',cA:true,critical:true},{name:'keyUsage',keyCertSign:true,critical:true}]
    })
    const pair=await generate([{name:'commonName',value:'orbit.local'}],{
      ca:{key:issuer.private,cert:issuer.cert},
      keyType:'ec',curve:'P-256',algorithm:'sha256',notAfterDate:new Date(Date.now()+365*86400000),
      extensions:[{name:'basicConstraints',cA:false,critical:true},{name:'keyUsage',digitalSignature:true},
        {name:'extKeyUsage',serverAuth:true},{name:'subjectAltName',altNames:[{type:2,value:'orbit.local'}]}]
    })
    return this.save('tls',{cert:pair.cert,private:pair.private,authority:issuer.cert})
  }
  configure(input:Preferences){
    const value=preferences.parse(input)
    this.db.prepare('INSERT OR REPLACE INTO settings VALUES(1,?)').run(JSON.stringify(value))
    this.settings=value
    this.prune()
  }
  private prune(){
    this.db.prepare('DELETE FROM history WHERE at<? OR rowid NOT IN (SELECT rowid FROM history ORDER BY rowid DESC LIMIT 300)').run(this.now()-this.settings.days*86400000)
  }
  record(event:Event,device=''){
    this.db.prepare('INSERT INTO history VALUES(?,?,?)').run(this.now(),event,device)
    this.prune()
  }
  clear(){this.db.exec('DELETE FROM history')}
  history(){
    this.prune()
    return this.db.prepare('SELECT * FROM history ORDER BY rowid DESC LIMIT 60').all()
      .map(row=>({at:Number(row.at),event:String(row.event),device:String(row.device)}))
  }
  list(){return this.db.prepare('SELECT body FROM peers ORDER BY rowid DESC').all().map(r=>peer.parse(JSON.parse(String(r.body))))}
  get(id:string){
    const row=this.db.prepare('SELECT body FROM peers WHERE id=?').get(id)
    if(row)return peer.parse(JSON.parse(String(row.body)))
  }
  private put(value:Peer){
    this.db.prepare('INSERT OR REPLACE INTO peers VALUES(?,?)').run(value.identity.id,JSON.stringify(peer.parse(value)))
    return value
  }
  create(endpoint:Endpoint){
    if(this.pending||this.invite)throw Error('Pairing in progress')
    this.record('invite')
    return this.invite={v:1,endpoint,token:nonce(),expires:this.now()+this.settings.lifetime*1000}
  }
  expire(){
    if((this.pending?.expires??this.invite?.expires??Infinity)<=this.now())this.cancel('expired')
  }
  cancel(reason:'cancelled'|'expired'='cancelled'){
    if(this.invite||this.pending)this.record(reason)
    this.pending=undefined
    this.candidate=undefined
    this.invite=undefined
  }
  // Called only once a fresh, socket-bound proof has been verified.
  request(token:string,identity:Identity,capabilities:Capability[],code:string){
    this.expire()
    this.record('attempt',identity.id)
    const invite=this.invite
    if(!invite||token.length!==invite.token.length||!timingSafeEqual(Buffer.from(token),Buffer.from(invite.token)))return
    this.invite=undefined
    const old=this.get(identity.id)
    if(identity.id===this.local.identity.id||old&&!old.revoked||!old&&this.list().length>=32)return
    this.candidate={identity,capabilities}
    return this.pending={id:randomUUID(),identity,code,expires:invite.expires}
  }
  approve(request:string,permissions:Permission[]){
    this.expire()
    if(!this.candidate||!this.pending||this.pending.id!==request)throw Error('No pending request')
    const {identity,capabilities}=this.candidate
    const approved=this.put({identity,capabilities,alias:identity.name,permissions:grants.parse(permissions),
      paired:this.now(),last:this.now(),revoked:false})
    this.pending=undefined
    this.candidate=undefined
    this.record('approved',identity.id)
    return approved
  }
  authorized(identity:Identity,permission?:Permission){
    const p=this.get(identity.id)
    return !!p&&!p.revoked&&p.identity.key===identity.key&&(!permission||p.permissions.includes(permission))
  }
  seen(identity:Identity,capabilities:Capability[]){
    if(!this.authorized(identity))throw Error('Untrusted device')
    return this.put({...this.get(identity.id)!,identity,capabilities,last:this.now()})
  }
  change(id:string,op:'rename'|'permissions'|'remove'|'revoke',value?:string|Permission[]){
    const p=this.get(id)
    if(!p)throw Error('Unknown device')
    if(op==='remove'){
      this.db.prepare('DELETE FROM peers WHERE id=?').run(id)
      this.record('removed',id)
      return
    }
    if(op==='rename')p.alias=name.parse(value)
    else{
      if(op==='revoke'){p.revoked=true;p.permissions=[]}
      else if(!p.revoked)p.permissions=grants.parse(value)
      this.record(op==='revoke'?'revoked':'permissions',id)
    }
    this.put(p)
  }
  claim(sender:string,request:string){
    this.db.prepare('DELETE FROM seen WHERE until<=?').run(this.now())
    return this.db.prepare('INSERT OR IGNORE INTO seen VALUES(?,?,?)').run(sender,request,this.now()+300000).changes===1
  }
  close(){this.cancel();this.db.close()}
}
