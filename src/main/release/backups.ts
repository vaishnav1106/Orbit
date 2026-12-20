import { DatabaseSync } from 'node:sqlite'
import { constants, copyFileSync, existsSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export function snapshot(db:DatabaseSync,target:string) {
  if(existsSync(target))throw Error('Choose a new filename.')
  db.prepare('VACUUM INTO ?').run(target)
}
export function verifyBackup(file:string) {
  if(!statSync(file).isFile()||!statSync(file).size)throw Error('Empty backup')
  const db=new DatabaseSync(file,{readOnly:true,allowExtension:false})
  try{
    db.exec('PRAGMA trusted_schema=OFF')
    const required=['records','focus','imported','recurrences','media_tracks','media_playlists','media_state','listening',
      'assistant_items','assistant_log','assistant_settings','assistant_messages','personalization','personalization_device']
    const objects=db.prepare("SELECT type,name FROM sqlite_schema WHERE type IN ('table','trigger','view')").all()
    if(db.prepare('PRAGMA user_version').get()?.user_version!==4 ||
      objects.length!==required.length || objects.some(o=>o.type!=='table'||!required.includes(String(o.name))) ||
      db.prepare('PRAGMA quick_check').get()?.quick_check!=='ok' ||
      !db.prepare('SELECT body FROM focus WHERE singleton=1').get() ||
      !db.prepare('SELECT body FROM personalization WHERE id=1').get())throw Error('Unsupported snapshot')
    db.prepare('SELECT id,kind,body,position,deleted FROM records LIMIT 1').get()
  }finally{db.close()}
}
// Run after closing every connection. Keep all originals, including journal sidecars.
export function restoreClosed(dir:string,source:string){
  const live=join(dir,'productivity.sqlite')
  const token=randomUUID()
  const stage=join(dir,'restore-'+token+'.sqlite')
  const previous=join(dir,'before-restore-'+token+'.sqlite')
  copyFileSync(source,stage,constants.COPYFILE_EXCL)
  verifyBackup(stage)
  const moved:string[]=[]
  try{
    for(const suffix of ['-shm','-wal','-journal','']){
      if(!existsSync(live+suffix))continue
      renameSync(live+suffix,previous+suffix)
      moved.push(suffix)
    }
    renameSync(stage,live)
  }catch(error){
    for(const suffix of moved.reverse())renameSync(previous+suffix,live+suffix)
    throw error
  }
  return previous
}
