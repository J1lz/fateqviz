import { randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { LIMITS, type BackupRestoreSummary, type BackupSummary } from '../shared/dbTypes'
import type { Db } from './db/connection'
import { MIGRATIONS } from './db/migrations'
import { createZip, normalizeZipPath, readZip, type ZipEntry } from './zip'

export class BackupValidationError extends Error {}

export interface BackupFolderRow {
  id: number
  name: string
  created_at: number
}

export interface BackupSetRow {
  id: number
  folder_id: number | null
  title: string
  description: string
  created_at: number
  updated_at: number
}

export interface BackupCardRow {
  id: number
  set_id: number
  position: number
  term: string
  definition: string
  image_path: string | null
  starred: 0 | 1
}

export interface BackupCardStateRow {
  card_id: number
  due: number
  stability: number
  difficulty: number
  reps: number
  lapses: number
  state: number
  last_review: number | null
}

export interface BackupReviewLogRow {
  id: number
  card_id: number
  mode: string
  rating: number | null
  correct: 0 | 1
  reviewed_at: number
}

export interface BackupSessionRow {
  id: number
  set_id: number
  mode: string
  started_at: number
  finished_at: number | null
  score: number | null
}

export interface BackupSettingRow {
  key: string
  value: string
}

export interface BackupTables {
  folders: BackupFolderRow[]
  sets: BackupSetRow[]
  cards: BackupCardRow[]
  card_state: BackupCardStateRow[]
  review_log: BackupReviewLogRow[]
  sessions: BackupSessionRow[]
  settings: BackupSettingRow[]
}

export interface BackupDataV1 {
  format: 'fateqviz-backup'
  formatVersion: 1
  schemaVersion: number
  appVersion: string
  exportedAt: string
  data: BackupTables
}

export interface MediaBackupEntry {
  relPath: string
  data: Buffer
}

export interface InspectedBackup {
  backup: BackupDataV1
  mediaEntries: MediaBackupEntry[]
  summary: BackupSummary
}

const MAX_SHORT_TEXT = 200
const MAX_MEDIA_PATH = 500
const MAX_SETTING_VALUE = 10_000
const RESERVED_WIN_SEGMENT = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i

function fail(msg: string): never {
  throw new BackupValidationError(msg)
}

function asObj(v: unknown, what: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(`${what} must be an object`)
  return v as Record<string, unknown>
}

function asArray(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) return fail(`${what} must be an array`)
  return v
}

function asPosInt(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v <= 0) return fail(`${what} must be a positive integer`)
  return v
}

function asNonNegInt(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) return fail(`${what} must be a non-negative integer`)
  return v
}

function asSafeInt(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v)) return fail(`${what} must be an integer`)
  return v
}

function asFiniteNumber(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fail(`${what} must be a finite number`)
  return v
}

function asBit(v: unknown, what: string): 0 | 1 {
  if (v !== 0 && v !== 1) return fail(`${what} must be 0 or 1`)
  return v
}

function asString(v: unknown, max: number, what: string, allowEmpty = false): string {
  if (typeof v !== 'string') return fail(`${what} must be a string`)
  if (!allowEmpty && v.trim().length === 0) return fail(`${what} must not be empty`)
  if (v.length > max) return fail(`${what} exceeds maximum length (${max})`)
  return v
}

function validateSafeRelPath(relPath: string, what: string): string {
  if (relPath.length > MAX_MEDIA_PATH) fail(`${what} path is too long`)
  const { name } = normalizeZipPath(relPath, false)
  for (const seg of name.split('/')) {
    if (/[<>:"/\\|?*\x00-\x1f\x7f]/.test(seg) || seg.endsWith('.') || seg.endsWith(' ') || RESERVED_WIN_SEGMENT.test(seg)) {
      fail(`${what} contains invalid path segment (${seg})`)
    }
  }
  return name
}

export function exportBackupData(
  db: Db,
  appVersion = '0.0.1',
  exportedAt: string = new Date().toISOString()
): BackupDataV1 {
  const schemaVersion = db.pragma('user_version', { simple: true }) as number
  const folders = db.prepare('SELECT id, name, created_at FROM folders ORDER BY id').all() as BackupFolderRow[]
  const sets = db
    .prepare('SELECT id, folder_id, title, description, created_at, updated_at FROM sets ORDER BY id')
    .all() as BackupSetRow[]
  const cards = db
    .prepare('SELECT id, set_id, position, term, definition, image_path, starred FROM cards ORDER BY id')
    .all() as BackupCardRow[]
  const card_state = db
    .prepare('SELECT card_id, due, stability, difficulty, reps, lapses, state, last_review FROM card_state ORDER BY card_id')
    .all() as BackupCardStateRow[]
  const review_log = db
    .prepare('SELECT id, card_id, mode, rating, correct, reviewed_at FROM review_log ORDER BY id')
    .all() as BackupReviewLogRow[]
  const sessions = db
    .prepare('SELECT id, set_id, mode, started_at, finished_at, score FROM sessions ORDER BY id')
    .all() as BackupSessionRow[]
  const settings = db.prepare('SELECT key, value FROM settings ORDER BY key').all() as BackupSettingRow[]

  return {
    format: 'fateqviz-backup',
    formatVersion: 1,
    schemaVersion,
    appVersion,
    exportedAt,
    data: { folders, sets, cards, card_state, review_log, sessions, settings }
  }
}

function collectMediaEntries(dataDir: string): ZipEntry[] {
  const mediaRoot = join(dataDir, 'media')
  if (!existsSync(mediaRoot)) return []
  const rootStat = lstatSync(mediaRoot)
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) return []

  const relPaths: string[] = []
  const walk = (dir: string, prefix: string): void => {
    const names = readdirSync(dir).sort()
    for (const name of names) {
      const full = join(dir, name)
      const st = lstatSync(full)
      if (st.isSymbolicLink()) continue
      const rel = prefix ? `${prefix}/${name}` : name
      if (st.isDirectory()) {
        walk(full, rel)
      } else if (st.isFile()) {
        relPaths.push(rel)
      }
    }
  }
  walk(mediaRoot, '')
  relPaths.sort()

  return relPaths.map((rel) => ({
    name: `media/${rel}`,
    data: readFileSync(join(mediaRoot, ...rel.split('/')))
  }))
}

export function createBackupPackage(
  db: Db,
  dataDir: string,
  appVersion = '0.0.1',
  exportedAt: string = new Date().toISOString()
): { buffer: Buffer; summary: BackupRestoreSummary } {
  const backup = exportBackupData(db, appVersion, exportedAt)
  const dataJson = Buffer.from(JSON.stringify(backup, null, 2) + '\n', 'utf8')
  const mediaEntries = collectMediaEntries(dataDir)
  const buffer = createZip([{ name: 'data.json', data: dataJson }, ...mediaEntries])
  return {
    buffer,
    summary: {
      folders: backup.data.folders.length,
      sets: backup.data.sets.length,
      cards: backup.data.cards.length,
      mediaFiles: mediaEntries.length
    }
  }
}

export function createBackupZip(
  db: Db,
  dataDir: string,
  appVersion = '0.0.1',
  exportedAt: string = new Date().toISOString()
): Buffer {
  return createBackupPackage(db, dataDir, appVersion, exportedAt).buffer
}

export function validateBackupData(raw: unknown, maxSchemaVersion: number = MIGRATIONS.length): BackupDataV1 {
  const root = asObj(raw, 'Backup data')
  if (root['format'] !== 'fateqviz-backup') {
    fail('Invalid backup format (expected fateqviz-backup)')
  }
  if (root['formatVersion'] !== 1) {
    fail('Unsupported backup formatVersion')
  }
  const schemaVersion = asPosInt(root['schemaVersion'], 'schemaVersion')
  if (schemaVersion > maxSchemaVersion) {
    fail(`Backup schemaVersion ${schemaVersion} is newer than this app supports (${maxSchemaVersion})`)
  }
  const appVersion = asString(root['appVersion'], MAX_SHORT_TEXT, 'appVersion')
  const exportedAt = asString(root['exportedAt'], MAX_SHORT_TEXT, 'exportedAt')
  const tables = asObj(root['data'], 'data')

  const folderIds = new Set<number>()
  const folders: BackupFolderRow[] = asArray(tables['folders'], 'data.folders').map((item, i) => {
    const o = asObj(item, `folders[${i}]`)
    const id = asPosInt(o['id'], `folders[${i}].id`)
    if (folderIds.has(id)) fail(`Duplicate folder id ${id}`)
    folderIds.add(id)
    return {
      id,
      name: asString(o['name'], LIMITS.folderName, `folders[${i}].name`),
      created_at: asSafeInt(o['created_at'], `folders[${i}].created_at`)
    }
  })

  const setIds = new Set<number>()
  const sets: BackupSetRow[] = asArray(tables['sets'], 'data.sets').map((item, i) => {
    const o = asObj(item, `sets[${i}]`)
    const id = asPosInt(o['id'], `sets[${i}].id`)
    if (setIds.has(id)) fail(`Duplicate set id ${id}`)
    setIds.add(id)
    const folder_id = o['folder_id'] === null ? null : asPosInt(o['folder_id'], `sets[${i}].folder_id`)
    if (folder_id !== null && !folderIds.has(folder_id)) {
      fail(`sets[${i}].folder_id references missing folder ${folder_id}`)
    }
    return {
      id,
      folder_id,
      title: asString(o['title'], LIMITS.title, `sets[${i}].title`),
      description: asString(o['description'], LIMITS.description, `sets[${i}].description`, true),
      created_at: asSafeInt(o['created_at'], `sets[${i}].created_at`),
      updated_at: asSafeInt(o['updated_at'], `sets[${i}].updated_at`)
    }
  })

  const cardIds = new Set<number>()
  const cards: BackupCardRow[] = asArray(tables['cards'], 'data.cards').map((item, i) => {
    const o = asObj(item, `cards[${i}]`)
    const id = asPosInt(o['id'], `cards[${i}].id`)
    if (cardIds.has(id)) fail(`Duplicate card id ${id}`)
    cardIds.add(id)
    const set_id = asPosInt(o['set_id'], `cards[${i}].set_id`)
    if (!setIds.has(set_id)) {
      fail(`cards[${i}].set_id references missing set ${set_id}`)
    }
    const image_path =
      o['image_path'] === null
        ? null
        : validateSafeRelPath(asString(o['image_path'], MAX_MEDIA_PATH, `cards[${i}].image_path`), `cards[${i}].image_path`)
    return {
      id,
      set_id,
      position: asNonNegInt(o['position'], `cards[${i}].position`),
      term: asString(o['term'], LIMITS.text, `cards[${i}].term`),
      definition: asString(o['definition'], LIMITS.text, `cards[${i}].definition`),
      image_path,
      starred: asBit(o['starred'], `cards[${i}].starred`)
    }
  })

  const stateCardIds = new Set<number>()
  const card_state: BackupCardStateRow[] = asArray(tables['card_state'], 'data.card_state').map((item, i) => {
    const o = asObj(item, `card_state[${i}]`)
    const card_id = asPosInt(o['card_id'], `card_state[${i}].card_id`)
    if (stateCardIds.has(card_id)) fail(`Duplicate card_state card_id ${card_id}`)
    if (!cardIds.has(card_id)) fail(`card_state[${i}].card_id references missing card ${card_id}`)
    stateCardIds.add(card_id)
    return {
      card_id,
      due: asSafeInt(o['due'], `card_state[${i}].due`),
      stability: asFiniteNumber(o['stability'], `card_state[${i}].stability`),
      difficulty: asFiniteNumber(o['difficulty'], `card_state[${i}].difficulty`),
      reps: asNonNegInt(o['reps'], `card_state[${i}].reps`),
      lapses: asNonNegInt(o['lapses'], `card_state[${i}].lapses`),
      state: asNonNegInt(o['state'], `card_state[${i}].state`),
      last_review: o['last_review'] === null ? null : asSafeInt(o['last_review'], `card_state[${i}].last_review`)
    }
  })

  const reviewIds = new Set<number>()
  const review_log: BackupReviewLogRow[] = asArray(tables['review_log'], 'data.review_log').map((item, i) => {
    const o = asObj(item, `review_log[${i}]`)
    const id = asPosInt(o['id'], `review_log[${i}].id`)
    if (reviewIds.has(id)) fail(`Duplicate review_log id ${id}`)
    reviewIds.add(id)
    const card_id = asPosInt(o['card_id'], `review_log[${i}].card_id`)
    if (!cardIds.has(card_id)) fail(`review_log[${i}].card_id references missing card ${card_id}`)
    return {
      id,
      card_id,
      mode: asString(o['mode'], MAX_SHORT_TEXT, `review_log[${i}].mode`),
      rating: o['rating'] === null ? null : asSafeInt(o['rating'], `review_log[${i}].rating`),
      correct: asBit(o['correct'], `review_log[${i}].correct`),
      reviewed_at: asSafeInt(o['reviewed_at'], `review_log[${i}].reviewed_at`)
    }
  })

  const sessionIds = new Set<number>()
  const sessions: BackupSessionRow[] = asArray(tables['sessions'], 'data.sessions').map((item, i) => {
    const o = asObj(item, `sessions[${i}]`)
    const id = asPosInt(o['id'], `sessions[${i}].id`)
    if (sessionIds.has(id)) fail(`Duplicate sessions id ${id}`)
    sessionIds.add(id)
    const set_id = asPosInt(o['set_id'], `sessions[${i}].set_id`)
    if (!setIds.has(set_id)) fail(`sessions[${i}].set_id references missing set ${set_id}`)
    return {
      id,
      set_id,
      mode: asString(o['mode'], MAX_SHORT_TEXT, `sessions[${i}].mode`),
      started_at: asSafeInt(o['started_at'], `sessions[${i}].started_at`),
      finished_at: o['finished_at'] === null ? null : asSafeInt(o['finished_at'], `sessions[${i}].finished_at`),
      score: o['score'] === null ? null : asFiniteNumber(o['score'], `sessions[${i}].score`)
    }
  })

  const settingKeys = new Set<string>()
  const settings: BackupSettingRow[] = asArray(tables['settings'], 'data.settings').map((item, i) => {
    const o = asObj(item, `settings[${i}]`)
    const key = asString(o['key'], MAX_SHORT_TEXT, `settings[${i}].key`)
    if (settingKeys.has(key)) fail(`Duplicate setting key ${key}`)
    settingKeys.add(key)
    return {
      key,
      value: asString(o['value'], MAX_SETTING_VALUE, `settings[${i}].value`, true)
    }
  })

  return {
    format: 'fateqviz-backup',
    formatVersion: 1,
    schemaVersion,
    appVersion,
    exportedAt,
    data: { folders, sets, cards, card_state, review_log, sessions, settings }
  }
}

export function inspectBackupZip(zipBuffer: Buffer, maxSchemaVersion: number = MIGRATIONS.length): InspectedBackup {
  const entries = readZip(zipBuffer)
  let dataJsonEntry: ZipEntry | null = null
  const mediaEntries: MediaBackupEntry[] = []

  for (const entry of entries) {
    if (entry.name === 'data.json') {
      dataJsonEntry = entry
      continue
    }
    if (!entry.name.startsWith('media/')) {
      fail(`Unexpected entry in backup archive: ${entry.name}`)
    }
    const relPath = validateSafeRelPath(entry.name.slice('media/'.length), `media entry ${entry.name}`)
    mediaEntries.push({ relPath, data: entry.data })
  }

  if (!dataJsonEntry) {
    return fail('Backup archive is missing data.json')
  }

  const rawText = dataJsonEntry.data.toString('utf8')
  const cleanText = rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText
  let parsed: unknown
  try {
    parsed = JSON.parse(cleanText)
  } catch {
    fail('Backup data.json contains invalid JSON')
  }

  const backup = validateBackupData(parsed, maxSchemaVersion)
  return {
    backup,
    mediaEntries,
    summary: {
      folders: backup.data.folders.length,
      sets: backup.data.sets.length,
      cards: backup.data.cards.length,
      mediaFiles: mediaEntries.length,
      exportedAt: backup.exportedAt,
      schemaVersion: backup.schemaVersion
    }
  }
}

function isInsideDir(baseDir: string, targetPath: string): boolean {
  const rel = relative(resolve(baseDir), resolve(targetPath))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function restoreMediaDir(dataDir: string, mediaEntries: readonly MediaBackupEntry[]): void {
  const mediaDir = join(dataDir, 'media')
  const suffix = randomBytes(6).toString('hex')
  const stageDir = join(dataDir, `.media-stage-${suffix}`)
  const oldDir = join(dataDir, `.media-old-${suffix}`)

  if (mediaEntries.length === 0) {
    if (existsSync(mediaDir)) {
      renameSync(mediaDir, oldDir)
      rmSync(oldDir, { recursive: true, force: true })
    }
    return
  }

  mkdirSync(stageDir, { recursive: true })
  try {
    for (const entry of mediaEntries) {
      const dest = join(stageDir, ...entry.relPath.split('/'))
      if (!isInsideDir(stageDir, dest)) {
        throw new BackupValidationError(`Unsafe media target path: ${entry.relPath}`)
      }
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, entry.data)
    }

    const hadOld = existsSync(mediaDir)
    if (hadOld) renameSync(mediaDir, oldDir)
    try {
      renameSync(stageDir, mediaDir)
    } catch (swapErr) {
      if (hadOld && existsSync(oldDir) && !existsSync(mediaDir)) {
        renameSync(oldDir, mediaDir)
      }
      throw swapErr
    }
    if (hadOld) rmSync(oldDir, { recursive: true, force: true })
  } catch (e) {
    if (existsSync(stageDir)) rmSync(stageDir, { recursive: true, force: true })
    throw e
  }
}

export function restoreBackupZip(db: Db, dataDir: string, zipBuffer: Buffer): BackupRestoreSummary {
  const { backup, mediaEntries } = inspectBackupZip(zipBuffer)

  // Save a pre-restore safety copy of the existing SQLite file inside <dataDir>/backups/.
  if (db.name && db.name !== ':memory:' && existsSync(db.name)) {
    db.pragma('wal_checkpoint(TRUNCATE)')
    const backupsDir = join(dataDir, 'backups')
    mkdirSync(backupsDir, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    copyFileSync(db.name, join(backupsDir, `${basename(db.name)}.pre-restore.${stamp}.bak`))
  }

  const { folders, sets, cards, card_state, review_log, sessions, settings } = backup.data

  db.transaction(() => {
    db.prepare('DELETE FROM review_log').run()
    db.prepare('DELETE FROM card_state').run()
    db.prepare('DELETE FROM sessions').run()
    db.prepare('DELETE FROM cards').run()
    db.prepare('DELETE FROM sets').run()
    db.prepare('DELETE FROM folders').run()
    db.prepare('DELETE FROM settings').run()

    const insFolder = db.prepare('INSERT INTO folders (id, name, created_at) VALUES (?, ?, ?)')
    for (const f of folders) insFolder.run(f.id, f.name, f.created_at)

    const insSet = db.prepare(
      'INSERT INTO sets (id, folder_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    for (const s of sets) insSet.run(s.id, s.folder_id, s.title, s.description, s.created_at, s.updated_at)

    const insCard = db.prepare(
      'INSERT INTO cards (id, set_id, position, term, definition, image_path, starred) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    for (const c of cards) insCard.run(c.id, c.set_id, c.position, c.term, c.definition, c.image_path, c.starred)

    const insState = db.prepare(
      'INSERT INTO card_state (card_id, due, stability, difficulty, reps, lapses, state, last_review) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    for (const st of card_state) {
      insState.run(st.card_id, st.due, st.stability, st.difficulty, st.reps, st.lapses, st.state, st.last_review)
    }

    const insReview = db.prepare(
      'INSERT INTO review_log (id, card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    for (const r of review_log) insReview.run(r.id, r.card_id, r.mode, r.rating, r.correct, r.reviewed_at)

    const insSession = db.prepare(
      'INSERT INTO sessions (id, set_id, mode, started_at, finished_at, score) VALUES (?, ?, ?, ?, ?, ?)'
    )
    for (const ses of sessions) {
      insSession.run(ses.id, ses.set_id, ses.mode, ses.started_at, ses.finished_at, ses.score)
    }

    const insSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
    for (const kv of settings) insSetting.run(kv.key, kv.value)
  })()

  restoreMediaDir(dataDir, mediaEntries)

  return {
    folders: folders.length,
    sets: sets.length,
    cards: cards.length,
    mediaFiles: mediaEntries.length
  }
}
