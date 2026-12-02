import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createAndroidDbApi,
  type AndroidDbOp,
  type AndroidDbTransport
} from '../src/android/dbBridge'
import { openDb, type Db } from '../src/main/db/connection'
import { callDb, DB_METHODS } from '../src/main/db/handlers'
import * as repo from '../src/main/db/repo'
import type { CardState, Result, StudyAnswerEntry } from '../src/shared/dbTypes'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')
const forbiddenBrand = 'quiz' + 'let'

/**
 * Simulates the Capacitor Android native plugin boundary over a real temp SQLite database:
 * every incoming arg payload and outgoing response passes through JSON.parse(JSON.stringify(...)),
 * mirroring org.json serialization in FateqvizDb.java and FateqvizPlugin.java.
 */
function createSqliteJsonTransport(db: Db): AndroidDbTransport {
  function jsonRoundTrip<T>(val: T): T {
    return JSON.parse(JSON.stringify(val)) as T
  }

  function dispatch(op: AndroidDbOp, args: Record<string, unknown>): unknown {
    switch (op) {
      case 'createFolder':
        return repo.createFolder(db, args.name as string)
      case 'renameFolder':
        return repo.renameFolder(db, args.id as number, args.name as string)
      case 'deleteFolder':
        repo.deleteFolder(db, args.id as number)
        return null
      case 'listFolders':
        return repo.listFolders(db)
      case 'createSet':
        return repo.createSet(db, {
          title: args.title as string,
          description: args.description as string,
          folderId: (args.folderId as number | null) ?? null,
          cards: args.cards as { term: string; definition: string; starred?: 0 | 1 }[]
        })
      case 'updateSet':
        return repo.updateSet(db, args.id as number, {
          title: args.title as string,
          description: args.description as string
        })
      case 'deleteSet':
        repo.deleteSet(db, args.id as number)
        return null
      case 'getSet':
        return repo.getSet(db, args.id as number)
      case 'listSets':
        return repo.listSets(db)
      case 'moveSet':
        return repo.moveSet(db, args.id as number, (args.folderId as number | null) ?? null)
      case 'addCard':
        return repo.addCard(db, args.setId as number, {
          term: args.term as string,
          definition: args.definition as string,
          starred: (args.starred as 0 | 1 | undefined) ?? 0
        })
      case 'updateCard':
        return repo.updateCard(db, args.id as number, {
          term: args.term as string,
          definition: args.definition as string
        })
      case 'deleteCard':
        repo.deleteCard(db, args.id as number)
        return null
      case 'listCards':
        return repo.listCards(db, args.setId as number)
      case 'reorderCards':
        return repo.reorderCards(db, args.setId as number, args.orderedIds as number[])
      case 'moveCard':
        return repo.moveCard(db, args.id as number, args.direction as 'up' | 'down')
      case 'toggleStar':
        return repo.toggleStar(db, args.id as number)
      case 'getDueSummary':
        return repo.getDueSummary(db, args.at as number)
      case 'listDueCards':
        return repo.listDueCards(
          db,
          (args.setId as number | null) ?? null,
          args.at as number,
          Boolean(args.includeNotDue)
        )
      case 'getCardStateForReview': {
        const cardId = args.cardId as number
        repo.getCard(db, cardId)
        const row = db
          .prepare(
            'SELECT card_id, due, stability, difficulty, reps, lapses, state, last_review FROM card_state WHERE card_id = ?'
          )
          .get(cardId) as CardState | undefined
        return row ?? null
      }
      case 'saveCardReview': {
        const cardId = args.cardId as number
        const st = args.state as CardState
        const rating = args.rating as number
        const correct = args.correct as number
        const at = args.at as number
        return db.transaction(() => {
          repo.getCard(db, cardId)
          const updated = db
            .prepare(
              `UPDATE card_state
               SET due = ?, stability = ?, difficulty = ?, reps = ?, lapses = ?, state = ?, last_review = ?
               WHERE card_id = ?`
            )
            .run(st.due, st.stability, st.difficulty, st.reps, st.lapses, st.state, st.last_review, cardId).changes
          if (updated === 0) {
            db.prepare(
              `INSERT INTO card_state (card_id, due, stability, difficulty, reps, lapses, state, last_review)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(cardId, st.due, st.stability, st.difficulty, st.reps, st.lapses, st.state, st.last_review)
          }
          const res = db
            .prepare('INSERT INTO review_log (card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, ?, ?, ?)')
            .run(cardId, 'review', rating, correct, at)
          return { reviewLogId: Number(res.lastInsertRowid) }
        })()
      }
      case 'getMatchBest':
        return repo.getMatchBest(db, args.setId as number)
      case 'recordMatchSession': {
        const setId = args.setId as number
        const elapsedMs = args.elapsedMs as number
        const startedAt = args.startedAt as number
        const finishedAt = args.finishedAt as number
        return db.transaction(() => {
          if (!db.prepare('SELECT id FROM sets WHERE id = ?').get(setId)) {
            throw new repo.NotFoundError('Set not found')
          }
          const prevRow = db
            .prepare("SELECT MIN(score) AS best FROM sessions WHERE set_id = ? AND mode = 'match' AND score IS NOT NULL")
            .get(setId) as { best: number | null } | undefined
          const previousBestMs = prevRow?.best ?? null
          const res = db
            .prepare('INSERT INTO sessions (set_id, mode, started_at, finished_at, score) VALUES (?, ?, ?, ?, ?)')
            .run(setId, 'match', startedAt, finishedAt, elapsedMs)
          return { sessionId: Number(res.lastInsertRowid), previousBestMs }
        })()
      }
      case 'logStudyAnswers': {
        const entries = args.entries as StudyAnswerEntry[]
        const fallbackNow = args.fallbackNow as number
        return db.transaction(() => {
          const checkCard = db.prepare('SELECT id FROM cards WHERE id = ?')
          const insertLog = db.prepare(
            'INSERT INTO review_log (card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, NULL, ?, ?)'
          )
          for (const entry of entries) {
            if (!checkCard.get(entry.cardId)) throw new repo.NotFoundError('Card not found')
            insertLog.run(entry.cardId, entry.mode, entry.correct, entry.reviewedAt ?? fallbackNow)
          }
          return { logged: entries.length }
        })()
      }
      case 'getStatsRaw': {
        const minWindowMs = args.minWindowMs as number
        const maxWindowMs = args.maxWindowMs as number
        const setStateRows = db
          .prepare(
            `SELECT s.id AS set_id,
                    s.title AS title,
                    COUNT(c.id) AS card_count,
                    COALESCE(SUM(CASE WHEN c.id IS NOT NULL AND (cs.card_id IS NULL OR cs.state NOT IN (1, 2, 3)) THEN 1 ELSE 0 END), 0) AS state_new,
                    COALESCE(SUM(CASE WHEN c.id IS NOT NULL AND cs.state = 1 THEN 1 ELSE 0 END), 0) AS state_learning,
                    COALESCE(SUM(CASE WHEN c.id IS NOT NULL AND cs.state = 2 THEN 1 ELSE 0 END), 0) AS state_review,
                    COALESCE(SUM(CASE WHEN c.id IS NOT NULL AND cs.state = 3 THEN 1 ELSE 0 END), 0) AS state_relearning
             FROM sets s
             LEFT JOIN cards c ON c.set_id = s.id
             LEFT JOIN card_state cs ON cs.card_id = c.id
             GROUP BY s.id
             ORDER BY s.updated_at DESC, s.id DESC`
          )
          .all()
        const setReviewRows = db
          .prepare(
            `SELECT c.set_id AS set_id,
                    COUNT(rl.id) AS review_count,
                    COALESCE(SUM(CASE WHEN rl.correct = 1 THEN 1 ELSE 0 END), 0) AS correct_count,
                    MAX(rl.reviewed_at) AS last_reviewed_at
             FROM review_log rl
             JOIN cards c ON c.id = rl.card_id
             GROUP BY c.set_id`
          )
          .all()
        const logRows = db
          .prepare(
            `SELECT reviewed_at, correct
             FROM review_log
             WHERE reviewed_at >= ? AND reviewed_at <= ?
             ORDER BY reviewed_at ASC`
          )
          .all(minWindowMs, maxWindowMs)
        return { setStateRows, setReviewRows, logRows }
      }
      case 'getSetCardHistoryRaw': {
        const setId = args.setId as number
        if (!db.prepare('SELECT id FROM sets WHERE id = ?').get(setId)) {
          throw new repo.NotFoundError('Set not found')
        }
        return db
          .prepare(
            `SELECT c.id AS card_id,
                    c.term AS term,
                    c.position AS position,
                    cs.state AS cs_state,
                    COALESCE(cs.reps, 0) AS reps,
                    COALESCE(cs.lapses, 0) AS lapses,
                    cs.due AS due,
                    cs.last_review AS cs_last_review,
                    COALESCE(rl.review_count, 0) AS review_count,
                    COALESCE(rl.correct_count, 0) AS correct_count,
                    rl.last_log_at AS last_log_at
             FROM cards c
             LEFT JOIN card_state cs ON cs.card_id = c.id
             LEFT JOIN (
               SELECT card_id,
                      COUNT(*) AS review_count,
                      SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) AS correct_count,
                      MAX(reviewed_at) AS last_log_at
               FROM review_log
               GROUP BY card_id
             ) rl ON rl.card_id = c.id
             WHERE c.set_id = ?
             ORDER BY c.position ASC`
          )
          .all(setId)
      }
      case 'getSettings':
        return repo.getSettings(db)
      case 'updateSettings': {
        const entries = args.entries as { key: string; value: string }[]
        return db.transaction(() => {
          const upd = db.prepare('UPDATE settings SET value = ? WHERE key = ?')
          const ins = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
          for (const { key, value } of entries) {
            if (upd.run(value, key).changes === 0) {
              ins.run(key, value)
            }
          }
          return repo.getSettings(db)
        })()
      }
    }
  }

  return {
    async call<T = unknown>(op: AndroidDbOp, rawArgs: Record<string, unknown> = {}): Promise<Result<T>> {
      const wireArgs = jsonRoundTrip(rawArgs)
      try {
        const data = dispatch(op, wireArgs)
        return jsonRoundTrip({ ok: true, data } as Result<T>)
      } catch (e) {
        if (e instanceof repo.NotFoundError) {
          return jsonRoundTrip({ ok: false, error: e.message })
        }
        return jsonRoundTrip({ ok: false, error: 'Database error' })
      }
    }
  }
}

function unwrap<T>(res: Result<T>): T {
  expect(res.ok, res.ok ? '' : res.error).toBe(true)
  return (res as { ok: true; data: T }).data
}

describe('Stage A2: Android DB bridge parity and end-to-end SQLite contract', () => {
  let dir: string
  let db: Db

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'fateqviz-android-db-'))
    db = openDb(dir)
  })

  afterEach(() => {
    if (db?.open) db.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('exposes exact key parity with desktop DB_METHODS (all 27 DbApi methods)', () => {
    const api = createAndroidDbApi(createSqliteJsonTransport(db))
    expect(Object.keys(api).sort()).toEqual([...DB_METHODS].sort())
    expect(Object.keys(api)).toHaveLength(27)
  })

  it('executes folder CRUD with case-insensitive ordering and ON DELETE SET NULL', async () => {
    const api = createAndroidDbApi(createSqliteJsonTransport(db))

    const fB = unwrap(await api.createFolder('  beta  '))
    const fA = unwrap(await api.createFolder('Alpha'))
    expect(fB.name).toBe('beta')
    expect(fA.name).toBe('Alpha')
    expect(fA.created_at).toBeGreaterThan(0)

    const listed = unwrap(await api.listFolders())
    expect(listed.map((f) => f.name)).toEqual(['Alpha', 'beta'])

    const renamed = unwrap(await api.renameFolder(fB.id, 'aardvark'))
    expect(renamed.name).toBe('aardvark')
    expect(unwrap(await api.listFolders()).map((f) => f.name)).toEqual(['aardvark', 'Alpha'])

    const s = unwrap(await api.createSet({ title: 'In folder', folderId: fA.id }))
    expect(s.folder_id).toBe(fA.id)

    expect(unwrap(await api.deleteFolder(fA.id))).toBeNull()
    const afterSet = unwrap(await api.getSet(s.id))
    expect(afterSet.folder_id).toBeNull()
    expect(unwrap(await api.listFolders()).map((f) => f.id)).toEqual([fB.id])
  })

  it('executes set CRUD, moveSet, initial starred cards, and cascading deleteSet', async () => {
    const api = createAndroidDbApi(createSqliteJsonTransport(db))
    const folder = unwrap(await api.createFolder('Work'))

    const empty = unwrap(await api.createSet({ title: 'Empty deck' }))
    expect(empty.folder_id).toBeNull()
    expect(empty.description).toBe('')
    expect(empty.card_count).toBe(0)

    const populated = unwrap(
      await api.createSet({
        title: 'Populated',
        description: 'Desc',
        folderId: folder.id,
        cards: [
          { term: 'T1', definition: 'D1', starred: 1 },
          { term: 'T2', definition: 'D2' }
        ]
      })
    )
    expect(populated.card_count).toBe(2)
    expect(populated.folder_id).toBe(folder.id)

    const cards = unwrap(await api.listCards(populated.id))
    expect(cards.map((c) => c.starred)).toEqual([1, 0])
    expect(cards[0].image_path).toBeNull()

    const listed = unwrap(await api.listSets())
    expect(listed.map((s) => s.id)).toEqual([populated.id, empty.id])
    expect(listed.map((s) => s.card_count)).toEqual([2, 0])

    const updated = unwrap(await api.updateSet(empty.id, { title: 'Renamed', description: 'Now has text' }))
    expect(updated.title).toBe('Renamed')
    expect(updated.description).toBe('Now has text')

    const movedIn = unwrap(await api.moveSet(empty.id, folder.id))
    expect(movedIn.folder_id).toBe(folder.id)
    const movedOut = unwrap(await api.moveSet(empty.id, null))
    expect(movedOut.folder_id).toBeNull()

    // Seed review, study log, and match session on populated, then verify cascade delete
    unwrap(await api.reviewCard(cards[0].id, 3, 1_796_000_000_000))
    unwrap(await api.recordMatchSession(populated.id, 4200, 1_796_000_000_000, 1_796_000_004_200))

    expect(unwrap(await api.deleteSet(populated.id))).toBeNull()
    for (const table of ['cards', 'card_state', 'review_log', 'sessions']) {
      expect((db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n, table).toBe(0)
    }
    expect(await api.getSet(populated.id)).toEqual({ ok: false, error: 'Set not found' })
  })

  it('executes card add, list, update, reorder, move up/down, delete compaction, and toggleStar', async () => {
    const api = createAndroidDbApi(createSqliteJsonTransport(db))
    const s = unwrap(await api.createSet({ title: 'Cards' }))

    const c0 = unwrap(await api.addCard(s.id, { term: 't0', definition: 'd0' }))
    const c1 = unwrap(await api.addCard(s.id, { term: 't1', definition: 'd1' }))
    const c2 = unwrap(await api.addCard(s.id, { term: 't2', definition: 'd2' }))
    expect([c0.position, c1.position, c2.position]).toEqual([0, 1, 2])

    const upd = unwrap(await api.updateCard(c1.id, { term: 't1-edit', definition: 'd1-edit' }))
    expect([upd.term, upd.definition, upd.position]).toEqual(['t1-edit', 'd1-edit', 1])

    const badReorder = await api.reorderCards(s.id, [c0.id, c1.id])
    expect(badReorder).toEqual({ ok: false, error: 'Order must list every card of the set exactly once' })

    const reordered = unwrap(await api.reorderCards(s.id, [c2.id, c0.id, c1.id]))
    expect(reordered.map((c) => c.id)).toEqual([c2.id, c0.id, c1.id])
    expect(reordered.map((c) => c.position)).toEqual([0, 1, 2])

    const movedUp = unwrap(await api.moveCard(c1.id, 'up'))
    expect(movedUp.map((c) => c.id)).toEqual([c2.id, c1.id, c0.id])
    const boundaryUp = unwrap(await api.moveCard(c2.id, 'up'))
    expect(boundaryUp.map((c) => c.id)).toEqual([c2.id, c1.id, c0.id])
    const movedDown = unwrap(await api.moveCard(c2.id, 'down'))
    expect(movedDown.map((c) => c.id)).toEqual([c1.id, c2.id, c0.id])
    const boundaryDown = unwrap(await api.moveCard(c0.id, 'down'))
    expect(boundaryDown.map((c) => c.id)).toEqual([c1.id, c2.id, c0.id])

    expect(unwrap(await api.toggleStar(c2.id)).starred).toBe(1)
    expect(unwrap(await api.toggleStar(c2.id)).starred).toBe(0)

    expect(unwrap(await api.deleteCard(c2.id))).toBeNull()
    const remaining = unwrap(await api.listCards(s.id))
    expect(remaining.map((c) => c.id)).toEqual([c1.id, c0.id])
    expect(remaining.map((c) => c.position)).toEqual([0, 1])
  })

  it('matches desktop FSRS scheduling, 64-bit timestamps, due queries, and serializes concurrent reviewCard calls', async () => {
    const T0 = 1_796_000_000_000
    const dirDesktop = mkdtempSync(join(tmpdir(), 'fateqviz-desktop-ref-'))
    const dbDesktop = openDb(dirDesktop)
    try {
      const api = createAndroidDbApi(createSqliteJsonTransport(db))

      expect(unwrap(await api.getDueSummary(T0))).toEqual({ totalDue: 0, totalCards: 0, bySet: {} })

      const cardsSeed = [
        { term: 'A', definition: '1' },
        { term: 'B', definition: '2' },
        { term: 'C', definition: '3' },
        { term: 'D', definition: '4' }
      ]
      const androidSet = unwrap(await api.createSet({ title: 'SRS', cards: cardsSeed }))
      const androidOther = unwrap(await api.createSet({ title: 'Other', cards: [{ term: 'E', definition: '5' }] }))
      const desktopSet = repo.createSet(dbDesktop, { title: 'SRS', cards: cardsSeed })
      repo.createSet(dbDesktop, { title: 'Other', cards: [{ term: 'E', definition: '5' }] })

      const aCards = unwrap(await api.listCards(androidSet.id))
      const dCards = repo.listCards(dbDesktop, desktopSet.id)

      expect(unwrap(await api.getDueSummary(T0))).toEqual({
        totalDue: 5,
        totalCards: 5,
        bySet: { [androidSet.id]: 4, [androidOther.id]: 1 }
      })

      const ratings = [1, 2, 3, 4] as const
      for (let i = 0; i < ratings.length; i++) {
        const aRes = unwrap(await api.reviewCard(aCards[i].id, ratings[i], T0))
        const dRes = repo.reviewCard(dbDesktop, dCards[i].id, ratings[i], T0)
        expect(aRes.state).toEqual(dRes.state)
        expect(aRes.state.last_review).toBe(T0)
        expect(aRes.state.due).toBeGreaterThan(T0)
        expect(aRes.reviewLogId).toBeGreaterThan(0)
      }

      // Due-only vs includeNotDue, global vs per-set
      expect(unwrap(await api.getDueSummary(T0))).toEqual(repo.getDueSummary(dbDesktop, T0))
      expect(unwrap(await api.listDueCards(null, T0, false))).toEqual(repo.listDueCards(dbDesktop, null, T0, false))
      expect(unwrap(await api.listDueCards(androidSet.id, T0, false))).toEqual([])
      expect(unwrap(await api.listDueCards(androidSet.id, T0, true))).toEqual(
        repo.listDueCards(dbDesktop, desktopSet.id, T0, true)
      )

      // Concurrent reviewCard calls on the same card must serialize cleanly without losing updates
      const [rFirst, rSecond] = await Promise.all([
        api.reviewCard(aCards[0].id, 3, T0 + 600_000),
        api.reviewCard(aCards[0].id, 4, T0 + 1_200_000)
      ])
      const dFirst = repo.reviewCard(dbDesktop, dCards[0].id, 3, T0 + 600_000)
      const dSecond = repo.reviewCard(dbDesktop, dCards[0].id, 4, T0 + 1_200_000)
      expect(unwrap(rFirst).state).toEqual(dFirst.state)
      expect(unwrap(rSecond).state).toEqual(dSecond.state)
    } finally {
      dbDesktop.close()
      rmSync(dirDesktop, { recursive: true, force: true })
    }
  })

  it('tracks Match best times identically to desktop (null, new best, slower, faster)', async () => {
    const T0 = 1_796_000_000_000
    const api = createAndroidDbApi(createSqliteJsonTransport(db))
    const s = unwrap(await api.createSet({ title: 'Match', cards: [{ term: 'a', definition: 'b' }] }))

    expect(unwrap(await api.getMatchBest(s.id))).toBeNull()

    const r1 = unwrap(await api.recordMatchSession(s.id, 12500, T0, T0 + 12500))
    expect(r1).toMatchObject({ elapsedMs: 12500, bestMs: 12500, isNewBest: true })
    expect(r1.sessionId).toBeGreaterThan(0)
    expect(unwrap(await api.getMatchBest(s.id))).toBe(12500)

    const r2 = unwrap(await api.recordMatchSession(s.id, 15000, T0 + 20000, T0 + 35000))
    expect(r2).toMatchObject({ elapsedMs: 15000, bestMs: 12500, isNewBest: false })

    const r3 = unwrap(await api.recordMatchSession(s.id, 9800, T0 + 40000, T0 + 49800))
    expect(r3).toMatchObject({ elapsedMs: 9800, bestMs: 9800, isNewBest: true })
    expect(unwrap(await api.getMatchBest(s.id))).toBe(9800)
  })

  it('matches desktop stats overview, card history (with nulls), and rolls back logStudyAnswers on missing cardId', async () => {
    const DAY = 86_400_000
    const T0 = Date.UTC(2026, 6, 15, 12, 0, 0)
    const dirDesktop = mkdtempSync(join(tmpdir(), 'fateqviz-desktop-stats-'))
    const dbDesktop = openDb(dirDesktop)
    try {
      const api = createAndroidDbApi(createSqliteJsonTransport(db))

      const seed1 = [
        { term: 'c0', definition: 'd0' },
        { term: 'c1', definition: 'd1' },
        { term: 'c2', definition: 'd2' },
        { term: 'c3', definition: 'd3' }
      ]
      const a1 = unwrap(await api.createSet({ title: 'Alpha', cards: seed1 }))
      const a2 = unwrap(await api.createSet({ title: 'Empty' }))
      const d1 = repo.createSet(dbDesktop, { title: 'Alpha', cards: seed1 })
      repo.createSet(dbDesktop, { title: 'Empty' })

      const aCards = unwrap(await api.listCards(a1.id))
      const dCards = repo.listCards(dbDesktop, d1.id)

      // Rollback check: missing card in batch writes nothing
      const badBatch = await api.logStudyAnswers([
        { cardId: aCards[0].id, mode: 'learn', correct: 1, reviewedAt: T0 },
        { cardId: 99999, mode: 'test', correct: 0, reviewedAt: T0 }
      ])
      expect(badBatch).toEqual({ ok: false, error: 'Card not found' })
      expect((db.prepare('SELECT COUNT(*) AS n FROM review_log').get() as { n: number }).n).toBe(0)

      // Identical reviews + study answers on Android and desktop
      unwrap(await api.reviewCard(aCards[0].id, 4, T0 - 2 * DAY))
      repo.reviewCard(dbDesktop, dCards[0].id, 4, T0 - 2 * DAY)

      unwrap(await api.reviewCard(aCards[1].id, 4, T0 - 2 * DAY))
      unwrap(await api.reviewCard(aCards[1].id, 1, T0 - DAY))
      repo.reviewCard(dbDesktop, dCards[1].id, 4, T0 - 2 * DAY)
      repo.reviewCard(dbDesktop, dCards[1].id, 1, T0 - DAY)

      unwrap(await api.reviewCard(aCards[2].id, 3, T0 - DAY))
      repo.reviewCard(dbDesktop, dCards[2].id, 3, T0 - DAY)

      const logged = unwrap(
        await api.logStudyAnswers([
          { cardId: aCards[0].id, mode: 'learn', correct: 1, reviewedAt: T0 },
          { cardId: aCards[3].id, mode: 'test', correct: 0, reviewedAt: T0 }
        ])
      )
      expect(logged).toEqual({ logged: 2 })
      repo.logStudyAnswers(dbDesktop, [
        { cardId: dCards[0].id, mode: 'learn', correct: 1, reviewedAt: T0 },
        { cardId: dCards[3].id, mode: 'test', correct: 0, reviewedAt: T0 }
      ])

      const aOverview = unwrap(await api.getStatsOverview(14, T0, 180))
      const dOverview = repo.getStatsOverview(dbDesktop, 14, T0, 180)
      expect(aOverview).toEqual(dOverview)
      expect(aOverview.sets.find((s) => s.setId === a2.id)?.lastReviewedAt).toBeNull()

      const aHist = unwrap(await api.getSetCardHistory(a1.id))
      const dHist = repo.getSetCardHistory(dbDesktop, d1.id)
      expect(aHist).toEqual(dHist)
      expect(aHist[3].due).toBeNull()
      expect(aHist[3].lastReview).toBe(T0)
    } finally {
      dbDesktop.close()
      rmSync(dirDesktop, { recursive: true, force: true })
    }
  })

  it('persists settings with partial updates, sorted keys, and rejects invalid/unknown keys', async () => {
    const api = createAndroidDbApi(createSqliteJsonTransport(db))

    expect(unwrap(await api.getSettings())).toEqual({})

    const after1 = unwrap(await api.updateSettings({ theme: 'dark', language: 'ru' }))
    expect(after1).toEqual({ language: 'ru', theme: 'dark' })
    expect(Object.keys(after1)).toEqual(['language', 'theme'])

    const after2 = unwrap(
      await api.updateSettings({ defaultShuffle: true, reducedMotion: false, ttsVoiceUri: '  voice-ru  ' })
    )
    expect(after2).toEqual({
      defaultShuffle: '1',
      language: 'ru',
      reducedMotion: '0',
      theme: 'dark',
      ttsVoiceUri: 'voice-ru'
    })
    expect(Object.keys(after2)).toEqual(['defaultShuffle', 'language', 'reducedMotion', 'theme', 'ttsVoiceUri'])
    expect(unwrap(await api.getSettings())).toEqual(after2)

    const badUnknown = await api.updateSettings({ unknownKey: '1' } as never)
    expect(badUnknown).toEqual({ ok: false, error: 'unknown setting key: unknownKey' })
    const badTheme = await api.updateSettings({ theme: 'sepia' } as never)
    expect(badTheme).toEqual({ ok: false, error: 'theme must be light or dark' })
  })

  it('validates invalid inputs BEFORE calling transport with identical error messages to desktop callDb', async () => {
    const spyCall = vi.fn()
    const api = createAndroidDbApi({
      call: <T = unknown>(op: AndroidDbOp, args?: Record<string, unknown>) =>
        spyCall(op, args) as Promise<Result<T>>
    })

    const cases: [string, () => Promise<Result<unknown>>, [string, ...unknown[]]][] = [
      ['empty folder', () => api.createFolder('   '), ['createFolder', '   ']],
      ['empty set title', () => api.createSet({ title: '' }), ['createSet', { title: '' }]],
      [
        'empty card term',
        () => api.addCard(1, { term: '  ', definition: 'ok' }),
        ['addCard', 1, { term: '  ', definition: 'ok' }]
      ],
      ['non-positive id', () => api.getSet(0), ['getSet', 0]],
      ['invalid rating', () => api.reviewCard(1, 5 as never), ['reviewCard', 1, 5]],
      ['invalid elapsedMs', () => api.recordMatchSession(1, 0, 100, 200), ['recordMatchSession', 1, 0, 100, 200]],
      [
        'finishedAt < startedAt',
        () => api.recordMatchSession(1, 500, 200, 100),
        ['recordMatchSession', 1, 500, 200, 100]
      ],
      ['empty settings patch', () => api.updateSettings({}), ['updateSettings', {}]],
      ['unknown setting key', () => api.updateSettings({ foo: 'bar' } as never), ['updateSettings', { foo: 'bar' }]],
      ['empty study batch', () => api.logStudyAnswers([]), ['logStudyAnswers', []]],
      ['invalid direction', () => api.moveCard(1, 'left' as never), ['moveCard', 1, 'left']]
    ]

    for (const [label, runAndroid, [desktopMethod, ...desktopArgs]] of cases) {
      const aRes = await runAndroid()
      const dRes = callDb(() => db, desktopMethod, desktopArgs)
      expect(aRes.ok, label).toBe(false)
      expect(dRes.ok, label).toBe(false)
      expect(aRes, label).toEqual(dRes)
    }

    expect(spyCall).not.toHaveBeenCalled()
  })

  it('surfaces NotFound errors safely and masks unexpected transport rejections without throwing', async () => {
    const api = createAndroidDbApi(createSqliteJsonTransport(db))
    expect(await api.getSet(99999)).toEqual({ ok: false, error: 'Set not found' })
    expect(await api.renameFolder(99999, 'X')).toEqual({ ok: false, error: 'Folder not found' })
    expect(await api.toggleStar(99999)).toEqual({ ok: false, error: 'Card not found' })
    expect(await api.getMatchBest(99999)).toEqual({ ok: false, error: 'Set not found' })
    expect(await api.getSetCardHistory(99999)).toEqual({ ok: false, error: 'Set not found' })

    const rejectingApi = createAndroidDbApi({
      async call() {
        throw new Error('SQLite disk I/O exploded at /data/user/0/...')
      }
    })
    await expect(rejectingApi.listSets()).resolves.toEqual({ ok: false, error: 'Database error' })
    await expect(rejectingApi.reviewCard(1, 3, 1_796_000_000_000)).resolves.toEqual({
      ok: false,
      error: 'Database error'
    })
  })
})

describe('Stage A2: static native Android and bridge contract checks', () => {
  it('FateqvizDb.java enforces WAL, foreign_keys, user_version, all 7 tables, 2 indexes, transactions, 64-bit longs, and private getFilesDir()', () => {
    const java = read('android/app/src/main/java/com/fateqviz/app/FateqvizDb.java')
    expect(java).toContain('context.getFilesDir()')
    expect(java).not.toContain('getExternal')
    expect(java).toContain('PRAGMA foreign_keys = ON')
    expect(java).toContain('PRAGMA journal_mode = WAL')
    expect(java).toContain('PRAGMA user_version')
    expect(java).toContain('PRAGMA wal_checkpoint(TRUNCATE)')

    for (const table of ['folders', 'sets', 'cards', 'card_state', 'review_log', 'sessions', 'settings']) {
      expect(java, `table ${table}`).toContain(`CREATE TABLE ${table} `)
    }
    expect(java).toContain('CREATE INDEX idx_cards_set_position ON cards(set_id, position)')
    expect(java).toContain('CREATE INDEX idx_sets_folder ON sets(folder_id)')
    expect(java).toContain('beginTransaction()')
    expect(java).toContain('setTransactionSuccessful()')
    expect(java).toContain('endTransaction()')
    expect(java).toContain('getLong(')
    expect(java).toContain('JSONObject.NULL')
  })

  it('FateqvizPlugin.java and MainActivity.java follow Capacitor 9 threading and plugin registration contracts', () => {
    const plugin = read('android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java')
    expect(plugin).toContain('@CapacitorPlugin(name = "Fateqviz")')
    expect(plugin).toContain('Executors.newSingleThreadExecutor()')
    expect(plugin).toContain('handleOnDestroy()')
    expect(plugin).toContain('"Database error"')
    expect(plugin).not.toContain('rawSql')

    const activity = read('android/app/src/main/java/com/fateqviz/app/MainActivity.java')
    const regIdx = activity.indexOf('registerPlugin(FateqvizPlugin.class)')
    const superIdx = activity.indexOf('super.onCreate(savedInstanceState)')
    expect(regIdx).toBeGreaterThan(-1)
    expect(superIdx).toBeGreaterThan(regIdx)
  })

  it('src/android/dbBridge.ts contains zero raw SQL and all Stage A2 files have zero em dashes and zero forbidden brands', () => {
    const bridge = read('src/android/dbBridge.ts')
    expect(bridge).not.toMatch(/\b(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|PRAGMA)\b/i)

    const stageFiles = [
      'src/shared/validate.ts',
      'src/main/db/validate.ts',
      'src/android/dbBridge.ts',
      'src/renderer/platform.ts',
      'android/app/src/main/java/com/fateqviz/app/FateqvizDb.java',
      'android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java',
      'android/app/src/main/java/com/fateqviz/app/MainActivity.java',
      'tests/androidDbBridge.test.ts',
      'tests/platform.test.tsx'
    ]
    for (const rel of stageFiles) {
      const text = read(rel)
      expect(text, `em dash in ${rel}`).not.toContain('\u2014')
      expect(text.toLowerCase(), `forbidden brand in ${rel}`).not.toContain(forbiddenBrand)
    }
  })
})
