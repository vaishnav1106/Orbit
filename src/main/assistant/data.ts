import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { defaultRules, levels, permissions, type Permission, type PermissionRule } from '../../shared/assistant/actions'
import type { Entry } from '../../shared/assistant/api'

export function migrateAssistant(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE assistant_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL CHECK(json_valid(value))) STRICT;
    CREATE TABLE assistant_log (at INTEGER NOT NULL, action TEXT NOT NULL, origin TEXT NOT NULL, status TEXT NOT NULL) STRICT;
    CREATE TABLE assistant_messages (at INTEGER NOT NULL, role TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL) STRICT;
    CREATE TABLE assistant_items (kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL CHECK(json_valid(value)), PRIMARY KEY(kind,id)) STRICT;
    PRAGMA user_version=3;
  `)
}

export const rulesSchema = z.record(z.enum(Object.keys(permissions) as [Permission,...Permission[]]),z.enum(levels))
export class AssistantData {
  constructor(readonly db: DatabaseSync) {}
  read(key: string): unknown {
    const row = this.db.prepare('SELECT value FROM assistant_settings WHERE name=?').get(key)
    return row ? JSON.parse(String(row.value)) : undefined
  }
  save(key: string, value: unknown) {
    this.db.prepare('INSERT OR REPLACE INTO assistant_settings VALUES (?,?)').run(key,JSON.stringify(value))
  }
  rules(): PermissionRule { return rulesSchema.safeParse(this.read('rules')).data ?? defaultRules() }
  record(action: string, origin: string, status: string) {
    this.db.prepare('INSERT INTO assistant_log VALUES (?,?,?,?)').run(Date.now(),action,origin,status)
    this.db.exec('DELETE FROM assistant_log WHERE rowid NOT IN (SELECT rowid FROM assistant_log ORDER BY rowid DESC LIMIT 200)')
  }
  log() {
    return this.db.prepare('SELECT * FROM assistant_log ORDER BY rowid DESC LIMIT 50').all()
      .map((row): Entry => ({ at: Number(row.at), action: String(row.action), origin: String(row.origin), status: String(row.status) }))
  }
}
