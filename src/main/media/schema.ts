import type { DatabaseSync } from 'node:sqlite'

// Additive only. The caller owns BEGIN/COMMIT, including user_version.
export function migrateMedia(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE media_tracks (
      id TEXT PRIMARY KEY, path TEXT NOT NULL UNIQUE COLLATE NOCASE, metadata TEXT NOT NULL CHECK(json_valid(metadata)),
      favorite INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE media_playlists (id TEXT PRIMARY KEY, name TEXT NOT NULL, tracks TEXT NOT NULL CHECK(json_valid(tracks))) STRICT;
    CREATE TABLE media_state (key TEXT PRIMARY KEY, value TEXT NOT NULL CHECK(json_valid(value))) STRICT;
    CREATE TABLE listening (
      id TEXT PRIMARY KEY, start INTEGER NOT NULL, duration INTEGER NOT NULL, complete INTEGER NOT NULL,
      title TEXT NOT NULL, artist TEXT NOT NULL, album TEXT NOT NULL, source TEXT NOT NULL, track TEXT NOT NULL
    ) STRICT;
    CREATE INDEX listening_time ON listening(start DESC);
    PRAGMA user_version=2;
  `)
}
