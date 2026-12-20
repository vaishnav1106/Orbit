import initSqlJs from 'sql.js'
import wasm from 'sql.js/dist/sql-wasm.wasm?url'
import {WorkspaceEngine} from '../../../shared/workspace'
import type {NoteOutput} from '../../../shared/productivity'
import {flushNotes,notify,useBrowserStorage,useWorkspace} from '../store/tasks'

function openStore(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const r=indexedDB.open('orbit-mobile',1)
    r.onupgradeneeded=()=>r.result.createObjectStore('data')
    r.onerror=()=>reject(r.error)
    r.onsuccess=()=>resolve(r.result)
  })
}
function data(store:IDBDatabase,write?:Uint8Array){
  return new Promise<Uint8Array|undefined>((resolve,reject)=>{
    const tx=store.transaction('data',write?'readwrite':'readonly')
    const table=tx.objectStore('data')
    const request=write?table.put(write,'v1'):table.get('v1')
    tx.oncomplete=()=>resolve(write?undefined:request.result)
    tx.onabort=()=>reject(tx.error)
  })
}
export function download(file:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
async function output(note:NoteOutput){
  if(note.action==='copy')await navigator.clipboard.writeText(note.content)
  else download(new Blob([note.content],{type:'text/plain'}),(note.title.replace(/[^a-z0-9 -]/ig,'').slice(0,80)||'Note')+'.'+note.format)
  return true
}
export async function startBrowser(){
  if(!window.isSecureContext||!navigator.locks)throw Error('Use a secure HTTPS address in a current browser.')
  await new Promise<void>((resolve,reject)=>{
    void navigator.locks.request('orbit-single-writer',{ifAvailable:true},async lock=>{
      if(!lock)throw Error('Your ORBIT workspace is already open. Close the other tab first.')
      resolve()
      await new Promise<void>(release=>window.addEventListener('pagehide',()=>release(),{once:true}))
    }).catch(reject)
  })
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
  const [SQL,store]=await Promise.all([initSqlJs({locateFile:()=>wasm}),openStore()])
  const previous=await data(store)
  let db=new SQL.Database(previous)
  const engine=new WorkspaceEngine({
    exec(sql:string){db.run(sql)},
    prepare(sql:string){
      const rows=(args:(string|number)[])=>{
        const statement=db.prepare(sql)
        try{
          statement.bind(args)
          const result=[]
          while(statement.step())result.push(statement.getAsObject())
          return result
        }finally{statement.free()}
      }
      return {
        get:(...args:(string|number)[])=>rows(args)[0],
        all:(...args:(string|number)[])=>rows(args),
        run(...args:(string|number)[]){db.run(sql,args);return {changes:db.getRowsModified()}}
      }
    }
  })
  if(!previous){engine.initializeRecords();await data(store,db.export())}
  if(db.exec('PRAGMA quick_check')[0]?.values[0]?.[0]!=='ok'||db.exec('PRAGMA user_version')[0]?.values[0]?.[0]!==1)
    throw Error('Unable to verify your local workspace. The original data has been kept.')
  let saved=db.export(),tail=Promise.resolve()
  function serial<T>(job:()=>Promise<T>){
    const op=tail.then(job)
    tail=op.then(()=>{},()=>{})
    return op
  }
  async function persist(){
    try{
      const next=db.export()
      await data(store,next)
      saved=next
    }catch(error){
      db.close()
      db=new SQL.Database(saved)
      throw error
    }
  }
  useBrowserStorage({
    noteOutput:output,
    productivity:command=>serial(async()=>{
      const r=engine.execute(command)
      if(command.type!=='load'||command.legacy.length)await persist()
      return r
    })
  })
  const tick=()=>void serial(async()=>{
    const due=engine.tick()
    if(!due)return
    await persist()
    useWorkspace.setState(due.workspace)
    notify(due.notices.map(n=>n.title+' · '+n.body).join(' / '))
  }).catch(()=>useWorkspace.setState({error:'Unable to save changes. Check browser storage.'}))
  setInterval(tick,1000)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)void flushNotes();else tick()})
}
