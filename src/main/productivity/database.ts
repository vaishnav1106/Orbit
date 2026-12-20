import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { WorkspaceEngine } from '../../shared/workspace'
import { defaults } from '../../shared/personal/schema'
import { migrateMedia } from '../media/schema'
import { migrateAssistant } from '../assistant/data'
import { snapshot } from '../release/backups'

export class ProductivityDatabase extends WorkspaceEngine<DatabaseSync> {
  constructor(path:string,clock=Date.now){
    super(new DatabaseSync(path),clock)
    try {
      this.db.exec('PRAGMA busy_timeout=3000; PRAGMA trusted_schema=OFF')
      const previous=Number(this.db.prepare('PRAGMA user_version').get()?.user_version)
      if(previous>0&&previous<4&&path!==':memory:')snapshot(this.db,path+'.v'+previous+'-'+randomUUID()+'.sqlite')
      this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL')
      this.transaction(() => {
        const version = this.db.prepare('PRAGMA user_version').get()!.user_version
        if (version === 0) {
          this.initializeRecords()
        } else if (version !== 1 && version !== 2 && version !== 3 && version !== 4) throw new Error('Unsupported ORBIT database version')
        if (version === 0 || version === 1) migrateMedia(this.db)
        if (Number(version) < 3) migrateAssistant(this.db)
        if (version !== 4) {
          this.db.exec(`CREATE TABLE personalization(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
            PRAGMA user_version=4`)
          this.db.prepare('INSERT INTO personalization VALUES (1,?)').run(JSON.stringify(defaults(version !== 0)))
        }
        this.db.exec('CREATE TABLE IF NOT EXISTS personalization_device(key TEXT PRIMARY KEY,body TEXT NOT NULL CHECK(json_valid(body))) STRICT')
        this.db.prepare('DELETE FROM records WHERE deleted > 0 AND deleted < ?').run(this.clock() - 86_400_000)
      })
    }catch(error){
      this.db.close()
      throw error
    }
  }

  close(){this.db.close()}
}
