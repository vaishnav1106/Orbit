import {app,dialog,Notification,powerMonitor,safeStorage,type BrowserWindow} from 'electron'
import {join} from 'node:path'
import {defaults,operation,type Status} from '../../shared/connect'
import {channels} from '../../shared/ipc'
import {register} from '../media/ipc'
import type {MediaSessions} from '../media/sessions'
import type {SystemMonitor} from '../system/monitor'
import {Trust} from './trust'
import {Engine} from './engine'
import {Listener,interfaces} from './network'
import {desktopTarget} from './target'

export function bindConnect(win:BrowserWindow,url:string,monitor:SystemMonitor,media:MediaSessions,hub:import('../../../packages/sdk').MonitorPort){
  let listener:Listener|undefined, warning:string|undefined, busy=false, notice=0, epoch=0
  let initializing:Promise<Listener>|undefined
  async function get(){
    if(listener)return listener
    if(process.platform!=='win32'||!await safeStorage.isAsyncEncryptionAvailable())throw Error('Unavailable')
    const trust=await Trust.open(join(app.getPath('userData'),'connect.sqlite'),{
      seal:s=>safeStorage.encryptStringAsync(s),open:async b=>(await safeStorage.decryptStringAsync(b)).result
    },{platform:'windows',type:'desktop',name:'ORBIT Desktop',appVersion:app.getVersion()})
    if(win.isDestroyed()){trust.close();throw Error('Closed')}
    const engine=new Engine(trust,{...desktopTarget(trust.local.identity.id,monitor,media),monitor:hub},event=>{
      if(!trust.settings.notifications||Date.now()-notice<3000)return
      notice=Date.now()
      try{if(Notification.isSupported())new Notification({title:'ORBIT Connect',body:event}).show()}catch{ /* Optional OS notification. */ }
    })
    return listener=new Listener(engine,()=>{warning='Network unavailable. Check your adapter and enable access again.'})
  }
  function status(error?:string):Status{
    if(!listener)return {addresses:[],devices:[],settings:defaults,clients:0,audit:[],enabled:false,error}
    const {engine,binding}=listener,{trust}=engine
    trust.expire()
    const online=new Set([...engine.links].filter(l=>l.active()).map(l=>l.device?.id))
    return {
      identity:trust.local.identity,addresses:interfaces(),settings:trust.settings,listening:binding,
      devices:trust.list().map(p=>({...p,online:online.has(p.identity.id),requested:[...engine.links].find(l=>l.active()&&l.device?.id===p.identity.id)?.requested})),audit:trust.history(),
      invite:trust.invite,pending:trust.pending,clients:online.size,enabled:!!binding,error:error??warning,
      features:engine.target.capabilities()
    }
  }
  async function confirm(message:string,detail:string){
    const current=epoch
    const answer=await dialog.showMessageBox(win,{type:'warning',title:'ORBIT Connect',message,detail,
      buttons:['Cancel','Confirm'],defaultId:0,cancelId:0,noLink:true})
    return current===epoch&&!win.isDestroyed()&&answer.response===1
  }
  register(win,url)(channels.connect,1,async input=>{
    const parsed=operation.safeParse(input)
    if(!parsed.success)throw Error('Invalid Connect request')
    const op=parsed.data
    try{await (initializing??=get())}catch{initializing=undefined;return status('Connect requires Windows secure storage and a readable local device registry.')}
    if(!listener||op.type==='status')return status()
    if(!win.isFocused()||busy)return status('Focus ORBIT and finish the current request first.')
    const server=listener,{engine}=server,{trust}=engine
    busy=true
    try{
      switch(op.type){
        case 'start':
          if(op.address!=='127.0.0.1'&&!await confirm('Allow access on this network?',
            op.address+' • TCP '+op.settings.port+'\nOnly use a trusted adapter. Other devices can reach the pairing service until you stop it.'))break
          await server.start(op.address,op.settings)
          warning=undefined
          break
        case 'stop':server.stop();break
        case 'invite':if(server.endpoint)trust.create(server.endpoint);break
        case 'cancel':engine.cancel();break
        case 'approve':{
          const request=trust.pending
          if(!request||request.id!==op.id)throw Error('Expired')
          if(await confirm('Trust '+request.identity.name+'?', 'Compare '+request.code+' on both screens.\nAllow '+(op.permissions.join(', ')||'no permissions')+'.'))
            engine.approve(op.id,op.permissions)
          else engine.cancel()
          break
        }
        case 'rename':trust.change(op.id,'rename',op.name);break
        case 'permissions':{
          const peer=trust.get(op.id)
          if(peer&&!peer.revoked&&(!op.permissions.some(p=>!peer.permissions.includes(p))||
            await confirm('Change access for '+peer.alias+'?', 'Allow '+op.permissions.join(', ')+'.')))
            engine.change(op.id,op.type,op.permissions)
          break
        }
        case 'clear':if(await confirm('Clear connection history?','This removes the local Connect audit history.'))trust.clear();break
        case 'remove':
          if(await confirm('Remove this device?', 'It will need to pair again.'))engine.change(op.id,op.type)
          break
        case 'revoke':case 'disconnect':engine.change(op.id,op.type);break
      }
      return status()
    }catch{
      return status(op.type==='start'?'Cannot start. Check the port, adapter, certificate and network settings.':'Unable to complete this request. Check the device or pairing status.')
    }finally{busy=false}
  })
  const sleep=()=>{
    epoch++
    if(listener?.binding||busy){
      warning='Access stopped for sleep or screen lock. Enable it again when ready.'
      listener?.stop()
    }
  }
  powerMonitor.on('suspend',sleep)
  powerMonitor.on('lock-screen',sleep)
  win.once('closed',()=>{
    epoch++
    powerMonitor.off('suspend',sleep)
    powerMonitor.off('lock-screen',sleep)
    try{listener?.stop()}finally{listener?.engine.trust.close();listener=undefined}
  })
  return ()=>!!listener?.binding&&listener.engine.watching
}
