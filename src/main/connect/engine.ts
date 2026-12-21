import {incremental,type Packet} from '../../../packages/protocol/monitor'
import {timingSafeEqual} from 'node:crypto'
import {Conversation,decode,negotiate,rules,capabilities,result,telemetry,type Frame,type Kind,type Payload,
  type Identity,type Permission,type Reason,type Capability,type Output} from '../../../packages/protocol'
import {comparison,proof,type Challenge,type Target,type Transport} from '../../../packages/sdk'
import {nonce,verifySignature} from '../../../packages/sdk/node/keys'
import {Trust} from './trust'

export class Budget {
  private count=0
  private until=0
  constructor(private max:number,private interval=10000){}
  take(now=Date.now()){
    if(now>=this.until){this.count=0;this.until=now+this.interval}
    return ++this.count<=this.max
  }
}

export class Engine {
  readonly links=new Set<Link>()
  private attempts=new Budget(16,60000)
  constructor(readonly trust:Trust,readonly target:Target,readonly notify:(event:string)=>void=()=>{},readonly now=Date.now){}
  attach(port:Transport){
    if(this.links.size>=this.trust.settings.limit||!this.attempts.take(this.now())){
      this.trust.record('limit')
      port.close()
      return
    }
    const link=new Link(this,port)
    this.links.add(link)
    return link
  }
  tick(){
    this.trust.expire()
    for(const link of this.links)try{link.tick()}catch{link.end('failed')}
  }
  byToken(credential:string){
    if(!/^[a-zA-Z0-9_-]{43}$/.test(credential))return
    for(const link of this.links)if(link.active()&&timingSafeEqual(Buffer.from(credential),Buffer.from(link.credential)))return link
  }
  approve(id:string,grants:Permission[]){
    const link=[...this.links].find(l=>l.waiting===id)
    if(!link||link.closed)throw Error('Disconnected')
    this.trust.approve(id,grants)
    link.waiting=undefined
    link.send('pair.approved',link.scopes(grants))
    link.establish()
  }
  cancel(){
    this.trust.cancel()
    for(const link of this.links)if(link.waiting)link.end('declined')
  }
  change(id:string,op:'revoke'|'disconnect'|'remove'|'permissions',permissions?:Permission[]){
    if(op!=='disconnect')this.trust.change(id,op,permissions)
    for(const link of this.links)if(link.device?.id===id){
      if(op==='permissions'&&link.active())link.permissionsChanged()
      else link.end(op==='revoke'||op==='remove'?'revoked':'disconnected')
    }
  }
  stop(){
    this.cancel()
    for(const link of this.links)link.end('disconnected')
  }
  get watching(){return [...this.links].some(l=>(l.interval||l.filter)&&l.allowed('telemetry.read'))}
}

type Reply={status:'completed';value:Output}|{reason:Reason}
export class Link {
  private channel?:Conversation
  private challenge?:Challenge
  private claims:Capability[]=[]
  private deadline:number
  private last:number
  private next=0
  private phase:'hello'|'signing'|'proof'|'waiting'|'ready'='hello'
  private timer?:NodeJS.Timeout
  private abort?:AbortController
  private jobs=new Map<string,Reply>()
  private budget=new Budget(40)
  private commands=new Budget(10)
  private lastPersisted=0
  private apiSequence=0
  device?:Identity
  waiting?:string
  requested?:Permission[]
  filter?:import('../../../packages/protocol/monitor').Subscription
  private previous?:Packet
  private updateAt=0
  private readonly historyBudget=new Budget(5)
  private readonly streamBudget=new Budget(12)
  private readonly phoneBudget=new Budget(4)
  scopes(grants:Permission[]){
    return this.device?.appVersion==='2.0.0-alpha.3'?grants:grants.filter(g=>!['hardware.read','network.read','process.read','history.read','alerts.read','phone.share'].includes(g))
  }
  private update(request?:Frame){
    const api=this.engine.target.monitor
    if(!this.filter||!api)return
    this.updateAt=this.now+Math.max(this.trust.settings.seconds,this.filter.seconds)*1000
    // One synchronous response, one validated grant set. Never retain it across ticks.
    if(!this.active())return this.end('unauthorized')
    const grants=new Set(this.trust.get(this.device!.id)!.permissions)
    const data=api.page(this.trust.local.identity.id,this.filter,p=>grants.has(p))
    this.send(request?'monitor.snapshot':'monitor.update',request?data:incremental(this.previous,data),request)
    this.previous=data.denied?undefined:data
    if(data.denied)this.filter=undefined
  }
  private cancel(){
    this.filter=undefined
    this.previous=undefined
    if(this.device&&this.phase==='ready')this.engine.target.monitor?.phone(this.device)
  }
  interval=0
  closed=false
  credential=''
  constructor(private engine:Engine,private port:Transport){
    this.last=engine.now()
    this.deadline=this.last+12000
    port.listen(raw=>{try{this.receive(raw)}catch{this.end('invalid')}},()=>this.end('disconnected'))
  }
  get trust(){return this.engine.trust}
  get now(){return this.engine.now()}
  active(){
    return !this.closed&&this.phase==='ready'&&this.now<this.deadline&&this.now-this.last<35000&&!!this.device&&this.trust.authorized(this.device)
  }
  allowed(scope:Permission){return this.active()&&this.trust.authorized(this.device!,scope)}
  send<K extends Kind>(type:K,payload:Payload<K>,request?:Frame){
    if(!this.closed&&this.channel)try{this.port.send(this.channel.send(type,payload,request))}catch{this.end('failed')}
  }
  end(reason:Reason){
    if(this.closed)return
    this.cancel()
    if(this.device&&this.phase==='ready')this.engine.target.monitor?.presence?.(this.device,false)
    this.closed=true
    this.engine.links.delete(this)
    this.credential=''
    this.abort?.abort()
    clearTimeout(this.timer)
    if(this.channel)try{
      const final=reason==='revoked'?this.channel.send('revoked',{}):reason==='disconnected'?this.channel.send('disconnect',{}):this.channel.send('error',{reason})
      this.port.send(final)
    }catch{ /* Transport already down. */ }
    this.port.close()
    if(this.waiting&&this.trust.pending?.id===this.waiting)this.trust.cancel()
    if(this.phase==='ready'&&this.device&&this.trust.authorized(this.device))this.trust.seen(this.device,this.claims)
    this.trust.record(reason==='rate'?'limit':reason==='invalid'?'invalid':reason==='unauthorized'?'denied':reason==='expired'?'expired':'disconnected',this.device?.id)
    if(reason==='unauthorized'||reason==='rate')this.engine.notify('Connection rejected')
  }
  tick(){
    if(this.now>=this.deadline)return this.end('expired')
    if(this.phase==='waiting'&&this.trust.pending?.id!==this.waiting)return this.end('declined')
    if(this.phase!=='ready')return
    if(!this.active())return this.end('timeout')
    if(this.now-this.lastPersisted>30000){
      this.trust.seen(this.device!,this.claims)
      this.lastPersisted=this.now
    }
    if(this.filter&&this.now>=this.updateAt)this.update()
    if(this.interval&&this.next<=this.now&&this.allowed('telemetry.read')){
      this.send('telemetry.update',this.snapshot())
      this.next=this.now+this.interval
    }
  }
  permissionsChanged(){
    this.cancel()
    this.requested=undefined
    this.abort?.abort()
    this.jobs.clear()
    this.interval=0
    this.send('permission.update',this.scopes(this.trust.get(this.device!.id)!.permissions))
  }
  establish(){
    if(this.closed||!this.device||!this.trust.authorized(this.device))return this.end('unauthorized')
    for(const other of this.engine.links)if(other!==this&&other.device?.id===this.device.id&&other.active())other.end('disconnected')
    this.phase='ready'
    const peer=this.trust.seen(this.device,this.claims)
    this.credential=nonce()
    this.deadline=this.now+600000
    this.last=this.lastPersisted=this.now
    this.engine.target.monitor?.presence?.(this.device,true)
    this.trust.record('connected',this.device.id)
    this.send('session',{credential:this.credential,until:this.deadline,permissions:this.scopes(peer.permissions)})
    this.engine.notify('Trusted device connected')
  }
  private receive(raw:string){
    if(this.closed)return
    if(!this.budget.take(this.now))return this.end('rate')
    if(this.now>=this.deadline||this.phase==='ready'&&!this.active())return this.end('expired')
    const local=this.trust.local
    if(!this.channel)this.channel=new Conversation(local.identity.id,decode(raw,this.now).source,this.engine.now)
    const m=this.channel.receive(raw)
    this.last=this.now
    if(this.phase==='hello'&&(m.type==='hello'||m.type==='reconnect')){
      const d=m.payload.identity
      if(d.id!==m.source)return this.end('unauthorized')
      const version=negotiate(m.payload.versions)
      this.device=d
      this.claims=m.payload.capabilities
      const challenge=this.challenge={server:local.identity.id,client:d.id,serverKey:local.identity.key,clientKey:d.key,
        serverNonce:nonce(),clientNonce:m.payload.nonce}
      this.phase='signing'
      void local.sign(proof('host',challenge)).then(signature=>{
        this.phase='proof'
        this.send('negotiated',{version,signature,nonce:challenge.serverNonce},m)
      }).catch(()=>this.end('failed'))
      return
    }
    if(this.phase==='proof'&&this.challenge&&this.device&&(m.type==='pair.request'||m.type==='authenticate')){
      const value=this.challenge
      this.challenge=undefined
      if(!verifySignature(this.device.key,proof(m.type==='pair.request'?'pair':'resume',value),m.payload.signature))return this.end('unauthorized')
      if(m.type==='authenticate'){
        const p=this.trust.get(m.source)
        if(p?.revoked)return this.end('revoked')
        return this.establish()
      }
      const pending=this.trust.request(m.payload.token,this.device,this.claims,comparison(value))
      if(!pending)return this.end('unauthorized')
      this.waiting=pending.id
      this.deadline=pending.expires
      this.phase='waiting'
      this.send('pair.pending',{expires:this.deadline},m)
      this.engine.notify('Pairing approval requested')
      return
    }
    if(m.type==='disconnect')return this.end('disconnected')
    if(!this.active())return this.end('unauthorized')
    const reject=()=>this.send('error',{reason:'unauthorized'},m)
    switch(m.type){
      case 'heartbeat':this.send('pong',{},m);break
      case 'identify':
        if(!this.allowed('device.read'))return reject()
        this.send('device',{identity:local.identity,capabilities:this.capabilities()},m);break
      case 'capabilities.get':
        if(!this.allowed('device.read'))return reject()
        this.send('capabilities',this.capabilities(),m);break
      case 'permission.request':
        this.requested=m.payload
        this.trust.record('permission request',m.source)
        this.send('permission.update',this.scopes(this.trust.get(m.source)!.permissions),m);break
      case 'monitor.subscribe':
        if(!this.engine.target.monitor)return reject()
        if(!this.streamBudget.take(this.now))return this.end('rate')
        this.filter=m.payload
        this.update(m);break
      case 'monitor.cancel':this.filter=undefined;this.previous=undefined;break
      case 'monitor.range':
        if(!this.engine.target.monitor)return reject()
        if(!this.historyBudget.take(this.now))return this.end('rate')
        this.send('monitor.history',this.engine.target.monitor.history(local.identity.id,m.payload,p=>this.allowed(p)),m);break
      case 'phone.update':
        if(!this.device||!this.engine.target.monitor||!this.allowed('phone.share')||!['android','ios'].includes(this.device.platform))return reject()
        if(!this.phoneBudget.take(this.now))return this.end('rate')
        this.engine.target.monitor.phone(this.device,m.payload);break
      case 'phone.stop':if(this.device)this.engine.target.monitor?.phone(this.device);break
      case 'telemetry.subscribe':
        if(!this.allowed('telemetry.read'))return reject()
        this.interval=Math.max(this.trust.settings.seconds,m.payload.seconds)*1000
        this.next=this.now+this.interval
        this.send('telemetry.snapshot',this.snapshot(),m);break
      case 'telemetry.unsubscribe':this.interval=0;break
      case 'command.request':void this.dispatch(m,true).catch(()=>this.end('failed'));break
      default:this.end('invalid')
    }
  }
  capabilities(){return capabilities.parse(this.engine.target.capabilities())}
  snapshot(){
    // Keep strict Phase 9 decoders compatible. Only the Android alpha understands scoped readbacks.
    const android=(this.device?.platform==='android'||this.device?.platform==='ios')&&['2.0.0-alpha.2','2.0.0-alpha.3'].includes(this.device.appVersion)
    const levels=android?{audio:this.allowed('audio.control'),display:this.allowed('display.control')}:undefined
    const data=telemetry.parse(this.engine.target.snapshot(this.allowed('media.read'),levels))
    if(!this.allowed('network.read'))data.upBytesPerSecond=data.downBytesPerSecond=null
    return data
  }
  lookup(id:string){return this.jobs.get(id)}
  async dispatch(m:Extract<Frame,{type:'command.request'}>,ws:boolean):Promise<Reply>{
    const finish=(r:Reply)=>{
      if(!this.closed){
        this.trust.record('reason' in r?r.reason==='duplicate'?'duplicate':r.reason==='timeout'?'timeout':'rejected':'completed',m.source)
        if(ws){
          if('reason' in r)this.send('command.rejected',r,m)
          else this.send('command.result',r,m)
        }
      }
      return r
    }
    if(!this.active()||m.source!==this.device?.id||m.target!==this.trust.local.identity.id)return finish({reason:'unauthorized'})
    if(!ws){
      if(m.sequence<=this.apiSequence)return finish({reason:'duplicate'})
      this.apiSequence=m.sequence
    }
    this.trust.record('command',m.source)
    if(!this.commands.take(this.now))return finish({reason:'rate'})
    if(this.now>=m.expires)return finish({reason:'expired'})
    const [scope,required]=rules[m.payload.action]
    if(!this.allowed(scope))return finish({reason:'unauthorized'})
    if(!this.capabilities().some(c=>c.available&&c.id===required&&c.operations.includes(m.payload.action)))return finish({reason:'unsupported'})
    if(this.abort)return finish({reason:'busy'})
    if(!this.trust.claim(m.source,m.requestId))return finish({reason:'duplicate'})
    const abort=this.abort=new AbortController()
    if(ws)this.send('command.ack',{status:'accepted'},m)
    let reply:Reply={reason:'failed'}
    try{
      const limit=Math.min(6500,m.expires-this.now)
      if(limit<=0||abort.signal.aborted)return finish({reason:'expired'})
      const cancelled=new Promise<false>(resolve=>{
        abort.signal.addEventListener('abort',()=>resolve(false),{once:true})
        this.timer=setTimeout(()=>abort.abort(),limit)
      })
      const job=m.payload.action==='system.snapshot'?this.snapshot():this.engine.target.execute(m.payload,abort.signal)
      const value=await Promise.race([job,cancelled])
      if(!this.allowed(scope))reply={reason:'unauthorized'}
      else if(abort.signal.aborted||this.now>=m.expires)reply={reason:'timeout'}
      else if(value!==false)reply={status:'completed',value:result.parse(value)}
    }catch{ /* Return only the fixed failure vocabulary. */ }
    finally{clearTimeout(this.timer);this.abort=undefined}
    if(!this.closed&&this.allowed(scope)){
      if(this.jobs.size>=32)this.jobs.delete(this.jobs.keys().next().value!)
      this.jobs.set(m.requestId,reply)
    }
    return finish(reply)
  }
}
