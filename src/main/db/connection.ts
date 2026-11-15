import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { migrate, MIGRATIONS, type Migration } from './migrations'

export type Db = Database
export const DB_FILE = 'fateqviz.db'

export function openDb(dir: string, migrations: Migration[] = MIGRATIONS): Db {
  mkdirSync(dir, { recursive: true })
  const db = new Database(join(dir, DB_FILE))
  try {
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON') // per connection, off by default in SQLite
    migrate(db, migrations)
    return db
  } catch (e) {
    db.close()
    throw e
  }
}

// The one connection of the running app, owned by the main process.
let current: Db | null = null
export function openAppDb(dir: string): Db {
  return (current ??= openDb(dir))
}
export function getDb(): Db {
  if (!current) throw new Error('Database is not open')
  return current
}
export function closeDb(): void {
  current?.close()
  current = null
}
