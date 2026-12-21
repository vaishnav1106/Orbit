import {packet,status,validSession,type DeviceRequest,type DeviceStatus,type Packet} from '../../../shared/link'

type Offer=Extract<Packet,{kind:'file'}>
export interface View {
  phase:string;code:string;check:string;host:boolean;active:boolean
  remote?:DeviceStatus;incoming?:Offer;download?:File;pending?:DeviceRequest;message:string
}
export const idle:View={phase:'Disconnected',code:'',check:'',host:false,active:false,message:''}
const token='ORBIT1.'
async function encode(sdp:string){
  const compressed=new Blob([sdp]).stream().pipeThrough(new CompressionStream('gzip'))
  return token+btoa(String.fromCharCode(...new Uint8Array(await new Response(compressed).arrayBuffer())))
}
async function decode(value:string){
  if(!value.startsWith(token)||value.length>4096)throw Error()
  const bytes=Uint8Array.from(atob(value.slice(token.length)),c=>c.charCodeAt(0))
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  let sdp=''
  for(;;){
    const {value,done}=await stream.read()
    if(done)break
    if(sdp.length+value.length>12000){await stream.cancel();throw Error()}
    sdp+=new TextDecoder().decode(value)
  }
  if(!validSession(sdp))throw Error()
  return sdp
}

export class Peer {
  private connection=new RTCPeerConnection({iceServers:[]})
  private channel=this.connection.createDataChannel('orbit-v1',{negotiated:true,id:0,ordered:true})
  private state:View
  private timeout:number
  private polling?:number
  private approved=false
  private signaled=false
  private comparing=false
  private finished=false
  private sending=false
  private outgoing?:File
  private chunks:ArrayBuffer[]=[]
  private remaining=0
  private last=''
  private count=0
  private batch=0
  constructor(host:boolean,private update:(v:View)=>void,private read:()=>DeviceStatus,
    private apply:(op:DeviceRequest)=>Promise<boolean>){
    this.state={...idle,phase:'Preparing connection',host}
    this.update(this.state)
    this.timeout=window.setTimeout(()=>this.close('Pairing expired. Start again.'),180000)
    this.channel.binaryType='arraybuffer'
    this.channel.onopen=()=>this.compareWhenReady()
    this.channel.onmessage=e=>{try{this.receive(e.data)}catch{this.close('Invalid device message.')}}
    this.channel.onclose=()=>this.close('Device disconnected.')
    this.channel.onerror=()=>this.close('Device connection failed.')
    this.connection.onconnectionstatechange=()=>{
      if(['failed','disconnected'].includes(this.connection.connectionState))this.close('Connection lost. Pair again on the same network.')
    }
  }
  private patch(patch:Partial<View>){
    if(!this.finished)this.update(this.state={...this.state,...patch})
  }
  close(message=''){
    if(this.finished)return
    this.finished=true
    clearTimeout(this.timeout)
    clearInterval(this.polling)
    this.channel.close()
    this.connection.close()
    this.chunks=[]
    this.outgoing=undefined
    this.last=''
    this.update(this.state={...idle,message})
  }
  async start(invitation?:string){
    try{
      const pc=this.connection
      if(!this.state.host)await pc.setRemoteDescription({type:'offer',sdp:await decode(invitation??'')})
      await pc.setLocalDescription(this.state.host?await pc.createOffer():await pc.createAnswer())
      if(pc.iceGatheringState!=='complete')await new Promise<void>(done=>{
        const id=setTimeout(done,4200)
        pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(id);done()}}
      })
      const sdp=pc.localDescription!.sdp.split('\r\n').filter(line=>!line.startsWith('a=candidate:')||
        (line.split(' ')[2]?.toLowerCase()==='udp'&&line.includes(' typ host '))).join('\r\n')
      if(!validSession(sdp))throw Error()
      this.patch({phase:this.state.host?'Waiting for reply':'Return the reply',code:await encode(sdp)})
      if(!this.state.host){this.signaled=true;this.compareWhenReady()}
    }catch{this.close('Could not prepare a local connection. Check the code, network permissions and browser support.')}
  }
  async finish(reply:string){
    try{
      this.patch({phase:'Connecting',code:''})
      await this.connection.setRemoteDescription({type:'answer',sdp:await decode(reply)})
      this.signaled=true
      this.compareWhenReady()
    }catch{this.close('Invalid or expired reply. Create a new invitation.')}
  }
  // A data channel can open before the answer has been applied to the JS peer.
  private compareWhenReady(){
    if(!this.signaled||this.channel.readyState!=='open'||this.finished||this.comparing)return
    this.comparing=true
    void this.connected().catch(()=>this.close('Could not verify the connection.'))
  }
  private async connected(){
    const pc=this.connection
    const fingerprints=[pc.localDescription,pc.remoteDescription].map(d=>{
      const value=d?.sdp.match(/^a=fingerprint:sha-256 ((?:[\da-f]{2}:){31}[\da-f]{2})\s*$/im)?.[1]
      if(!value)throw Error('Missing session fingerprint')
      return value.toUpperCase()
    }).sort()
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprints.join('|')))
    const check=Array.from(new Uint8Array(digest).slice(0,4),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
    this.patch({phase:'Compare codes',check,code:''})
  }
  approve(){
    if(this.finished||!this.state.check||this.approved)return
    this.approved=true
    this.patch({phase:'Waiting for confirmation'})
    this.channel.send('ready')
    this.activate()
  }
  private otherReady=false
  private activate(){
    if(!this.approved||!this.otherReady||this.state.active)return
    clearTimeout(this.timeout)
    this.timeout=window.setTimeout(()=>this.close('Session ended after 30 minutes.'),1800000)
    this.patch({phase:'Connected',active:true})
    if(this.state.host){
      const sync=()=>{
        const next=status.safeParse(this.read()).data
        if(!next)return
        const text=JSON.stringify(next)
        if(text!==this.last){this.send(next);this.last=text}
      }
      sync()
      this.polling=window.setInterval(sync,2000)
    }
  }
  private send(data:Packet){
    if(!this.finished&&this.state.active&&this.channel.readyState==='open')this.channel.send(JSON.stringify(packet.parse(data)))
  }
  request(op:DeviceRequest){
    if(this.state.host)return
    this.send(op)
    this.patch({message:'Waiting for approval on the other device.'})
  }
  async respond(approve:boolean){
    const op=this.state.pending
    if(!op||!this.state.host||this.finished)return
    this.patch({pending:undefined})
    let ok=false
    if(approve)try{ok=await this.apply(op)}catch{ /* Leave the action unavailable. */ }
    this.send({kind:'result',message:approve?ok?'Approved':'Unavailable':'Declined'})
  }
  offer(file:File){
    const info=packet.safeParse({kind:'file',name:file.name,size:file.size}).data
    if(!info||this.outgoing)return this.patch({message:'Finish any pending transfer. Choose a supported file with a simple name up to 8 MiB.'})
    this.outgoing=file
    this.send(info)
    this.patch({message:'File offered. Waiting for acceptance.'})
  }
  accept(ok:boolean){
    const info=this.state.incoming
    if(!info||this.remaining)return
    if(ok)this.remaining=info.size
    else this.patch({incoming:undefined})
    this.patch({message:ok?'Receiving '+info.name:'Transfer declined.'})
    this.send({kind:ok?'accept':'decline'})
  }
  private async transfer(){
    const file=this.outgoing
    if(!file||this.sending)return
    this.sending=true
    const bytes=await file.arrayBuffer()
    for(let offset=0;offset<bytes.byteLength;offset+=16384){
      while(!this.finished&&this.channel.bufferedAmount>262144)await new Promise(r=>setTimeout(r,30))
      if(this.finished)return
      this.channel.send(bytes.slice(offset,offset+16384))
    }
    this.outgoing=undefined
    this.sending=false
    this.patch({message:'File sent.'})
  }
  private receive(data:unknown){
    if(this.finished)return
    if(data==='ready'&&!this.otherReady){this.otherReady=true;this.activate();return}
    if(!this.state.active)throw Error()
    if(data instanceof ArrayBuffer){
      if(!this.remaining||!data.byteLength||data.byteLength!==Math.min(this.remaining,16384))throw Error()
      this.remaining-=data.byteLength
      this.chunks.push(data)
      if(!this.remaining){
        const download=new File(this.chunks,this.state.incoming!.name,{type:'application/octet-stream'})
        this.chunks=[]
        this.patch({incoming:undefined,download,message:'File received. Save only if you trust the sender.'})
      }
      return
    }
    if(Date.now()-this.batch>10000){this.count=0;this.batch=Date.now()}
    if(typeof data!=='string'||data.length>10000||++this.count>30)throw Error()
    const msg=packet.parse(JSON.parse(data))
    switch(msg.kind){
      case 'status':if(!this.state.host)this.patch({remote:msg});break
      case 'result':this.patch({message:msg.message});break
      case 'file':if(!this.state.incoming)this.patch({incoming:msg,download:undefined});break
      case 'accept':if(this.outgoing){void this.transfer().catch(()=>this.close('Transfer interrupted.'))}break
      case 'decline':if(this.sending)break;this.outgoing=undefined;this.patch({message:'Transfer declined.'});break
      default:if(this.state.host&&!this.state.pending)this.patch({pending:msg})
    }
  }
}
