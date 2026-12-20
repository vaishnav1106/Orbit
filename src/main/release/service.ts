import { app, dialog, shell, type BrowserWindow } from 'electron'
import { join, extname } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { z } from 'zod'
import type { DatabaseSync } from 'node:sqlite'
import { channels } from '../../shared/ipc'
import { tools,type ReleaseInfo,type ToolResult } from '../../shared/release'
import { register } from '../media/ipc'
import { checkUpdates } from './updates'
import { log } from './log'
import { snapshot,restoreClosed,verifyBackup } from './backups'

declare const __BUILD__: {commit:string;built:string}
const repo='https://github.com/vaishnav1106/Orbit'
export const portable=!!process.env.PORTABLE_EXECUTABLE_FILE
const filters=[{name:'ORBIT private snapshot',extensions:['sqlite']}]
function info():ReleaseInfo{
  return {...__BUILD__,version:app.getVersion(),channel:app.isPackaged?(app.getVersion().includes('-')?'Release candidate':'Release'):'Development',
    arch:process.arch,portable,packaged:app.isPackaged}
}
export async function selectBackup(){
  const result=await dialog.showOpenDialog({filters,properties:['openFile'],title:'Select your own trusted ORBIT snapshot'})
  const file=result.filePaths[0]
  if(!file)return
  if(extname(file).toLowerCase()!=='.sqlite'||file===join(app.getPath('userData'),'productivity.sqlite'))throw Error()
  verifyBackup(file)
  const decision=await dialog.showMessageBox({type:'warning',message:'Restore this trusted private backup and restart?',
    detail:'This replaces all current data, including permissions, registered destinations, global keys and enabled workflows. They can run on startup. Only restore your own trusted snapshot. ORBIT retains your old database in the profile folder.',
    buttons:['Cancel','Restore and restart'],defaultId:0,cancelId:0})
  if(decision.response===1)return file
}
export function restart(recovery=false){
  app.relaunch({...(portable?{execPath:process.env.PORTABLE_EXECUTABLE_FILE}:{}),args:[...process.argv.slice(1).filter(a=>a!=='--orbit-recovery'),...(recovery?['--orbit-recovery']:[])]})
  app.quit()
}
export function bindRelease(win:BrowserWindow,url:string,db:DatabaseSync,logs:string){
  let busy=false
  register(win,url)(channels.release,1,async(input):Promise<ToolResult>=>{
    const op=z.enum(tools).safeParse(input).data
    if(op==='info')return {message:'',info:info()}
    if(op==='renderError'){log('renderer','error');return {message:''}}
    if(!op||busy||!win.isFocused())return {message:'Bring ORBIT forward and finish any open dialog.'}
    busy=true
    try{
      if(op==='updates'){
        try{return await checkUpdates(app.getVersion())}
        catch(error){
          log('update','warn',error)
          return {message:'Update check failed. Check your connection and retry, or visit the releases page.'}
        }
      }
      if(op==='logs'||op==='notices'){
        const error=await shell.openPath(op==='logs'?logs:join(app.isPackaged?process.resourcesPath:app.getAppPath(),'THIRD_PARTY_NOTICES.md'))
        return {message:error?'Unable to open this item.':''}
      }
      if(op==='repository'||op==='issues'||op==='releases'){
        await shell.openExternal(repo+({repository:'',issues:'/issues/new',releases:'/releases'}[op]))
        return {message:''}
      }
      if(op==='diagnostics'){
        const {filePath}=await dialog.showSaveDialog(win,{defaultPath:'orbit-diagnostics.json',filters:[{name:'JSON',extensions:['json']}]})
        if(!filePath)return {message:'Cancelled.'}
        if(extname(filePath).toLowerCase()!=='.json')throw Error()
        await writeFile(filePath,JSON.stringify({...info(),os:process.platform,electron:process.versions.electron,schema:4},null,2),{flag:'wx'})
        return {message:'Exported build diagnostics.'}
      }
      if(op==='backup'){
        const {filePath}=await dialog.showSaveDialog(win,{defaultPath:'orbit-'+Date.now()+'.sqlite',filters})
        if(!filePath)return {message:'Cancelled.'}
        if(extname(filePath).toLowerCase()!=='.sqlite')throw Error()
        snapshot(db,filePath)
        verifyBackup(filePath)
        log('backup')
        return {message:'Private snapshot saved. Keep it secure.'}
      }
      if(op==='restore'){
        const file=await selectBackup()
        if(!file)return {message:'Cancelled.'}
        app.once('will-quit',()=>{
          try{restoreClosed(app.getPath('userData'),file);log('restore')}
          catch(error){log('restore','error',error);dialog.showErrorBox('Restore failed','Inspect the preserved database and backup before continuing.')}
        })
        restart()
        return {message:'Restarting…'}
      }
      if(op==='recover'||op==='restart'){
        if((await dialog.showMessageBox(win,{message:'Restart ORBIT now?',buttons:['Cancel','Restart'],defaultId:0,cancelId:0})).response===1)restart(op==='recover')
        return {message:''}
      }
      return {message:'Use the manual release page to check downloads.'}
    }catch(error){
      log(op==='restore'?'restore':op==='backup'?'backup':'update','warn',error)
      return {message:'Operation failed. Use a new filename for exports and a trusted, compatible schema 4 snapshot for restore.'}
    }finally{busy=false}
  })
}
