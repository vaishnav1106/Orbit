import { app, dialog, globalShortcut, Menu, nativeImage, screen, Tray, type BrowserWindow, type Event } from 'electron'
import { z } from 'zod'
import type { DatabaseSync } from 'node:sqlite'
import { DesktopKeys,fit,globalKeys,type DesktopCommand,type GlobalKeys,type WindowPreferences } from '../../shared/personal/desktop'
import type { Personal,PersonalEvent } from '../../shared/personal/schema'

const boundsSchema=z.strictObject({x:z.int(),y:z.int(),width:z.int().positive(),height:z.int().positive(),max:z.boolean()})
function trayImage(){
  const pixels=Buffer.alloc(32*32*4)
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const r=Math.hypot(x-15.5,y-15.5)
    if(r<5||Math.abs(r-12)<1.7||Math.hypot(x-25,y-7)<4)pixels.set([255,157,139,255],(y*32+x)*4)
  }
  return nativeImage.createFromBitmap(pixels,{width:32,height:32})
}
export function desktop(win:BrowserWindow,db:DatabaseSync,get:()=>Personal,emit:(event:PersonalEvent)=>void,recovery=false){
  const read=(key:string)=>{
    if(recovery)return undefined
    const row=db.prepare('SELECT body FROM personalization_device WHERE key=?').get(key)
    return row&&JSON.parse(String(row.body))
  }
  const put=(key:string,value:unknown)=>db.prepare('INSERT OR REPLACE INTO personalization_device VALUES(?,?)').run(key,JSON.stringify(value))
  let keys=globalKeys.safeParse(read('keys')).data??{assistant:'',talk:''}
  let tray:Tray|undefined,quitting=false,timeout:NodeJS.Timeout|undefined
  function reveal(){
    if(win.isMinimized())win.restore()
    win.show();win.focus()
  }
  function run(command:DesktopCommand,id?:string){
    reveal()
    emit({type:'command',command,id})
  }
  // Only track the release of an explicitly registered voice accelerator while ORBIT has focus.
  let held=''
  const shortcuts=new DesktopKeys(globalShortcut,command=>{
    if(command==='Voice'){
      if(held)return
      held=keys.talk
    }
    run(command)
  })
  win.on('blur',()=>{held=''})
  win.webContents.on('before-input-event',(_e,input)=>{
    if(held&&input.type==='keyUp'&&[held,'CONTROL','ALT'].includes(input.key.toUpperCase())){
      held=''
      emit({type:'command',command:'Release voice'})
    }
  })
  let conflicts=shortcuts.apply(keys)
  const installed=app.isPackaged&&!process.env.PORTABLE_EXECUTABLE_FILE
  const status=()=>({keys,conflicts,packaged:installed,login:installed&&app.getLoginItemSettings().openAtLogin,tray:!!tray})
  function menu(){
    if(!get().window.tray){tray?.destroy();tray=undefined;return}
    try{
      if(!tray){
        tray=new Tray(trayImage())
        tray.setToolTip('ORBIT Control Center')
        tray.on('click',reveal)
      }
      tray.setContextMenu(Menu.buildFromTemplate([
        {label:'Open ORBIT',click:reveal},{label:'Assistant',click:()=>run('Assistant')},
        {label:'Mini player',click:()=>run('Mini')},{label:'Start focus…',click:()=>run('Start focus')},
        {label:'Pause media…',click:()=>run('Pause media')},
        {label:'Workspace',submenu:get().profiles.list.map(w=>({label:w.name.replaceAll('&','&&'),type:'radio' as const,
          checked:w.id===get().profiles.active,click:()=>run('Profile',w.id)}))},
        {label:'Settings',click:()=>run('Settings')},{type:'separator'},{label:'Quit ORBIT',click:()=>app.quit()}
      ]))
    }catch{tray?.destroy();tray=undefined}
  }
  function constrain(){
    if(win.isDestroyed()||win.isMaximized()||win.isMinimized())return
    const b=win.getBounds()
    win.setBounds(fit(b,screen.getDisplayMatching(b).workArea))
  }
  function apply(previous?:WindowPreferences){
    const p=get().window
    if(!previous){
      const b=boundsSchema.safeParse(read('bounds')).data
      const base=win.getBounds()
      if(b) {
        const next={width:p.size?b.width:base.width,height:p.size?b.height:base.height,x:p.position?b.x:base.x,y:p.position?b.y:base.y}
        win.setBounds(fit(next,screen.getDisplayMatching(next).workArea))
        if(b.max&&p.maximize&&!p.compact)win.maximize()
      }
    }
    if(previous?.compact!==p.compact&&(previous||p.compact)){
      if(win.isMaximized())win.unmaximize()
      if(p.compact)win.setSize(760,600)
      else win.setSize(1280,800)
      constrain()
    }
    win.setAlwaysOnTop(p.pinned)
    try{win.setOpacity(p.opacity/100)}catch{ /* Some compositors do not support opacity. */ }
    menu()
  }
  function remember(){
    clearTimeout(timeout)
    if(win.isDestroyed())return
    try{put('bounds',{...win.getNormalBounds(),max:win.isMaximized()})}catch{ /* Keep window controls available. */ }
  }
  const later=()=>{clearTimeout(timeout);timeout=setTimeout(remember,400)}
  function minimize(){if(tray&&get().window.minimize)win.hide()}
  function close(e:Event){
    remember()
    if(!quitting&&tray&&get().window.close){e.preventDefault();win.hide()}
  }
  const quit=()=>{quitting=true}
  const resume=()=>{quitting=false}
  app.on('before-quit',quit)
  win.on('show',resume)
  win.on('close',close)
  win.on('minimize',minimize)
  win.on('resize',later)
  win.on('move',later)
  screen.on('display-removed',constrain)
  screen.on('display-metrics-changed',constrain)
  function dispose(){
    clearTimeout(timeout);shortcuts.close();tray?.destroy()
    screen.off('display-removed',constrain);screen.off('display-metrics-changed',constrain);app.off('before-quit',quit)
  }
  apply()
  return {apply,dispose,status,normal(){
    if(win.isMaximized())win.unmaximize()
    win.setSize(1280,800)
    win.center()
    constrain()
  },async register(value:GlobalKeys){
    if((value.assistant||value.talk)&&!await approve('Register these global shortcuts?',[
      value.assistant&&'Open Assistant · Ctrl+Alt+'+value.assistant,value.talk&&'Voice command · Ctrl+Alt+'+value.talk
    ].filter(Boolean).join('\n')))return
    held='';put('keys',value);keys=value;conflicts=shortcuts.apply(keys)
  },async login(enabled:boolean){
    if(!installed||process.platform!=='win32')throw Error()
    if(enabled&&!await approve('Launch ORBIT when you sign in to Windows?','This is optional and can be turned off here.'))return
    app.setLoginItemSettings({openAtLogin:enabled})
  }}
  async function approve(message:string,detail:string){
    return win.isFocused()&&(await dialog.showMessageBox(win,{message,detail,buttons:['Cancel','Enable'],cancelId:0,defaultId:0})).response===1
  }
}
