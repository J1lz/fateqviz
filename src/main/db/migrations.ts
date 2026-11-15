import type Database from 'better-sqlite3'
import { copyFileSync, mkdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

export type Migration = (db: Database) => void

// Append only. Index i is migration number i + 1; PRAGMA user_version holds the count applied.
export const MIGRATIONS: Migration[] = [
  (db) =>
    db.exec(`
    CREATE TABLE folders (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE sets (
      id INTEGER PRIMARY KEY,
      folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE cards (
      id INTEGER PRIMARY KEY,
      set_id INTEGER NOT NULL REFERENCES sets(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      term TEXT NOT NULL,
      definition TEXT NOT NULL,
      image_path TEXT,
      starred INTEGER NOT NULL DEFAULT 0 CHECK (starred IN (0, 1))
    );
    CREATE TABLE card_state (
      card_id INTEGER PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
      due INTEGER NOT NULL,
      stability REAL NOT NULL DEFAULT 0,
      difficulty REAL NOT NULL DEFAULT 0,
      reps INTEGER NOT NULL DEFAULT 0,
      lapses INTEGER NOT NULL DEFAULT 0,
      state INTEGER NOT NULL DEFAULT 0,
      last_review INTEGER
    );
    CREATE TABLE review_log (
      id INTEGER PRIMARY KEY,
      card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
      mode TEXT NOT NULL,
      rating INTEGER,
      correct INTEGER NOT NULL CHECK (correct IN (0, 1)),
      reviewed_at INTEGER NOT NULL
    );
    CREATE TABLE sessions (
      id INTEGER PRIMARY KEY,
      set_id INTEGER NOT NULL REFERENCES sets(id) ON DELETE CASCADE,
      mode TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      finished_at INTEGER,
      score REAL
    );
    CREATE TABLE settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE INDEX idx_cards_set_position ON cards(set_id, position);
    CREATE INDEX idx_sets_folder ON sets(folder_id);
  `)
]

// Applies pending migrations, each in its own transaction together with the user_version bump.
// An existing file (user_version > 0) is copied to <dir>/backups first. Returns the final version.
export function migrate(db: Database, migrations: Migration[] = MIGRATIONS): number {
  const current = db.pragma('user_version', { simple: true }) as number
  if (current > migrations.length) throw new Error(`Database version ${current} is newer than this app supports (${migrations.length})`)
  if (current === migrations.length) return current

  if (current > 0 && db.name && db.name !== ':memory:') {
    db.pragma('wal_checkpoint(TRUNCATE)') // fold the WAL into the main file so the copy is complete
    const dir = join(dirname(db.name), 'backups')
    mkdirSync(dir, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    copyFileSync(db.name, join(dir, `${basename(db.name)}.v${current}.${stamp}.bak`))
  }

  for (let v = current; v < migrations.length; v++) {
    // v is a loop integer, not user data: PRAGMA cannot take bound parameters.
    db.transaction(() => {
      migrations[v](db)
      db.pragma(`user_version = ${v + 1}`)
    })()
  }
  return migrations.length
}
