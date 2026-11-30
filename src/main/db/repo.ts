import type { Db } from './connection'
import type {
  Card,
  CardHistoryRow,
  CardState,
  DueCard,
  DueSummary,
  Folder,
  LogStudyAnswersResult,
  MatchSessionResult,
  NewSetInput,
  ReviewCardResult,
  SetStatsRow,
  SetWithCount,
  SettingsPatch,
  SrsRating,
  StatsOverview,
  StudyAnswerEntry
} from '../../shared/dbTypes'
import { isNewBestTime } from '../../shared/match'
import { serializeSettingsPatch } from '../../shared/settings'
import { scheduleCard } from '../../shared/srs'
import {
  buildHistoryBuckets,
  computeAccuracyPercent,
  computeMasteryPercent,
  emptyCardStateCounts,
  mapCardState
} from '../../shared/stats'

// Plain functions over a db handle. Inputs are assumed validated (see validate.ts); every statement is parameterized.
export class NotFoundError extends Error {}

const now = () => Date.now()
const must = <T>(row: T | undefined, what: string): T => {
  if (row === undefined) throw new NotFoundError(`${what} not found`)
  return row
}
const changed = (n: number) => (n ? true : undefined)

// ---- folders
export function listFolders(db: Db): Folder[] {
  return db.prepare('SELECT id, name, created_at FROM folders ORDER BY name COLLATE NOCASE, id').all() as Folder[]
}
function getFolder(db: Db, id: number): Folder {
  return must(db.prepare('SELECT id, name, created_at FROM folders WHERE id = ?').get(id) as Folder | undefined, 'Folder')
}
export function createFolder(db: Db, name: string): Folder {
  const id = db.prepare('INSERT INTO folders (name, created_at) VALUES (?, ?)').run(name, now()).lastInsertRowid
  return getFolder(db, Number(id))
}
export function renameFolder(db: Db, id: number, name: string): Folder {
  must(changed(db.prepare('UPDATE folders SET name = ? WHERE id = ?').run(name, id).changes), 'Folder')
  return getFolder(db, id)
}
export function deleteFolder(db: Db, id: number): void {
  must(changed(db.prepare('DELETE FROM folders WHERE id = ?').run(id).changes), 'Folder') // sets: ON DELETE SET NULL
}

// ---- sets
export function listSets(db: Db): SetWithCount[] {
  return db.prepare(`SELECT s.id, s.folder_id, s.title, s.description, s.created_at, s.updated_at,
  (SELECT COUNT(*) FROM cards c WHERE c.set_id = s.id) AS card_count FROM sets s ORDER BY s.created_at DESC, s.id DESC`).all() as SetWithCount[]
}
export function getSet(db: Db, id: number): SetWithCount {
  return must(db.prepare(`SELECT s.id, s.folder_id, s.title, s.description, s.created_at, s.updated_at,
  (SELECT COUNT(*) FROM cards c WHERE c.set_id = s.id) AS card_count FROM sets s WHERE s.id = ?`).get(id) as SetWithCount | undefined, 'Set')
}
export function createSet(db: Db, input: NewSetInput): SetWithCount {
  return db.transaction(() => {
    const t = now()
    const id = Number(
      db
        .prepare('INSERT INTO sets (folder_id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(input.folderId ?? null, input.title, input.description ?? '', t, t).lastInsertRowid
    )
    for (const c of input.cards ?? []) addCard(db, id, c)
    return getSet(db, id)
  })()
}
export function updateSet(db: Db, id: number, patch: { title: string; description: string }): SetWithCount {
  must(changed(db.prepare('UPDATE sets SET title = ?, description = ?, updated_at = ? WHERE id = ?').run(patch.title, patch.description, now(), id).changes), 'Set')
  return getSet(db, id)
}
export function deleteSet(db: Db, id: number): void {
  must(changed(db.prepare('DELETE FROM sets WHERE id = ?').run(id).changes), 'Set') // cards: ON DELETE CASCADE
}
export function moveSet(db: Db, id: number, folderId: number | null): SetWithCount {
  must(changed(db.prepare('UPDATE sets SET folder_id = ?, updated_at = ? WHERE id = ?').run(folderId, now(), id).changes), 'Set')
  return getSet(db, id)
}

// ---- cards
const touchSet = (db: Db, setId: number) => db.prepare('UPDATE sets SET updated_at = ? WHERE id = ?').run(now(), setId)
export function listCards(db: Db, setId: number): Card[] {
  return db.prepare('SELECT id, set_id, position, term, definition, image_path, starred FROM cards WHERE set_id = ? ORDER BY position').all(setId) as Card[]
}
export function getCard(db: Db, id: number): Card {
  return must(db.prepare('SELECT id, set_id, position, term, definition, image_path, starred FROM cards WHERE id = ?').get(id) as Card | undefined, 'Card')
}
export function setCardImage(db: Db, cardId: number, imagePath: string | null): { card: Card; previousImagePath: string | null } {
  return db.transaction(() => {
    const prev = getCard(db, cardId)
    db.prepare('UPDATE cards SET image_path = ? WHERE id = ?').run(imagePath, cardId)
    touchSet(db, prev.set_id)
    return { card: getCard(db, cardId), previousImagePath: prev.image_path }
  })()
}
export function getCardImagePath(db: Db, cardId: number): string | null {
  const row = db.prepare('SELECT image_path FROM cards WHERE id = ?').get(cardId) as { image_path: string | null } | undefined
  return row?.image_path ?? null
}
export function listSetImagePaths(db: Db, setId: number): string[] {
  const rows = db
    .prepare('SELECT DISTINCT image_path FROM cards WHERE set_id = ? AND image_path IS NOT NULL')
    .all(setId) as { image_path: string }[]
  return rows.map((r) => r.image_path)
}
export function countCardsByImagePath(db: Db, imagePath: string): number {
  const row = db.prepare('SELECT COUNT(*) AS n FROM cards WHERE image_path = ?').get(imagePath) as { n: number }
  return row.n
}
export function addCard(db: Db, setId: number, c: { term: string; definition: string; starred?: 0 | 1 }): Card {
  return db.transaction(() => {
    must(db.prepare('SELECT id FROM sets WHERE id = ?').get(setId), 'Set')
    const starred = c.starred === 1 ? 1 : 0
    const r = db
      .prepare('INSERT INTO cards (set_id, position, term, definition, starred) SELECT ?, COALESCE(MAX(position) + 1, 0), ?, ?, ? FROM cards WHERE set_id = ?')
      .run(setId, c.term, c.definition, starred, setId)
    touchSet(db, setId)
    return getCard(db, Number(r.lastInsertRowid))
  })()
}
export function updateCard(db: Db, id: number, c: { term: string; definition: string }): Card {
  return db.transaction(() => {
    const card = getCard(db, id)
    db.prepare('UPDATE cards SET term = ?, definition = ? WHERE id = ?').run(c.term, c.definition, id)
    touchSet(db, card.set_id)
    return getCard(db, id)
  })()
}
export function deleteCard(db: Db, id: number): void {
  db.transaction(() => {
    const card = getCard(db, id)
    db.prepare('DELETE FROM cards WHERE id = ?').run(id)
    db.prepare('UPDATE cards SET position = position - 1 WHERE set_id = ? AND position > ?').run(card.set_id, card.position)
    touchSet(db, card.set_id)
  })()
}
// Full order: orderedIds must be exactly the set's card ids, each once.
export function reorderCards(db: Db, setId: number, orderedIds: number[]): Card[] {
  return db.transaction(() => {
    must(db.prepare('SELECT id FROM sets WHERE id = ?').get(setId), 'Set')
    const ids = listCards(db, setId).map((c) => c.id)
    if (orderedIds.length !== ids.length || new Set(orderedIds).size !== ids.length || !orderedIds.every((i) => ids.includes(i)))
      throw new NotFoundError('Order must list every card of the set exactly once')
    const upd = db.prepare('UPDATE cards SET position = ? WHERE id = ? AND set_id = ?')
    orderedIds.forEach((id, i) => upd.run(i, id, setId))
    touchSet(db, setId)
    return listCards(db, setId)
  })()
}
export function moveCard(db: Db, id: number, direction: 'up' | 'down'): Card[] {
  return db.transaction(() => {
    const card = getCard(db, id)
    const ids = listCards(db, card.set_id).map((c) => c.id)
    const i = ids.indexOf(id)
    const j = direction === 'up' ? i - 1 : i + 1
    if (j < 0 || j >= ids.length) return listCards(db, card.set_id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    return reorderCards(db, card.set_id, ids)
  })()
}
export function toggleStar(db: Db, id: number): Card {
  must(changed(db.prepare('UPDATE cards SET starred = 1 - starred WHERE id = ?').run(id).changes), 'Card')
  return getCard(db, id)
}

// ---- spaced repetition (FSRS, no daily caps)
export function getDueSummary(db: Db, at: number = now()): DueSummary {
  const rows = db
    .prepare(
      `SELECT c.set_id,
              COUNT(*) AS total,
              SUM(CASE WHEN cs.card_id IS NULL OR cs.due <= ? THEN 1 ELSE 0 END) AS due
       FROM cards c
       LEFT JOIN card_state cs ON cs.card_id = c.id
       GROUP BY c.set_id`
    )
    .all(at) as { set_id: number; total: number; due: number }[]

  let totalDue = 0
  let totalCards = 0
  const bySet: Record<number, number> = {}
  for (const r of rows) {
    totalCards += r.total
    totalDue += r.due
    bySet[r.set_id] = r.due
  }
  return { totalDue, totalCards, bySet }
}

interface DueJoinRow extends Card {
  set_title: string
  cs_card_id: number | null
  cs_due: number | null
  cs_stability: number | null
  cs_difficulty: number | null
  cs_reps: number | null
  cs_lapses: number | null
  cs_state: number | null
  cs_last_review: number | null
}

function mapDueRow(r: DueJoinRow): DueCard {
  const card_state: CardState | null =
    r.cs_card_id === null
      ? null
      : {
          card_id: r.cs_card_id,
          due: r.cs_due!,
          stability: r.cs_stability!,
          difficulty: r.cs_difficulty!,
          reps: r.cs_reps!,
          lapses: r.cs_lapses!,
          state: r.cs_state!,
          last_review: r.cs_last_review
        }
  return {
    id: r.id,
    set_id: r.set_id,
    position: r.position,
    term: r.term,
    definition: r.definition,
    image_path: r.image_path,
    starred: r.starred,
    set_title: r.set_title,
    card_state
  }
}

export function listDueCards(db: Db, setId: number | null = null, at: number = now(), includeNotDue = false): DueCard[] {
  const select = `
    SELECT c.id, c.set_id, c.position, c.term, c.definition, c.image_path, c.starred,
           s.title AS set_title,
           cs.card_id AS cs_card_id, cs.due AS cs_due, cs.stability AS cs_stability,
           cs.difficulty AS cs_difficulty, cs.reps AS cs_reps, cs.lapses AS cs_lapses,
           cs.state AS cs_state, cs.last_review AS cs_last_review
    FROM cards c
    JOIN sets s ON s.id = c.set_id
    LEFT JOIN card_state cs ON cs.card_id = c.id`

  const where: string[] = []
  const params: unknown[] = []
  if (setId !== null) {
    where.push('c.set_id = ?')
    params.push(setId)
  }
  if (!includeNotDue) {
    where.push('(cs.card_id IS NULL OR cs.due <= ?)')
    params.push(at)
  }
  const whereSql = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
  const orderSql = includeNotDue
    ? ' ORDER BY CASE WHEN cs.card_id IS NULL THEN 0 ELSE 1 END, cs.due ASC, c.set_id ASC, c.position ASC'
    : ' ORDER BY CASE WHEN cs.card_id IS NOT NULL THEN 0 ELSE 1 END, cs.due ASC, c.set_id ASC, c.position ASC'

  const rows = db.prepare(`${select}${whereSql}${orderSql}`).all(...params) as DueJoinRow[]
  return rows.map(mapDueRow)
}

export function reviewCard(db: Db, cardId: number, rating: SrsRating, at: number = now()): ReviewCardResult {
  return db.transaction(() => {
    getCard(db, cardId)
    const current =
      (db
        .prepare('SELECT card_id, due, stability, difficulty, reps, lapses, state, last_review FROM card_state WHERE card_id = ?')
        .get(cardId) as CardState | undefined) ?? null

    const { state } = scheduleCard(cardId, current, rating, at)

    db.prepare(
      `INSERT INTO card_state (card_id, due, stability, difficulty, reps, lapses, state, last_review)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(card_id) DO UPDATE SET
         due = excluded.due,
         stability = excluded.stability,
         difficulty = excluded.difficulty,
         reps = excluded.reps,
         lapses = excluded.lapses,
         state = excluded.state,
         last_review = excluded.last_review`
    ).run(state.card_id, state.due, state.stability, state.difficulty, state.reps, state.lapses, state.state, state.last_review)

    const correct = rating === 1 ? 0 : 1
    const res = db
      .prepare('INSERT INTO review_log (card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, ?, ?, ?)')
      .run(cardId, 'review', rating, correct, at)

    return { state, reviewLogId: Number(res.lastInsertRowid) }
  })()
}

// ---- match game sessions
export function getMatchBest(db: Db, setId: number): number | null {
  must(db.prepare('SELECT id FROM sets WHERE id = ?').get(setId), 'Set')
  const row = db
    .prepare("SELECT MIN(score) AS best FROM sessions WHERE set_id = ? AND mode = 'match' AND score IS NOT NULL")
    .get(setId) as { best: number | null } | undefined
  return row?.best ?? null
}

export function recordMatchSession(
  db: Db,
  setId: number,
  elapsedMs: number,
  startedAt: number,
  finishedAt: number
): MatchSessionResult {
  return db.transaction(() => {
    must(db.prepare('SELECT id FROM sets WHERE id = ?').get(setId), 'Set')
    const prevRow = db
      .prepare("SELECT MIN(score) AS best FROM sessions WHERE set_id = ? AND mode = 'match' AND score IS NOT NULL")
      .get(setId) as { best: number | null } | undefined
    const previousBestMs = prevRow?.best ?? null

    const res = db
      .prepare('INSERT INTO sessions (set_id, mode, started_at, finished_at, score) VALUES (?, ?, ?, ?, ?)')
      .run(setId, 'match', startedAt, finishedAt, elapsedMs)

    const isNewBest = isNewBestTime(elapsedMs, previousBestMs)
    const bestMs = isNewBest ? elapsedMs : previousBestMs!

    return {
      sessionId: Number(res.lastInsertRowid),
      elapsedMs,
      bestMs,
      isNewBest
    }
  })()
}

// ---- stats and study logging
const DAY_MS = 86_400_000

export function logStudyAnswers(db: Db, entries: StudyAnswerEntry[]): LogStudyAnswersResult {
  return db.transaction(() => {
    const fallbackNow = now()
    const checkCard = db.prepare('SELECT id FROM cards WHERE id = ?')
    const insertLog = db.prepare(
      'INSERT INTO review_log (card_id, mode, rating, correct, reviewed_at) VALUES (?, ?, NULL, ?, ?)'
    )
    for (const entry of entries) {
      must(checkCard.get(entry.cardId), 'Card')
      insertLog.run(entry.cardId, entry.mode, entry.correct, entry.reviewedAt ?? fallbackNow)
    }
    return { logged: entries.length }
  })()
}

interface SetStateAggRow {
  set_id: number
  title: string
  card_count: number
  state_new: number
  state_learning: number
  state_review: number
  state_relearning: number
}

interface SetReviewAggRow {
  set_id: number
  review_count: number
  correct_count: number
  last_reviewed_at: number | null
}

export function getStatsOverview(
  db: Db,
  days = 14,
  at: number = now(),
  tzOffsetMinutes = 0
): StatsOverview {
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
    .all() as SetStateAggRow[]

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
    .all() as SetReviewAggRow[]

  const reviewsBySet = new Map<number, SetReviewAggRow>()
  for (const r of setReviewRows) reviewsBySet.set(r.set_id, r)

  const totalByState = emptyCardStateCounts()
  let totalCards = 0
  let totalReviews = 0
  let totalCorrect = 0

  const sets: SetStatsRow[] = setStateRows.map((row) => {
    const byState = {
      new: row.state_new,
      learning: row.state_learning,
      review: row.state_review,
      relearning: row.state_relearning
    }
    const rev = reviewsBySet.get(row.set_id)
    const reviewCount = rev?.review_count ?? 0
    const correctCount = rev?.correct_count ?? 0
    const lastReviewedAt = rev?.last_reviewed_at ?? null

    totalCards += row.card_count
    totalByState.new += byState.new
    totalByState.learning += byState.learning
    totalByState.review += byState.review
    totalByState.relearning += byState.relearning
    totalReviews += reviewCount
    totalCorrect += correctCount

    return {
      setId: row.set_id,
      title: row.title,
      cardCount: row.card_count,
      byState,
      masteryPercent: computeMasteryPercent(byState),
      reviewCount,
      correctCount,
      accuracyPercent: computeAccuracyPercent(correctCount, reviewCount),
      lastReviewedAt
    }
  })

  const minWindowMs = Math.max(0, at - (days + 2) * DAY_MS)
  const maxWindowMs = at + 2 * DAY_MS
  const logRows = db
    .prepare(
      `SELECT reviewed_at, correct
       FROM review_log
       WHERE reviewed_at >= ? AND reviewed_at <= ?
       ORDER BY reviewed_at ASC`
    )
    .all(minWindowMs, maxWindowMs) as { reviewed_at: number; correct: 0 | 1 }[]

  const history = buildHistoryBuckets(
    logRows.map((r) => ({ reviewedAt: r.reviewed_at, correct: r.correct })),
    at,
    days,
    tzOffsetMinutes
  )

  return {
    totals: {
      sets: sets.length,
      cards: totalCards,
      reviews: totalReviews,
      correctReviews: totalCorrect,
      accuracyPercent: computeAccuracyPercent(totalCorrect, totalReviews),
      byState: totalByState,
      overallMasteryPercent: computeMasteryPercent(totalByState)
    },
    sets,
    history
  }
}

interface CardHistoryJoinRow {
  card_id: number
  term: string
  position: number
  cs_state: number | null
  reps: number
  lapses: number
  due: number | null
  cs_last_review: number | null
  review_count: number
  correct_count: number
  last_log_at: number | null
}

export function getSetCardHistory(db: Db, setId: number): CardHistoryRow[] {
  must(db.prepare('SELECT id FROM sets WHERE id = ?').get(setId), 'Set')
  const rows = db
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
    .all(setId) as CardHistoryJoinRow[]

  return rows.map((r) => {
    const lastReview =
      r.cs_last_review !== null && r.last_log_at !== null
        ? Math.max(r.cs_last_review, r.last_log_at)
        : r.cs_last_review ?? r.last_log_at ?? null
    return {
      cardId: r.card_id,
      term: r.term,
      position: r.position,
      state: mapCardState(r.cs_state),
      reps: r.reps,
      lapses: r.lapses,
      due: r.due,
      lastReview,
      reviewCount: r.review_count,
      correctCount: r.correct_count,
      accuracyPercent: computeAccuracyPercent(r.correct_count, r.review_count)
    }
  })
}

// ---- settings
export function getSettings(db: Db): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings ORDER BY key ASC').all() as { key: string; value: string }[]
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

export function updateSettings(db: Db, patch: SettingsPatch): Record<string, string> {
  const entries = Object.entries(serializeSettingsPatch(patch))
  return db.transaction(() => {
    const upsert = db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    for (const [key, value] of entries) {
      upsert.run(key, value)
    }
    return getSettings(db)
  })()
}
