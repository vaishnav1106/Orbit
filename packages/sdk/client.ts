import {expand,type Packet} from '../protocol/monitor'
import {Conversation,discover,endpoint,fresh,type Capability,type Command,type Endpoint,type Frame,type Identity,type Telemetry} from '../protocol'
import {comparison,delay,proof,type Dial,type IdentityProvider,type State,type Transport} from '.'

export interface ClientEvents {
  state:(value:State)=>void
  compare:(code:string)=>void
  message:(frame:Frame)=>void
  stale?:()=>void
  timeout?:(requestId:string)=>void
  failure?:(cause:'unreachable'|'verification'|'declined'|'expired')=>void
}
export interface DeviceProvider {
  identity:Identity
  capabilities:()=>Capability[]
}

// A controller never owns a remote device's grants. No command queue survives reconnect.
export class Client {
  state:State='disconnected'
  private sample?:Telemetry
  private monitorPage?:Packet
  get latest(){return this.sample&&fresh(this.sample)?this.sample:undefined}
  private port?:Transport
  private exchange?:Conversation
  private retry?:ReturnType<typeof setTimeout>
  private heartbeat?:ReturnType<typeof setInterval>
  private timer?:ReturnType<typeof setTimeout>
  private generation=0
  private attempts=0
  private last=0
  private until=0
  private approved=false
  private subscription=0
  private destination?:Endpoint
  private challenge?:string
  private verified=false
  private pairingToken?:string
  private pairing=false
  private pending=new Map<string,ReturnType<typeof setTimeout>>()
  constructor(private keys:IdentityProvider,private dial:Dial,private nonce:()=>string,
    private events:ClientEvents,private capabilities:()=>Capability[]=()=>[],
    private options:{uuid?:()=>string;retry?:()=>boolean}={}){}
  private transition(state:State){this.state=state;this.events.state(state)}
  pair(text:string){
    this.close()
    this.transition('discovering')
    try{
      const invite=discover(text)
      this.destination=invite.endpoint
      this.approved=false
      void this.open(invite.token)
    }catch{this.transition('error')}
  }
  resume(target:Endpoint){
    this.close()
    this.destination=endpoint.parse(target)
    this.approved=true
    void this.open()
  }
  private async open(token?:string){
    const target=this.destination!
    const generation=++this.generation
    this.pairingToken=token
    this.pairing=!!token
    this.transition('connecting')
    this.timer=setTimeout(()=>this.lost(),12000)
    try{
      const port=await this.dial(target)
      if(generation!==this.generation){port.close();return}
      this.port=port
      this.exchange=new Conversation(this.keys.identity.id,target.server,Date.now,this.options.uuid)
      this.verified=false
      this.transition('authenticating')
      port.listen(raw=>{
        if(generation!==this.generation)return
        void this.receive(raw,generation).catch(()=>{if(generation===this.generation){this.events.failure?.('verification');this.close('error')}})
      },()=>{if(generation===this.generation)this.lost()})
      this.challenge=this.nonce()
      port.send(this.exchange.send(token?'hello':'reconnect',{versions:[1],identity:this.keys.identity,
        capabilities:this.capabilities(),nonce:this.challenge}))
    }catch(error){
      if(generation!==this.generation)return
      if(error instanceof Error&&error.message==='certificate'){
        this.events.failure?.('verification')
        return this.close('error')
      }
      this.events.failure?.('unreachable')
      this.lost()
    }
  }
  private async receive(raw:string,generation:number){
    const m=this.exchange!.receive(raw)
    this.last=Date.now()
    if(m.type==='revoked')return this.close('revoked')
    if(m.type==='disconnect')return this.close()
    if(m.type==='error'&&this.state!=='connected'){
      this.events.failure?.(m.payload.reason==='expired'?'expired':'declined')
      return this.close('unauthorized')
    }
    if(m.type==='negotiated'&&this.challenge){
      const token=this.pairingToken
      this.pairingToken=undefined
      const target=this.destination!
      const value={client:this.keys.identity.id,server:target.server,clientKey:this.keys.identity.key,
        serverKey:target.key,clientNonce:this.challenge,serverNonce:m.payload.nonce}
      this.challenge=undefined
      if(!await this.keys.verify(target.key,proof('host',value),m.payload.signature))throw Error()
      const signature=await this.keys.sign(proof(token?'pair':'resume',value))
      if(generation!==this.generation)return
      this.verified=true
      if(token){
        this.events.compare(comparison(value))
        this.port!.send(this.exchange!.send('pair.request',{token,signature}))
      }else this.port!.send(this.exchange!.send('authenticate',{signature}))
      return
    }
    if(!this.verified)throw Error()
    if(m.type==='pair.pending'&&this.pairing&&this.state==='authenticating'){
      clearTimeout(this.timer)
      this.timer=setTimeout(()=>this.close('unauthorized'),Math.min(305000,m.payload.expires-Date.now()))
    }else if(m.type==='session'&&this.state==='authenticating'){
      clearTimeout(this.timer)
      this.until=m.payload.until
      this.approved=true
      this.attempts=0
      this.heartbeat=setInterval(()=>{
        if(this.sample&&!fresh(this.sample)){this.sample=undefined;this.events.stale?.()}
        if(Date.now()-this.last>30000||Date.now()+12000>=this.until)return this.lost()
        try{this.port!.send(this.exchange!.send('heartbeat',{}))}catch{this.lost()}
      },10000)
      const prior=this.subscription
      this.subscription=0
      this.transition('connected')
      if(prior&&!this.subscription&&(this.state as State)==='connected')this.subscribe(prior)
    }else if(m.type!=='pair.approved'&&this.state!=='connected')throw Error()
    if(m.type==='error'&&m.payload.reason==='expired')return this.lost()
    if(m.type==='telemetry.snapshot'||m.type==='telemetry.update'){
      if(m.payload.device!==m.source)throw Error()
      if(!fresh(m.payload)){this.sample=undefined;this.events.stale?.();return}
      this.sample=m.payload
    }
    if(m.type==='permission.update'){
      this.sample=undefined
      this.subscription=0
    }
    if(m.type==='command.result'||m.type==='command.rejected'){
      clearTimeout(this.pending.get(m.requestId))
      this.pending.delete(m.requestId)
    }
    if((m.type==='monitor.snapshot'||m.type==='monitor.update'||m.type==='monitor.history')&&m.payload.device!==m.source)throw Error()
    if((m.type==='monitor.snapshot'||m.type==='monitor.update')&&m.payload.items.some(item=>item.device!==m.source))throw Error()
    if(m.type==='monitor.snapshot'||m.type==='monitor.update'){
      const data=expand(this.monitorPage,m.payload)
      this.monitorPage=data.denied?undefined:data
      return this.events.message({...m,payload:data})
    }
    if(m.type==='permission.update')this.monitorPage=undefined
    this.events.message(m)
  }
  monitor(filter?:import('../protocol/monitor').Subscription){
    const {wire,port}=this.connected()
    port.send(filter?wire.send('monitor.subscribe',filter):wire.send('monitor.cancel',{}))
  }
  history(range:import('../protocol/monitor').Range){
    const {wire,port}=this.connected()
    port.send(wire.send('monitor.range',range))
  }
  share(reading?:import('../protocol/monitor').Phone){
    const {wire,port}=this.connected()
    port.send(reading?wire.send('phone.update',reading):wire.send('phone.stop',{}))
  }
  private connected(){
    if(!this.exchange||!this.port||this.state!=='connected'||this.until<=Date.now())throw Error('Offline')
    return {wire:this.exchange,port:this.port}
  }
  subscribe(seconds=2){
    const {wire,port}=this.connected()
    port.send(seconds?wire.send('telemetry.subscribe',{seconds}):wire.send('telemetry.unsubscribe',{}))
    this.subscription=seconds
    this.sample=undefined
  }
  identify(){
    const {wire,port}=this.connected()
    port.send(wire.send('identify',{}))
  }
  requestPermissions(scopes:import('../protocol').Permission[]){
    const {wire,port}=this.connected()
    port.send(wire.send('permission.request',scopes))
  }
  discoverCapabilities(){
    const {wire,port}=this.connected()
    port.send(wire.send('capabilities.get',{}))
  }
  command(input:Command){
    const {wire,port}=this.connected()
    if(this.pending.size>=8)throw Error('Too many pending requests')
    const raw=wire.send('command.request',input)
    const id:string=JSON.parse(raw).requestId
    this.pending.set(id,setTimeout(()=>{this.pending.delete(id);this.events.timeout?.(id)},10000))
    port.send(raw)
    return id
  }
  private release(){
    this.generation++
    this.pairingToken=undefined
    this.pairing=false
    clearTimeout(this.timer)
    clearTimeout(this.retry)
    clearInterval(this.heartbeat)
    for(const timeout of this.pending.values())clearTimeout(timeout)
    this.pending.clear()
    this.sample=undefined
    this.monitorPage=undefined
    this.port?.close()
    this.port=undefined
    this.exchange=undefined
  }
  networkChanged(){
    if(this.state==='connected')this.lost()
  }
  private lost(){
    this.release()
    if(!this.approved||this.attempts>=6||this.options.retry?.()===false)return this.transition('offline')
    this.transition('reconnecting')
    this.retry=setTimeout(()=>void this.open(),delay(this.attempts++))
  }
  close(state:State='disconnected'){
    if(this.state==='connected')try{this.port?.send(this.exchange!.send('disconnect',{}))}catch{/* Already closed */}
    this.release()
    this.subscription=0
    this.attempts=0
    this.approved=false
    this.transition(state)
  }
}
