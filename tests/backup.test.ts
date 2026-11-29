import Database from 'better-sqlite3'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createBackupZip,
  exportBackupData,
  inspectBackupZip,
  restoreBackupZip,
  validateBackupData
} from '../src/main/backup'
import { openDb, type Db } from '../src/main/db/connection'
import { createZip, readZip } from '../src/main/zip'

const tempDirs: string[] = []
const openDbs: Db[] = []

function makeTempDir(prefix = 'fateqviz-backup-test-'): string {
  const d = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(d)
  return d
}

function openTempDb(dir: string): Db {
  const db = openDb(dir)
  openDbs.push(db)
  return db
}

afterEach(() => {
  while (openDbs.length > 0) {
    const db = openDbs.pop()!
    if (db.open) db.close()
  }
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('PKZIP (src/main/zip.ts)', () => {
  it('round-trips ASCII, Cyrillic filenames, binary bytes, empty files, and deflated text', () => {
    const compressible = Buffer.from('Fateqviz flashcard line\n'.repeat(200), 'utf8')
    const binary = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0x7f, 0x42])
    const entries = [
      { name: 'data.json', data: compressible },
      { name: 'media/картинка-1.png', data: binary },
      { name: 'media/nested/empty.bin', data: Buffer.alloc(0) }
    ]

    const zip = createZip(entries)
    // Deflated zip should be significantly smaller than raw uncompressed payload
    expect(zip.length).toBeLessThan(compressible.length)

    const out = readZip(zip)
    expect(out).toHaveLength(3)
    expect(out[0].name).toBe('data.json')
    expect(out[0].data.equals(compressible)).toBe(true)
    expect(out[1].name).toBe('media/картинка-1.png')
    expect(out[1].data.equals(binary)).toBe(true)
    expect(out[2].name).toBe('media/nested/empty.bin')
    expect(out[2].data.length).toBe(0)
  })

  it('rejects bad CRC-32 checksum and truncated archives', () => {
    const zip = createZip([{ name: 'data.json', data: Buffer.from('{"hello":"world"}', 'utf8') }])
    expect(() => readZip(zip.subarray(0, 10))).toThrow(/Invalid ZIP archive/)
    expect(() => readZip(zip.subarray(0, zip.length - 5))).toThrow(/Invalid ZIP archive/)

    // Flip a bit inside the stored/compressed payload
    const corrupted = Buffer.from(zip)
    corrupted[30 + 'data.json'.length] ^= 0x01
    expect(() => readZip(corrupted)).toThrow(/Invalid ZIP archive/)
  })

  it('rejects path traversal, absolute paths, drive letters, null bytes, and duplicates', () => {
    for (const bad of ['../evil.txt', '..\\evil.txt', 'media/../evil.txt', '/etc/passwd', '\\win.ini', 'C:/evil.txt', 'C:\\evil.txt', 'a\0b.txt']) {
      expect(() => createZip([{ name: bad, data: Buffer.from('x') }]), bad).toThrow(/Invalid ZIP entry name/)
    }
    expect(() =>
      createZip([
        { name: 'data.json', data: Buffer.from('1') },
        { name: 'data.json', data: Buffer.from('2') }
      ])
    ).toThrow(/Duplicate ZIP entry/)

    // Tamper entry name inside a valid zip buffer to verify readZip also rejects traversal
    const zip = createZip([{ name: 'aaaa/bb.txt', data: Buffer.from('hello') }])
    const tampered = Buffer.from(zip)
    const idx1 = tampered.indexOf(Buffer.from('aaaa/bb.txt'))
    const idx2 = tampered.lastIndexOf(Buffer.from('aaaa/bb.txt'))
    // Replace with '../evil.txt' (same length 11)
    Buffer.from('../evil.txt').copy(tampered, idx1)
    Buffer.from('../evil.txt').copy(tampered, idx2)
    expect(() => readZip(tampered)).toThrow(/Invalid ZIP entry name/)
  })
})

describe('Full backup and restore (src/main/backup.ts)', () => {
  function seedAllSevenTables(db: Db, dataDir: string) {
    db.prepare('INSERT INTO folders (id, name, created_at) VALUES (?, ?, ?)').run(10, 'Работа 2026', 1700000001000)
    db.prepare('INSERT INTO folders (id, name, created_at) VALUES (?, ?, ?)').run(20, 'English', 1700000002000)

    db.prepare('INSERT INTO sets (id, folder_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      100,
      10,
      'Физика',
      'Законы сохранения',
      1700000003000,
      1700000004000
    )
    db.prepare('INSERT INTO sets (id, folder_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      101,
      null,
      'Unsorted deck',
      '',
      1700000005000,
      1700000006000
    )

    db.prepare('INSERT INTO cards (id, set_id, position, term, definition, image_path, starred) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      1000,
      100,
      0,
      'Импульс',
      'p = m * v',
      'sub/diagram.png',
      1
    )
    db.prepare('INSERT INTO cards (id, set_id, position, term, definition, image_path, starred) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      1001,
      100,
      1,
      'Энергия',
      'E = m * c^2',
      null,
      0
    )
    db.prepare('INSERT INTO cards (id, set_id, position, term, definition, image_path, starred) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      1002,
      101,
      0,
      'Hello',
      'Привет',
      'cover.bin',
      1
    )

    db.prepare(
      'INSERT INTO card_state (card_id, due, stability, difficulty, reps, lapses, state, last_review) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(1000, 1700100000000, 4.25, 5.1, 3, 1, 2, 1700050000000)
    db.prepare(
      'INSERT INTO card_state (card_id, due, stability, difficulty, reps, lapses, state, last_review) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(1002, 1700200000000, 0, 0, 0, 0, 0, null)

    db.prepare('INSERT INTO review_log (id, card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      500,
      1000,
      'learn',
      3,
      1,
      1700050000000
    )
    db.prepare('INSERT INTO review_log (id, card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      501,
      1001,
      'test',
      null,
      0,
      1700050100000
    )

    db.prepare('INSERT INTO sessions (id, set_id, mode, started_at, finished_at, score) VALUES (?, ?, ?, ?, ?, ?)').run(
      700,
      100,
      'test',
      1700049000000,
      1700050100000,
      0.75
    )
    db.prepare('INSERT INTO sessions (id, set_id, mode, started_at, finished_at, score) VALUES (?, ?, ?, ?, ?, ?)').run(
      701,
      101,
      'flashcards',
      1700060000000,
      null,
      null
    )

    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('lang', 'ru')
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('theme', 'paper')

    const mediaDir = join(dataDir, 'media')
    mkdirSync(join(mediaDir, 'sub'), { recursive: true })
    writeFileSync(join(mediaDir, 'cover.bin'), Buffer.from([0x01, 0x02, 0x03, 0xfe, 0xff]))
    writeFileSync(join(mediaDir, 'sub', 'diagram.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x42, 0x99]))
  }

  it('round-trips all 7 tables and media/ files byte-for-byte into a clean temp folder', () => {
    const srcDir = makeTempDir('fateqviz-src-')
    const srcDb = openTempDb(srcDir)
    seedAllSevenTables(srcDb, srcDir)

    const exportedAt = '2026-11-30T12:00:00.000Z'
    const beforeSnapshot = exportBackupData(srcDb, '0.0.1', exportedAt)
    const zipBuffer = createBackupZip(srcDb, srcDir, '0.0.1', exportedAt)

    const inspected = inspectBackupZip(zipBuffer)
    expect(inspected.summary).toEqual({
      folders: 2,
      sets: 2,
      cards: 3,
      mediaFiles: 2,
      exportedAt,
      schemaVersion: 1
    })

    // Restore into a completely fresh data directory
    const dstDir = makeTempDir('fateqviz-dst-')
    const dstDb = openTempDb(dstDir)
    const summary = restoreBackupZip(dstDb, dstDir, zipBuffer)

    expect(summary).toEqual({ folders: 2, sets: 2, cards: 3, mediaFiles: 2 })
    expect(exportBackupData(dstDb, '0.0.1', exportedAt)).toEqual(beforeSnapshot)

    expect(readFileSync(join(dstDir, 'media', 'cover.bin')).equals(readFileSync(join(srcDir, 'media', 'cover.bin')))).toBe(true)
    expect(
      readFileSync(join(dstDir, 'media', 'sub', 'diagram.png')).equals(readFileSync(join(srcDir, 'media', 'sub', 'diagram.png')))
    ).toBe(true)
  })

  it('succeeds when media/ is missing and removes stale media files on restore', () => {
    const srcDir = makeTempDir('fateqviz-nomedia-')
    const srcDb = openTempDb(srcDir)
    srcDb.prepare('INSERT INTO sets (id, folder_id, title, description, created_at, updated_at) VALUES (1, NULL, ?, ?, 1, 1)').run('Only text', '')
    const zipWithoutMedia = createBackupZip(srcDb, srcDir)

    const dstDir = makeTempDir('fateqviz-stale-')
    const dstDb = openTempDb(dstDir)
    mkdirSync(join(dstDir, 'media'), { recursive: true })
    writeFileSync(join(dstDir, 'media', 'stale.png'), Buffer.from('stale'))

    const res = restoreBackupZip(dstDb, dstDir, zipWithoutMedia)
    expect(res).toEqual({ folders: 0, sets: 1, cards: 0, mediaFiles: 0 })
    expect(existsSync(join(dstDir, 'media'))).toBe(false)
  })

  it('creates a usable pre-restore .bak copy in <dataDir>/backups/ when overwriting existing data', () => {
    const srcDir = makeTempDir('fateqviz-bk-src-')
    const srcDb = openTempDb(srcDir)
    srcDb.prepare('INSERT INTO sets (id, folder_id, title, description, created_at, updated_at) VALUES (1, NULL, ?, ?, 1, 1)').run('Restored set', '')
    const zipBuffer = createBackupZip(srcDb, srcDir)

    const dstDir = makeTempDir('fateqviz-bk-dst-')
    const dstDb = openTempDb(dstDir)
    dstDb.prepare('INSERT INTO sets (id, folder_id, title, description, created_at, updated_at) VALUES (1, NULL, ?, ?, 1, 1)').run('Original before restore', '')

    restoreBackupZip(dstDb, dstDir, zipBuffer)

    const backupsDir = join(dstDir, 'backups')
    const bakFiles = readdirSync(backupsDir)
    expect(bakFiles).toHaveLength(1)
    expect(bakFiles[0]).toMatch(/^fateqviz\.db\.pre-restore\..+\.bak$/)

    // Verify safety copy holds the original pre-restore database
    const copyPath = join(dstDir, 'check-bak.db')
    copyFileSync(join(backupsDir, bakFiles[0]), copyPath)
    const bakDb = new Database(copyPath)
    expect((bakDb.prepare('SELECT title FROM sets').get() as { title: string }).title).toBe('Original before restore')
    bakDb.close()

    // Live DB holds restored data
    expect((dstDb.prepare('SELECT title FROM sets').get() as { title: string }).title).toBe('Restored set')
  })

  it('rejects corrupt or invalid backups without modifying existing DB or media/', () => {
    const dstDir = makeTempDir('fateqviz-safe-')
    const dstDb = openTempDb(dstDir)
    dstDb.prepare('INSERT INTO sets (id, folder_id, title, description, created_at, updated_at) VALUES (1, NULL, ?, ?, 1, 1)').run('Keep me', '')
    mkdirSync(join(dstDir, 'media'), { recursive: true })
    writeFileSync(join(dstDir, 'media', 'keep.bin'), Buffer.from('intact'))

    const baseData = exportBackupData(dstDb, '0.0.1', '2026-11-30T00:00:00.000Z')
    const makeZipFrom = (obj: unknown) => createZip([{ name: 'data.json', data: Buffer.from(JSON.stringify(obj), 'utf8') }])

    // 1. Corrupt zip bytes
    expect(() => restoreBackupZip(dstDb, dstDir, Buffer.from('not a zip'))).toThrow(/Invalid ZIP/)
    // 2. Future schemaVersion
    expect(() => restoreBackupZip(dstDb, dstDir, makeZipFrom({ ...baseData, schemaVersion: 99 }))).toThrow(/newer/)
    // 3. Broken FK: card referencing missing set
    expect(() =>
      restoreBackupZip(
        dstDb,
        dstDir,
        makeZipFrom({
          ...baseData,
          data: {
            ...baseData.data,
            cards: [{ id: 1, set_id: 999, position: 0, term: 'a', definition: 'b', image_path: null, starred: 0 }]
          }
        })
      )
    ).toThrow(/references missing set/)
    // 4. Unknown top-level file in zip
    const extraFileZip = createZip([
      { name: 'data.json', data: Buffer.from(JSON.stringify(baseData), 'utf8') },
      { name: 'unexpected.txt', data: Buffer.from('nope') }
    ])
    expect(() => restoreBackupZip(dstDb, dstDir, extraFileZip)).toThrow(/Unexpected entry/)
    // 5. Invalid starred / correct value
    expect(() =>
      validateBackupData({
        ...baseData,
        data: {
          ...baseData.data,
          cards: [{ id: 1, set_id: 1, position: 0, term: 'a', definition: 'b', image_path: null, starred: 2 }]
        }
      })
    ).toThrow(/0 or 1/)

    // Existing DB and media remain 100% untouched, and no .bak was written for rejected restores
    expect((dstDb.prepare('SELECT title FROM sets').get() as { title: string }).title).toBe('Keep me')
    expect(readFileSync(join(dstDir, 'media', 'keep.bin'), 'utf8')).toBe('intact')
    expect(existsSync(join(dstDir, 'backups'))).toBe(false)
  })
})

describe('docs/FORMAT.md', () => {
  it('exists and documents backup zip, set JSON, media/, all 7 tables, with no em dashes or forbidden brand', () => {
    const docPath = resolve(__dirname, '..', 'docs', 'FORMAT.md')
    expect(existsSync(docPath)).toBe(true)
    const doc = readFileSync(docPath, 'utf8')
    for (const token of [
      'fateqviz-backup',
      'fateqviz-set',
      'data.json',
      'media/',
      'folders',
      'sets',
      'cards',
      'card_state',
      'review_log',
      'sessions',
      'settings'
    ]) {
      expect(doc, token).toContain(token)
    }
    expect(doc).not.toContain('\u2014')
    expect(doc.toLowerCase()).not.toContain('quiz' + 'let')
  })
})
