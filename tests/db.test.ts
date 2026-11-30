import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackupZip, inspectBackupZip, restoreBackupZip } from '../src/main/backup'
import { DB_FILE, openDb, type Db } from '../src/main/db/connection'
import { callDb, DB_METHODS } from '../src/main/db/handlers'
import { MIGRATIONS, migrate } from '../src/main/db/migrations'
import * as repo from '../src/main/db/repo'
import { LIMITS } from '../src/shared/dbTypes'

// Real better-sqlite3, real files in a temp folder. Never the user's data folder.
let dir: string
let db: Db
const open = (m = MIGRATIONS) => (db = openDb(dir, m))
const set = (title = 'S', n = 0) => repo.createSet(db, { title, cards: Array.from({ length: n }, (_, i) => ({ term: `t${i}`, definition: `d${i}` })) })
const positions = (setId: number) => repo.listCards(db, setId).map((c) => c.position)
const call = (m: string, ...a: unknown[]) => callDb(() => db, m, a)
const version = () => db.pragma('user_version', { simple: true })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fateqviz-test-'))
})
afterEach(() => {
  if (db?.open) db.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('migrations', () => {
  it('fresh db gets all 7 tables, indexes, WAL and foreign keys', () => {
    open()
    const names = (type: string) => (db.prepare('SELECT name FROM sqlite_master WHERE type = ? AND name NOT LIKE ?').all(type, 'sqlite_%') as { name: string }[]).map((r) => r.name).sort()
    expect(names('table')).toEqual(['card_state', 'cards', 'folders', 'review_log', 'sessions', 'sets', 'settings'])
    expect(names('index')).toEqual(expect.arrayContaining(['idx_cards_set_position', 'idx_sets_folder']))
    expect(version()).toBe(MIGRATIONS.length)
    expect(db.pragma('journal_mode', { simple: true })).toBe('wal')
    expect(db.pragma('foreign_keys', { simple: true })).toBe(1)
  })

  it('is idempotent: reopening changes nothing and makes no backup', () => {
    open()
    set('keep')
    db.close()
    open()
    expect(version()).toBe(MIGRATIONS.length)
    expect(repo.listSets(db)).toHaveLength(1)
    expect(existsSync(join(dir, 'backups'))).toBe(false)
  })

  it('applies an extra migration on an existing db and backs the file up first', () => {
    open()
    set('before')
    db.close()
    const extra = [...MIGRATIONS, (d: Db) => d.exec('CREATE TABLE extra (x INTEGER)')]
    open(extra)
    expect(version()).toBe(2)
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'extra'").get()).toBeDefined()
    const backups = readdirSync(join(dir, 'backups'))
    expect(backups).toHaveLength(1)
    expect(backups[0]).toMatch(/^fateqviz\.db\.v1\..+\.bak$/)
    // the backup is a usable db at the old version with the old data
    const copy = join(dir, 'restored.db')
    copyFileSync(join(dir, 'backups', backups[0]), copy)
    const old = new Database(copy)
    expect(old.pragma('user_version', { simple: true })).toBe(1)
    expect((old.prepare('SELECT title FROM sets').get() as { title: string }).title).toBe('before')
    old.close()
  })

  it('a failing migration rolls back completely and keeps the old version and data', () => {
    open()
    set('safe')
    db.close()
    const failing = [
      ...MIGRATIONS,
      (d: Db) => {
        d.exec('CREATE TABLE half_done (x INTEGER)')
        throw new Error('boom')
      }
    ]
    expect(() => open(failing)).toThrow('boom')
    open() // the original app version still opens it
    expect(version()).toBe(1)
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'half_done'").get()).toBeUndefined()
    expect(repo.listSets(db).map((s) => s.title)).toEqual(['safe'])
  })

  it('refuses a db written by a newer app', () => {
    open()
    expect(() => migrate(db, [])).toThrow(/newer/)
  })
})

describe('foreign keys and cascades', () => {
  beforeEach(() => open())

  it('rejects a card for a missing set', () => {
    expect(() => db.prepare('INSERT INTO cards (set_id, position, term, definition) VALUES (999, 0, ?, ?)').run('a', 'b')).toThrow(/FOREIGN KEY/)
  })

  it('deleting a set cascades to cards, card_state, review_log and sessions', () => {
    const s = set('S', 2)
    const [c] = repo.listCards(db, s.id)
    db.prepare('INSERT INTO card_state (card_id, due) VALUES (?, 1)').run(c.id)
    db.prepare('INSERT INTO review_log (card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, 3, 1, 1)').run(c.id, 'flashcards')
    db.prepare('INSERT INTO sessions (set_id, mode, started_at) VALUES (?, ?, 1)').run(s.id, 'flashcards')
    repo.deleteSet(db, s.id)
    for (const t of ['cards', 'card_state', 'review_log', 'sessions']) expect((db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n, t).toBe(0)
  })

  it('deleting a folder keeps its sets and clears folder_id', () => {
    const f = repo.createFolder(db, 'F')
    const s = set('in folder', 1)
    repo.moveSet(db, s.id, f.id)
    expect(repo.getSet(db, s.id).folder_id).toBe(f.id)
    repo.deleteFolder(db, f.id)
    const after = repo.getSet(db, s.id)
    expect(after.folder_id).toBeNull()
    expect(after.card_count).toBe(1)
    expect(repo.listFolders(db)).toEqual([])
  })
})

describe('cards', () => {
  beforeEach(() => open())

  it('add appends with contiguous positions', () => {
    const s = set('S', 3)
    repo.addCard(db, s.id, { term: 'x', definition: 'y' })
    expect(positions(s.id)).toEqual([0, 1, 2, 3])
    expect(repo.getSet(db, s.id).card_count).toBe(4)
  })

  it('update changes text and keeps position', () => {
    const s = set('S', 2)
    const c = repo.listCards(db, s.id)[1]
    const u = repo.updateCard(db, c.id, { term: 'new', definition: 'def' })
    expect([u.term, u.definition, u.position]).toEqual(['new', 'def', 1])
  })

  it('delete closes the gap', () => {
    const s = set('S', 4)
    const mid = repo.listCards(db, s.id)[1]
    repo.deleteCard(db, mid.id)
    expect(positions(s.id)).toEqual([0, 1, 2])
    expect(repo.listCards(db, s.id).map((c) => c.term)).toEqual(['t0', 't2', 't3'])
  })

  it('reorder and move keep positions contiguous', () => {
    const s = set('S', 3)
    const ids = repo.listCards(db, s.id).map((c) => c.id)
    repo.reorderCards(db, s.id, [ids[2], ids[0], ids[1]])
    expect(repo.listCards(db, s.id).map((c) => c.id)).toEqual([ids[2], ids[0], ids[1]])
    expect(positions(s.id)).toEqual([0, 1, 2])
    repo.moveCard(db, ids[1], 'up')
    expect(repo.listCards(db, s.id).map((c) => c.id)).toEqual([ids[2], ids[1], ids[0]])
    repo.moveCard(db, ids[2], 'up') // already first: no change
    expect(positions(s.id)).toEqual([0, 1, 2])
  })

  it('reorder rejects a partial, duplicated or foreign id list and changes nothing', () => {
    const s = set('S', 2)
    const other = set('O', 1)
    const ids = repo.listCards(db, s.id).map((c) => c.id)
    for (const bad of [[ids[0]], [ids[0], ids[0]], [ids[0], repo.listCards(db, other.id)[0].id]]) expect(() => repo.reorderCards(db, s.id, bad)).toThrow()
    expect(repo.listCards(db, s.id).map((c) => c.id)).toEqual(ids)
  })

  it('star toggles on and off', () => {
    const s = set('S', 1)
    const c = repo.listCards(db, s.id)[0]
    expect(c.starred).toBe(0)
    expect(repo.toggleStar(db, c.id).starred).toBe(1)
    expect(repo.toggleStar(db, c.id).starred).toBe(0)
  })
})

describe('persistence', () => {
  it('data survives closing and reopening the file', () => {
    open()
    const s = set('persist', 3)
    repo.toggleStar(db, repo.listCards(db, s.id)[0].id)
    db.close()
    open()
    const [row] = repo.listSets(db)
    expect([row.title, row.card_count]).toEqual(['persist', 3])
    expect(repo.listCards(db, row.id)[0].starred).toBe(1)
    expect(existsSync(join(dir, DB_FILE))).toBe(true)
  })
})

describe('SQL injection strings are stored as plain text', () => {
  const evil = ["'; DROP TABLE sets; --", '" OR 1=1 --', "Robert'); DELETE FROM cards;--", '%_\\']
  it('through the repository and the IPC handlers', () => {
    open()
    for (const e of evil) {
      const r = call('createSet', { title: e, description: e, cards: [{ term: e, definition: e }] })
      expect(r.ok).toBe(true)
    }
    const sets = repo.listSets(db)
    expect(sets.map((s) => s.title).sort()).toEqual([...evil].sort())
    expect(sets.every((s) => s.card_count === 1)).toBe(true)
    expect(repo.listCards(db, sets.find((s) => s.title === evil[0])!.id)[0].term).toBe(evil[0])
    expect((db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'sets'").get() as { n: number }).n).toBe(1)
  })
})

describe('IPC validators (callDb)', () => {
  beforeEach(() => open())
  const err = (m: string, ...a: unknown[]) => {
    const r = call(m, ...a)
    expect(r.ok, `${m} ${JSON.stringify(a)}`).toBe(false)
    return (r as { error: string }).error
  }

  it('exposes exactly the 27 named methods', () => {
    expect(DB_METHODS).toHaveLength(27)
    expect(err('constructor')).toBe('Unknown method')
    expect(err('__proto__')).toBe('Unknown method')
    expect(err('prepare', 'DROP TABLE sets')).toBe('Unknown method')
  })

  it('ids must be positive integers', () => {
    for (const id of [0, -1, 1.5, '1', null, undefined, NaN, Infinity, {}, [1]]) err('getSet', id)
    err('deleteCard', '1; DROP TABLE cards')
  })

  it('strings are trimmed, non-empty and length limited', () => {
    expect(call('createFolder', '  trimmed  ')).toMatchObject({ ok: true, data: { name: 'trimmed' } })
    err('createFolder', '   ')
    err('createFolder', 5)
    err('createFolder', 'x'.repeat(LIMITS.folderName + 1))
    expect(call('createFolder', 'x'.repeat(LIMITS.folderName)).ok).toBe(true)
    err('createSet', { title: '' })
    err('createSet', { title: 'x'.repeat(LIMITS.title + 1) })
    err('createSet', { title: 'ok', description: 'x'.repeat(LIMITS.description + 1) })
    err('createSet', { title: 'ok', cards: [{ term: 'x'.repeat(LIMITS.text + 1), definition: 'd' }] })
    err('createSet', { title: 'ok', cards: [{ term: 'a', definition: ' ' }] })
    err('createSet', 'not an object')
    expect(call('createSet', { title: 'x'.repeat(LIMITS.title), cards: [{ term: 'x'.repeat(LIMITS.text), definition: 'd' }] }).ok).toBe(true)
  })

  it('a rejected createSet writes nothing (no half-created set)', () => {
    err('createSet', { title: 'ok', cards: [{ term: 'a', definition: 'b' }, { term: '', definition: 'b' }] })
    expect(repo.listSets(db)).toEqual([])
  })

  it('createSet accepts optional starred 0 | 1 and rejects invalid starred values', () => {
    err('createSet', { title: 'bad', cards: [{ term: 'a', definition: 'b', starred: 2 }] })
    err('createSet', { title: 'bad', cards: [{ term: 'a', definition: 'b', starred: true }] })
    const r = call('createSet', {
      title: 'starred-import',
      cards: [
        { term: 't1', definition: 'd1', starred: 1 },
        { term: 't2', definition: 'd2', starred: 0 },
        { term: 't3', definition: 'd3' }
      ]
    })
    expect(r.ok).toBe(true)
    const created = (r as { ok: true; data: { id: number } }).data
    expect(repo.listCards(db, created.id).map((c) => c.starred)).toEqual([1, 0, 0])
  })

  it('direction and id lists are checked', () => {
    const s = set('S', 2)
    const c = repo.listCards(db, s.id)[0]
    err('moveCard', c.id, 'sideways')
    err('reorderCards', s.id, 'abc')
    err('reorderCards', s.id, [1, 'x'])
  })

  it('missing rows give an error result, never a throw', () => {
    expect(err('getSet', 12345)).toMatch(/not found/i)
    err('deleteSet', 12345)
    err('toggleStar', 12345)
    err('moveSet', 1, 12345)
  })

  it('returns ok:true with data for a valid call', () => {
    expect(call('listSets')).toEqual({ ok: true, data: [] })
  })

  it('unexpected database failures are masked', () => {
    db.close()
    const r = callDb(() => db, 'listSets', [])
    expect(r).toEqual({ ok: false, error: 'Database error' })
  })
})

describe('spaced repetition (FSRS)', () => {
  const T0 = 1_760_000_000_000

  beforeEach(() => open())

  it('counts all fresh cards as due with zero daily cap and orders due and practice-ahead queues deterministically', () => {
    const s1 = set('Set A', 25)
    const s2 = set('Set B', 10)

    const summary = repo.getDueSummary(db, T0)
    expect(summary.totalDue).toBe(35)
    expect(summary.totalCards).toBe(35)
    expect(summary.bySet[s1.id]).toBe(25)
    expect(summary.bySet[s2.id]).toBe(10)

    const allDue = repo.listDueCards(db, null, T0, false)
    expect(allDue).toHaveLength(35)
    expect(allDue[0].set_title).toBe('Set A')
    expect(allDue[0].card_state).toBeNull()
  })

  it('reviews 5 cards, persists card_state and review_log across reopen, supports unlimited practice ahead, and passes backup round-trip', () => {
    const s1 = set('Deck 1', 5)
    const s2 = set('Deck 2', 2)
    const c1 = repo.listCards(db, s1.id)
    const ratings = [1, 2, 3, 4, 3] as const

    const results = ratings.map((rating, i) => repo.reviewCard(db, c1[i].id, rating, T0))
    expect(results[0].state.due).toBeLessThan(results[1].state.due)
    expect(results[1].state.due).toBeLessThan(results[2].state.due)
    expect(results[2].state.due).toBeLessThan(results[3].state.due)

    const logs = db
      .prepare('SELECT card_id, mode, rating, correct, reviewed_at FROM review_log ORDER BY id')
      .all() as { card_id: number; mode: string; rating: number; correct: number; reviewed_at: number }[]
    expect(logs).toHaveLength(5)
    expect(logs.map((l) => l.mode)).toEqual(['review', 'review', 'review', 'review', 'review'])
    expect(logs.map((l) => l.rating)).toEqual([1, 2, 3, 4, 3])
    expect(logs.map((l) => l.correct)).toEqual([0, 1, 1, 1, 1])

    const after = repo.getDueSummary(db, T0)
    expect(after.totalDue).toBe(2)
    expect(after.totalCards).toBe(7)
    expect(after.bySet[s1.id]).toBe(0)
    expect(after.bySet[s2.id]).toBe(2)

    // Unlimited extra review: when due === 0 for Deck 1, includeNotDue returns all 5 cards ordered soonest due first
    expect(repo.listDueCards(db, s1.id, T0, false)).toEqual([])
    const ahead = repo.listDueCards(db, s1.id, T0, true)
    expect(ahead).toHaveLength(5)
    expect(ahead[0].id).toBe(c1[0].id) // rated Again (soonest due)
    expect(ahead[0].card_state).not.toBeNull()

    // Backup/restore round-trip validation on real FSRS card_state and review_log rows
    const zip = createBackupZip(db, dir)
    const inspected = inspectBackupZip(zip)
    expect(inspected.backup.data.card_state).toHaveLength(5)
    expect(inspected.backup.data.review_log).toHaveLength(5)

    // Persistence across close/reopen
    db.close()
    open()
    const afterReopen = repo.getDueSummary(db, T0)
    expect(afterReopen.totalDue).toBe(2)
    expect(afterReopen.bySet[s1.id]).toBe(0)

    // Restore into a second clean temp dir
    const dir2 = mkdtempSync(join(tmpdir(), 'fateqviz-srs-restore-'))
    const db2 = openDb(dir2)
    try {
      restoreBackupZip(db2, dir2, zip)
      expect(repo.getDueSummary(db2, T0)).toEqual(afterReopen)
    } finally {
      db2.close()
      rmSync(dir2, { recursive: true, force: true })
    }
  })

  it('validates SRS IPC arguments via callDb', () => {
    const s = set('Valid', 1)
    const [card] = repo.listCards(db, s.id)
    expect(call('reviewCard', card.id, 0).ok).toBe(false)
    expect(call('reviewCard', card.id, 5).ok).toBe(false)
    expect(call('reviewCard', card.id, '3').ok).toBe(false)
    expect(call('reviewCard', 99999, 3).ok).toBe(false)
    expect(call('reviewCard', card.id, 3, -1).ok).toBe(false)
    expect(call('listDueCards', -1).ok).toBe(false)
    expect(call('listDueCards', null, T0, 'yes').ok).toBe(false)
    expect(call('getDueSummary', 'bad').ok).toBe(false)

    const ok = call('reviewCard', card.id, 3, T0)
    expect(ok.ok).toBe(true)
  })
})

describe('match game sessions', () => {
  const T0 = 1_760_000_000_000

  beforeEach(() => open())

  it('tracks best time per set, cascades on set delete, persists across reopen, and survives backup/restore', () => {
    const s1 = set('Match A', 4)
    const s2 = set('Match B', 3)

    expect(repo.getMatchBest(db, s1.id)).toBeNull()
    expect(repo.getMatchBest(db, s2.id)).toBeNull()

    const r1 = repo.recordMatchSession(db, s1.id, 15200, T0, T0 + 15200)
    expect(r1).toMatchObject({ elapsedMs: 15200, bestMs: 15200, isNewBest: true })
    expect(r1.sessionId).toBeGreaterThan(0)
    expect(repo.getMatchBest(db, s1.id)).toBe(15200)
    expect(repo.getMatchBest(db, s2.id)).toBeNull()

    // Slower round keeps previous best with isNewBest: false
    const r2 = repo.recordMatchSession(db, s1.id, 19800, T0 + 20000, T0 + 39800)
    expect(r2).toMatchObject({ elapsedMs: 19800, bestMs: 15200, isNewBest: false })
    expect(repo.getMatchBest(db, s1.id)).toBe(15200)

    // Equal round does not beat previous best
    const r3 = repo.recordMatchSession(db, s1.id, 15200, T0 + 40000, T0 + 55200)
    expect(r3).toMatchObject({ elapsedMs: 15200, bestMs: 15200, isNewBest: false })

    // Faster round updates best with isNewBest: true
    const r4 = repo.recordMatchSession(db, s1.id, 9400, T0 + 60000, T0 + 69400)
    expect(r4).toMatchObject({ elapsedMs: 9400, bestMs: 9400, isNewBest: true })
    expect(repo.getMatchBest(db, s1.id)).toBe(9400)

    // Non-match sessions are ignored by getMatchBest
    db.prepare('INSERT INTO sessions (set_id, mode, started_at, finished_at, score) VALUES (?, ?, ?, ?, ?)').run(
      s1.id,
      'test',
      T0,
      T0 + 1000,
      100
    )
    expect(repo.getMatchBest(db, s1.id)).toBe(9400)

    // Record a session on s2, verify cascade delete removes s2's sessions without touching s1
    repo.recordMatchSession(db, s2.id, 11100, T0, T0 + 11100)
    expect(repo.getMatchBest(db, s2.id)).toBe(11100)
    repo.deleteSet(db, s2.id)
    expect((db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE set_id = ?').get(s2.id) as { n: number }).n).toBe(0)
    expect(repo.getMatchBest(db, s1.id)).toBe(9400)

    // Backup/restore round-trip preserves sessions and getMatchBest
    const zip = createBackupZip(db, dir)
    const inspected = inspectBackupZip(zip)
    expect(inspected.backup.data.sessions.filter((x) => x.mode === 'match')).toHaveLength(4)

    // Persistence across close/reopen
    db.close()
    open()
    expect(repo.getMatchBest(db, s1.id)).toBe(9400)

    const dir2 = mkdtempSync(join(tmpdir(), 'fateqviz-match-restore-'))
    const db2 = openDb(dir2)
    try {
      restoreBackupZip(db2, dir2, zip)
      expect(repo.getMatchBest(db2, s1.id)).toBe(9400)
    } finally {
      db2.close()
      rmSync(dir2, { recursive: true, force: true })
    }
  })

  it('validates Match IPC arguments via callDb', () => {
    const s = set('Valid Match', 2)
    expect(call('getMatchBest', 99999)).toEqual({ ok: false, error: 'Set not found' })
    expect(call('getMatchBest', 0).ok).toBe(false)
    expect(call('getMatchBest', '1').ok).toBe(false)
    expect(call('getMatchBest', s.id)).toEqual({ ok: true, data: null })

    expect(call('recordMatchSession', 99999, 5000, T0, T0 + 5000)).toEqual({ ok: false, error: 'Set not found' })
    expect(call('recordMatchSession', s.id, 0, T0, T0 + 100).ok).toBe(false)
    expect(call('recordMatchSession', s.id, -100, T0, T0 + 100).ok).toBe(false)
    expect(call('recordMatchSession', s.id, 86_400_001, T0, T0 + 100).ok).toBe(false)
    expect(call('recordMatchSession', s.id, 12.5, T0, T0 + 100).ok).toBe(false)
    expect(call('recordMatchSession', s.id, 5000, -1, T0).ok).toBe(false)
    expect(call('recordMatchSession', s.id, 5000, T0 + 100, T0).ok).toBe(false)
    expect(call('recordMatchSession', s.id, 5000, T0, 'bad').ok).toBe(false)

    const ok = call('recordMatchSession', s.id, 4321, T0, T0 + 4321)
    expect(ok).toMatchObject({
      ok: true,
      data: { elapsedMs: 4321, bestMs: 4321, isNewBest: true }
    })
    expect(call('getMatchBest', s.id)).toEqual({ ok: true, data: 4321 })
  })
})

describe('stats and study logging', () => {
  const DAY = 86_400_000
  const T0 = Date.UTC(2026, 5, 14, 12, 0, 0) // 2026-06-14T12:00:00Z

  beforeEach(() => open())

  it('returns empty overview on an empty database', () => {
    const ov = repo.getStatsOverview(db, 14, T0, 0)
    expect(ov.totals).toEqual({
      sets: 0,
      cards: 0,
      reviews: 0,
      correctReviews: 0,
      accuracyPercent: null,
      byState: { new: 0, learning: 0, review: 0, relearning: 0 },
      overallMasteryPercent: 0
    })
    expect(ov.sets).toEqual([])
    expect(ov.history).toHaveLength(14)
    expect(ov.history[0].dateKey).toBe('2026-06-01')
    expect(ov.history[13].dateKey).toBe('2026-06-14')
    expect(ov.history.every((b) => b.total === 0)).toBe(true)
  })

  it('aggregates Review, Learn, and Test across sets, computes mastery and card history, cascades, and survives backup/restore', () => {
    const s1 = set('Deck Alpha', 4)
    const s2 = set('Deck Beta', 2)
    const sEmpty = set('Empty Deck', 0)
    const c1 = repo.listCards(db, s1.id)
    const c2 = repo.listCards(db, s2.id)

    // SRS reviews on Deck Alpha:
    // card 0: Easy -> state 2 (review/mastered)
    repo.reviewCard(db, c1[0].id, 4, T0 - 2 * DAY)
    // card 1: Easy then Again -> state 3 (relearning), lapses = 1
    repo.reviewCard(db, c1[1].id, 4, T0 - 2 * DAY)
    repo.reviewCard(db, c1[1].id, 1, T0 - DAY)
    // card 2: Good -> state 1 (learning)
    repo.reviewCard(db, c1[2].id, 3, T0 - DAY)
    // card 3: untouched -> new

    // Learn & Test logs across Deck Alpha and Deck Beta
    const logged = repo.logStudyAnswers(db, [
      { cardId: c1[0].id, mode: 'learn', correct: 1, reviewedAt: T0 },
      { cardId: c1[3].id, mode: 'learn', correct: 0, reviewedAt: T0 },
      { cardId: c2[0].id, mode: 'test', correct: 1, reviewedAt: T0 },
      { cardId: c2[1].id, mode: 'test', correct: 1, reviewedAt: T0 }
    ])
    expect(logged).toEqual({ logged: 4 })

    // Verify rating IS NULL for learn/test entries in review_log
    const learnTestRows = db
      .prepare("SELECT mode, rating, correct FROM review_log WHERE mode IN ('learn', 'test') ORDER BY id")
      .all() as { mode: string; rating: number | null; correct: number }[]
    expect(learnTestRows).toHaveLength(4)
    expect(learnTestRows.every((r) => r.rating === null)).toBe(true)

    const ov = repo.getStatsOverview(db, 14, T0, 0)
    expect(ov.totals).toEqual({
      sets: 3,
      cards: 6,
      reviews: 8,
      correctReviews: 6,
      accuracyPercent: 75,
      byState: { new: 3, learning: 1, review: 1, relearning: 1 },
      overallMasteryPercent: 17 // Math.round(1 / 6 * 100)
    })

    const byId = new Map(ov.sets.map((s) => [s.setId, s]))
    expect(byId.get(s1.id)).toMatchObject({
      setId: s1.id,
      title: 'Deck Alpha',
      cardCount: 4,
      byState: { new: 1, learning: 1, review: 1, relearning: 1 },
      masteryPercent: 25,
      reviewCount: 6,
      correctCount: 4,
      accuracyPercent: 67,
      lastReviewedAt: T0
    })
    expect(byId.get(s2.id)).toMatchObject({
      setId: s2.id,
      title: 'Deck Beta',
      cardCount: 2,
      byState: { new: 2, learning: 0, review: 0, relearning: 0 },
      masteryPercent: 0,
      reviewCount: 2,
      correctCount: 2,
      accuracyPercent: 100,
      lastReviewedAt: T0
    })
    expect(byId.get(sEmpty.id)).toMatchObject({
      setId: sEmpty.id,
      cardCount: 0,
      byState: { new: 0, learning: 0, review: 0, relearning: 0 },
      masteryPercent: 0,
      reviewCount: 0,
      correctCount: 0,
      accuracyPercent: null,
      lastReviewedAt: null
    })

    // History buckets check: T0-2d (2 correct), T0-1d (1 wrong, 1 correct), T0 (3 correct, 1 wrong)
    expect(ov.history[11]).toEqual({ dateKey: '2026-06-12', total: 2, correct: 2, wrong: 0 })
    expect(ov.history[12]).toEqual({ dateKey: '2026-06-13', total: 2, correct: 1, wrong: 1 })
    expect(ov.history[13]).toEqual({ dateKey: '2026-06-14', total: 4, correct: 3, wrong: 1 })

    // Per-card history ordered by position ASC
    const hist1 = repo.getSetCardHistory(db, s1.id)
    expect(hist1.map((h) => h.position)).toEqual([0, 1, 2, 3])
    expect(hist1[0]).toMatchObject({
      cardId: c1[0].id,
      term: 't0',
      state: 'review',
      lapses: 0,
      reviewCount: 2,
      correctCount: 2,
      accuracyPercent: 100,
      lastReview: T0
    })
    expect(hist1[1]).toMatchObject({
      cardId: c1[1].id,
      term: 't1',
      state: 'relearning',
      lapses: 1,
      reviewCount: 2,
      correctCount: 1,
      accuracyPercent: 50
    })
    expect(hist1[2]).toMatchObject({
      cardId: c1[2].id,
      term: 't2',
      state: 'learning',
      reviewCount: 1,
      correctCount: 1,
      accuracyPercent: 100
    })
    expect(hist1[3]).toMatchObject({
      cardId: c1[3].id,
      term: 't3',
      state: 'new',
      reps: 0,
      lapses: 0,
      due: null,
      reviewCount: 1,
      correctCount: 0,
      accuracyPercent: 0,
      lastReview: T0
    })

    // Backup/restore round-trip preserves overview and per-card history
    const zip = createBackupZip(db, dir)
    const inspected = inspectBackupZip(zip)
    expect(inspected.backup.data.review_log).toHaveLength(8)
    expect(inspected.backup.data.card_state).toHaveLength(3)

    const dir2 = mkdtempSync(join(tmpdir(), 'fateqviz-stats-restore-'))
    const db2 = openDb(dir2)
    try {
      restoreBackupZip(db2, dir2, zip)
      expect(repo.getStatsOverview(db2, 14, T0, 0)).toEqual(ov)
      expect(repo.getSetCardHistory(db2, s1.id)).toEqual(hist1)
    } finally {
      db2.close()
      rmSync(dir2, { recursive: true, force: true })
    }

    // Cascade delete on card and set updates stats accurately
    repo.deleteCard(db, c1[0].id)
    const afterCardDel = repo.getStatsOverview(db, 14, T0, 0)
    expect(afterCardDel.totals.cards).toBe(5)
    expect(afterCardDel.totals.byState.review).toBe(0)
    expect(afterCardDel.totals.reviews).toBe(6)

    repo.deleteSet(db, s2.id)
    const afterSetDel = repo.getStatsOverview(db, 14, T0, 0)
    expect(afterSetDel.totals.sets).toBe(2)
    expect(afterSetDel.totals.cards).toBe(3)
    expect(afterSetDel.totals.reviews).toBe(4)
  })

  it('validates Stats IPC arguments and rolls back logStudyAnswers on missing cardId', () => {
    const s = set('Valid Stats', 2)
    const [c0] = repo.listCards(db, s.id)

    expect(call('logStudyAnswers', []).ok).toBe(false)
    expect(call('logStudyAnswers', 'bad').ok).toBe(false)
    expect(
      call(
        'logStudyAnswers',
        Array.from({ length: 501 }, () => ({ cardId: c0.id, mode: 'learn', correct: 1 }))
      ).ok
    ).toBe(false)
    expect(call('logStudyAnswers', [{ cardId: 0, mode: 'learn', correct: 1 }]).ok).toBe(false)
    expect(call('logStudyAnswers', [{ cardId: c0.id, mode: 'review', correct: 1 }]).ok).toBe(false)
    expect(call('logStudyAnswers', [{ cardId: c0.id, mode: 'learn', correct: 2 }]).ok).toBe(false)
    expect(call('logStudyAnswers', [{ cardId: c0.id, mode: 'test', correct: 1, reviewedAt: -5 }]).ok).toBe(false)

    // Missing card in batch must fail with NotFoundError and roll back earlier entries in the transaction
    const rollbackRes = call('logStudyAnswers', [
      { cardId: c0.id, mode: 'learn', correct: 1, reviewedAt: T0 },
      { cardId: 99999, mode: 'learn', correct: 0, reviewedAt: T0 }
    ])
    expect(rollbackRes).toEqual({ ok: false, error: 'Card not found' })
    expect((db.prepare('SELECT COUNT(*) AS n FROM review_log').get() as { n: number }).n).toBe(0)

    // Valid batch succeeds
    expect(call('logStudyAnswers', [{ cardId: c0.id, mode: 'test', correct: 1, reviewedAt: T0 }])).toEqual({
      ok: true,
      data: { logged: 1 }
    })

    // getStatsOverview validation
    expect(call('getStatsOverview', 0).ok).toBe(false)
    expect(call('getStatsOverview', 91).ok).toBe(false)
    expect(call('getStatsOverview', 14.5).ok).toBe(false)
    expect(call('getStatsOverview', 14, -1).ok).toBe(false)
    expect(call('getStatsOverview', 14, T0, -841).ok).toBe(false)
    expect(call('getStatsOverview', 14, T0, 841).ok).toBe(false)
    expect(call('getStatsOverview', 14, T0, 420).ok).toBe(true)

    // getSetCardHistory validation
    expect(call('getSetCardHistory', 0).ok).toBe(false)
    expect(call('getSetCardHistory', 99999)).toEqual({ ok: false, error: 'Set not found' })
    const histRes = call('getSetCardHistory', s.id)
    expect(histRes.ok).toBe(true)
  })
})

describe('settings persistence and validation', () => {
  beforeEach(() => open())

  it('reads empty settings, merges partial updates, persists across reopen, and survives backup/restore', () => {
    expect(repo.getSettings(db)).toEqual({})

    const afterTheme = repo.updateSettings(db, { theme: 'dark' })
    expect(afterTheme).toEqual({ theme: 'dark' })

    const afterMore = repo.updateSettings(db, {
      language: 'ru',
      defaultShuffle: true,
      reducedMotion: true,
      ttsVoiceUri: '  voice://ru-local  '
    })
    expect(afterMore).toEqual({
      defaultShuffle: '1',
      language: 'ru',
      reducedMotion: '1',
      theme: 'dark',
      ttsVoiceUri: 'voice://ru-local'
    })
    expect(Object.keys(afterMore)).toEqual(['defaultShuffle', 'language', 'reducedMotion', 'theme', 'ttsVoiceUri'])

    // Overwrite a single key without disturbing others
    const afterToggle = repo.updateSettings(db, { defaultShuffle: false, ttsVoiceUri: '' })
    expect(afterToggle).toEqual({
      defaultShuffle: '0',
      language: 'ru',
      reducedMotion: '1',
      theme: 'dark',
      ttsVoiceUri: ''
    })

    // Reopen persistence
    db.close()
    open()
    expect(repo.getSettings(db)).toEqual(afterToggle)

    // Backup zip round-trip preserves settings
    const zip = createBackupZip(db, dir)
    const inspected = inspectBackupZip(zip)
    expect(inspected.backup.data.settings).toEqual([
      { key: 'defaultShuffle', value: '0' },
      { key: 'language', value: 'ru' },
      { key: 'reducedMotion', value: '1' },
      { key: 'theme', value: 'dark' },
      { key: 'ttsVoiceUri', value: '' }
    ])

    const dir2 = mkdtempSync(join(tmpdir(), 'fateqviz-settings-restore-'))
    const db2 = openDb(dir2)
    try {
      restoreBackupZip(db2, dir2, zip)
      expect(repo.getSettings(db2)).toEqual(afterToggle)
    } finally {
      db2.close()
      rmSync(dir2, { recursive: true, force: true })
    }
  })

  it('validates settings IPC arguments and rejects unknown keys or invalid values atomically', () => {
    expect(call('getSettings')).toEqual({ ok: true, data: {} })

    for (const bad of [
      null,
      undefined,
      'dark',
      123,
      [],
      {},
      { unknownKey: '1' },
      { theme: 'dark', extra: true },
      { theme: 'sepia' },
      { theme: 1 },
      { language: 'de' },
      { language: null },
      { defaultShuffle: '1' },
      { defaultShuffle: 1 },
      { reducedMotion: '0' },
      { reducedMotion: null },
      { ttsVoiceUri: 42 },
      { ttsVoiceUri: 'a'.repeat(301) }
    ]) {
      const r = call('updateSettings', bad)
      expect(r.ok, JSON.stringify(bad)).toBe(false)
    }
    // Rejected calls must not have written anything
    expect(repo.getSettings(db)).toEqual({})

    const ok = call('updateSettings', {
      theme: 'dark',
      language: 'en',
      defaultShuffle: true,
      reducedMotion: false,
      ttsVoiceUri: '  voice-1  '
    })
    expect(ok).toEqual({
      ok: true,
      data: {
        defaultShuffle: '1',
        language: 'en',
        reducedMotion: '0',
        theme: 'dark',
        ttsVoiceUri: 'voice-1'
      }
    })
    expect(call('getSettings')).toEqual(ok)
  })
})
