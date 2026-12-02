import { registerPlugin } from '@capacitor/core'
import type {
  Card,
  CardHistoryRow,
  CardState,
  DbApi,
  DueCard,
  DueSummary,
  Folder,
  LogStudyAnswersResult,
  MatchSessionResult,
  NewSetInput,
  Result,
  ReviewCardResult,
  SetStatsRow,
  SetWithCount,
  SettingsPatch,
  SrsRating,
  StatsOverview,
  StudyAnswerEntry
} from '../shared/dbTypes'
import { isNewBestTime } from '../shared/match'
import { serializeSettingsPatch } from '../shared/settings'
import { scheduleCard } from '../shared/srs'
import {
  buildHistoryBuckets,
  computeAccuracyPercent,
  computeMasteryPercent,
  emptyCardStateCounts,
  mapCardState
} from '../shared/stats'
import * as v from '../shared/validate'

const DAY_MS = 86_400_000

export type AndroidDbOp =
  | 'createFolder'
  | 'renameFolder'
  | 'deleteFolder'
  | 'listFolders'
  | 'createSet'
  | 'updateSet'
  | 'deleteSet'
  | 'getSet'
  | 'listSets'
  | 'moveSet'
  | 'addCard'
  | 'updateCard'
  | 'deleteCard'
  | 'listCards'
  | 'reorderCards'
  | 'moveCard'
  | 'toggleStar'
  | 'getDueSummary'
  | 'listDueCards'
  | 'getCardStateForReview'
  | 'saveCardReview'
  | 'getMatchBest'
  | 'recordMatchSession'
  | 'logStudyAnswers'
  | 'getStatsRaw'
  | 'getSetCardHistoryRaw'
  | 'getSettings'
  | 'updateSettings'

export interface AndroidDbTransport {
  call<T = unknown>(op: AndroidDbOp, args?: Record<string, unknown>): Promise<Result<T>>
}

interface FateqvizNativePlugin {
  dbCall<T = unknown>(options: { op: AndroidDbOp; args: Record<string, unknown> }): Promise<Result<T>>
}

interface RawMatchSession {
  sessionId: number
  previousBestMs: number | null
}

interface RawSetStateAggRow {
  set_id: number
  title: string
  card_count: number
  state_new: number
  state_learning: number
  state_review: number
  state_relearning: number
}

interface RawSetReviewAggRow {
  set_id: number
  review_count: number
  correct_count: number
  last_reviewed_at: number | null
}

interface RawLogRow {
  reviewed_at: number
  correct: number
}

interface RawStatsPayload {
  setStateRows: RawSetStateAggRow[]
  setReviewRows: RawSetReviewAggRow[]
  logRows: RawLogRow[]
}

interface RawCardHistoryRow {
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

let cachedNativePlugin: FateqvizNativePlugin | null = null

function getNativePlugin(): FateqvizNativePlugin {
  if (!cachedNativePlugin) {
    cachedNativePlugin = registerPlugin<FateqvizNativePlugin>('Fateqviz')
  }
  return cachedNativePlugin
}

export function createCapacitorDbTransport(): AndroidDbTransport {
  return {
    async call<T = unknown>(op: AndroidDbOp, args: Record<string, unknown> = {}): Promise<Result<T>> {
      try {
        return await getNativePlugin().dbCall<T>({ op, args })
      } catch {
        return { ok: false, error: 'Database error' }
      }
    }
  }
}

function nullableNumber(val: number | null | undefined): number | null {
  return val === null || val === undefined ? null : Number(val)
}

function nullableString(val: string | null | undefined): string | null {
  return val === null || val === undefined ? null : String(val)
}

function normalizeFolder(raw: Folder): Folder {
  return {
    id: Number(raw.id),
    name: String(raw.name),
    created_at: Number(raw.created_at)
  }
}

function normalizeSet(raw: SetWithCount): SetWithCount {
  return {
    id: Number(raw.id),
    folder_id: nullableNumber(raw.folder_id),
    title: String(raw.title),
    description: String(raw.description ?? ''),
    created_at: Number(raw.created_at),
    updated_at: Number(raw.updated_at),
    card_count: Number(raw.card_count)
  }
}

function normalizeCard(raw: Card): Card {
  return {
    id: Number(raw.id),
    set_id: Number(raw.set_id),
    position: Number(raw.position),
    term: String(raw.term),
    definition: String(raw.definition),
    image_path: nullableString(raw.image_path),
    starred: raw.starred === 1 ? 1 : 0
  }
}

function normalizeCardState(raw: CardState | null | undefined): CardState | null {
  if (raw === null || raw === undefined) return null
  return {
    card_id: Number(raw.card_id),
    due: Number(raw.due),
    stability: Number(raw.stability),
    difficulty: Number(raw.difficulty),
    reps: Number(raw.reps),
    lapses: Number(raw.lapses),
    state: Number(raw.state),
    last_review: nullableNumber(raw.last_review)
  }
}

function normalizeDueCard(raw: DueCard): DueCard {
  return {
    ...normalizeCard(raw),
    set_title: String(raw.set_title),
    card_state: normalizeCardState(raw.card_state)
  }
}

function normalizeDueSummary(raw: DueSummary): DueSummary {
  const bySet: Record<number, number> = {}
  if (raw.bySet && typeof raw.bySet === 'object') {
    for (const [k, val] of Object.entries(raw.bySet)) {
      const id = Number(k)
      if (Number.isSafeInteger(id)) {
        bySet[id] = Number(val)
      }
    }
  }
  return {
    totalDue: Number(raw.totalDue),
    totalCards: Number(raw.totalCards),
    bySet
  }
}

function normalizeSettings(raw: Record<string, string>): Record<string, string> {
  const entries = Object.entries(raw ?? {})
    .map(([k, val]): [string, string] => [String(k), String(val)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return Object.fromEntries(entries)
}

export function createAndroidDbApi(transport: AndroidDbTransport = createCapacitorDbTransport()): DbApi {
  let reviewQueue: Promise<unknown> = Promise.resolve()

  async function callNative<T>(op: AndroidDbOp, args: Record<string, unknown> = {}): Promise<Result<T>> {
    try {
      const res = await transport.call<T>(op, args)
      if (!res || typeof res !== 'object' || typeof res.ok !== 'boolean') {
        return { ok: false, error: 'Database error' }
      }
      if (!res.ok) {
        return { ok: false, error: typeof res.error === 'string' && res.error ? res.error : 'Database error' }
      }
      return { ok: true, data: res.data }
    } catch {
      return { ok: false, error: 'Database error' }
    }
  }

  async function runValidated<T>(fn: () => Promise<Result<T>>): Promise<Result<T>> {
    try {
      return await fn()
    } catch (e) {
      if (e instanceof v.ValidationError) {
        return { ok: false, error: e.message }
      }
      return { ok: false, error: 'Database error' }
    }
  }

  return {
    createFolder(name: string): Promise<Result<Folder>> {
      return runValidated(async () => {
        const clean = v.vFolderName(name)
        const res = await callNative<Folder>('createFolder', { name: clean })
        return res.ok ? { ok: true, data: normalizeFolder(res.data) } : res
      })
    },

    renameFolder(id: number, name: string): Promise<Result<Folder>> {
      return runValidated(async () => {
        const fid = v.vId(id)
        const clean = v.vFolderName(name)
        const res = await callNative<Folder>('renameFolder', { id: fid, name: clean })
        return res.ok ? { ok: true, data: normalizeFolder(res.data) } : res
      })
    },

    deleteFolder(id: number): Promise<Result<null>> {
      return runValidated(async () => {
        const fid = v.vId(id)
        const res = await callNative<null>('deleteFolder', { id: fid })
        return res.ok ? { ok: true, data: null } : res
      })
    },

    listFolders(): Promise<Result<Folder[]>> {
      return runValidated(async () => {
        const res = await callNative<Folder[]>('listFolders')
        return res.ok ? { ok: true, data: res.data.map(normalizeFolder) } : res
      })
    },

    createSet(input: NewSetInput): Promise<Result<SetWithCount>> {
      return runValidated(async () => {
        const clean = v.vNewSet(input)
        const res = await callNative<SetWithCount>('createSet', {
          title: clean.title,
          description: clean.description,
          folderId: clean.folderId,
          cards: clean.cards.map((c) => ({
            term: c.term,
            definition: c.definition,
            starred: c.starred === 1 ? 1 : 0
          }))
        })
        return res.ok ? { ok: true, data: normalizeSet(res.data) } : res
      })
    },

    updateSet(id: number, patch: { title: string; description: string }): Promise<Result<SetWithCount>> {
      return runValidated(async () => {
        const sid = v.vId(id)
        const clean = v.vSetPatch(patch)
        const res = await callNative<SetWithCount>('updateSet', {
          id: sid,
          title: clean.title,
          description: clean.description
        })
        return res.ok ? { ok: true, data: normalizeSet(res.data) } : res
      })
    },

    deleteSet(id: number): Promise<Result<null>> {
      return runValidated(async () => {
        const sid = v.vId(id)
        const res = await callNative<null>('deleteSet', { id: sid })
        return res.ok ? { ok: true, data: null } : res
      })
    },

    getSet(id: number): Promise<Result<SetWithCount>> {
      return runValidated(async () => {
        const sid = v.vId(id)
        const res = await callNative<SetWithCount>('getSet', { id: sid })
        return res.ok ? { ok: true, data: normalizeSet(res.data) } : res
      })
    },

    listSets(): Promise<Result<SetWithCount[]>> {
      return runValidated(async () => {
        const res = await callNative<SetWithCount[]>('listSets')
        return res.ok ? { ok: true, data: res.data.map(normalizeSet) } : res
      })
    },

    moveSet(id: number, folderId: number | null): Promise<Result<SetWithCount>> {
      return runValidated(async () => {
        const sid = v.vId(id)
        const fid = v.vNullableId(folderId, 'folderId')
        const res = await callNative<SetWithCount>('moveSet', { id: sid, folderId: fid })
        return res.ok ? { ok: true, data: normalizeSet(res.data) } : res
      })
    },

    addCard(setId: number, card: { term: string; definition: string }): Promise<Result<Card>> {
      return runValidated(async () => {
        const sid = v.vId(setId)
        const clean = v.vCardInput(card)
        const res = await callNative<Card>('addCard', {
          setId: sid,
          term: clean.term,
          definition: clean.definition,
          starred: clean.starred === 1 ? 1 : 0
        })
        return res.ok ? { ok: true, data: normalizeCard(res.data) } : res
      })
    },

    updateCard(id: number, card: { term: string; definition: string }): Promise<Result<Card>> {
      return runValidated(async () => {
        const cid = v.vId(id)
        const clean = v.vCardInput(card)
        const res = await callNative<Card>('updateCard', {
          id: cid,
          term: clean.term,
          definition: clean.definition
        })
        return res.ok ? { ok: true, data: normalizeCard(res.data) } : res
      })
    },

    deleteCard(id: number): Promise<Result<null>> {
      return runValidated(async () => {
        const cid = v.vId(id)
        const res = await callNative<null>('deleteCard', { id: cid })
        return res.ok ? { ok: true, data: null } : res
      })
    },

    listCards(setId: number): Promise<Result<Card[]>> {
      return runValidated(async () => {
        const sid = v.vId(setId)
        const res = await callNative<Card[]>('listCards', { setId: sid })
        return res.ok ? { ok: true, data: res.data.map(normalizeCard) } : res
      })
    },

    reorderCards(setId: number, orderedIds: number[]): Promise<Result<Card[]>> {
      return runValidated(async () => {
        const sid = v.vId(setId)
        const ids = v.vIdList(orderedIds)
        const res = await callNative<Card[]>('reorderCards', { setId: sid, orderedIds: ids })
        return res.ok ? { ok: true, data: res.data.map(normalizeCard) } : res
      })
    },

    moveCard(id: number, direction: 'up' | 'down'): Promise<Result<Card[]>> {
      return runValidated(async () => {
        const cid = v.vId(id)
        const dir = v.vDirection(direction)
        const res = await callNative<Card[]>('moveCard', { id: cid, direction: dir })
        return res.ok ? { ok: true, data: res.data.map(normalizeCard) } : res
      })
    },

    toggleStar(id: number): Promise<Result<Card>> {
      return runValidated(async () => {
        const cid = v.vId(id)
        const res = await callNative<Card>('toggleStar', { id: cid })
        return res.ok ? { ok: true, data: normalizeCard(res.data) } : res
      })
    },

    getDueSummary(now?: number): Promise<Result<DueSummary>> {
      return runValidated(async () => {
        const at = v.vOptionalTimestamp(now) ?? Date.now()
        const res = await callNative<DueSummary>('getDueSummary', { at })
        return res.ok ? { ok: true, data: normalizeDueSummary(res.data) } : res
      })
    },

    listDueCards(setId?: number | null, now?: number, includeNotDue?: boolean): Promise<Result<DueCard[]>> {
      return runValidated(async () => {
        const sid = v.vOptionalNullableId(setId, 'setId')
        const at = v.vOptionalTimestamp(now) ?? Date.now()
        const inc = v.vOptionalBool(includeNotDue, 'includeNotDue')
        const res = await callNative<DueCard[]>('listDueCards', { setId: sid, at, includeNotDue: inc })
        return res.ok ? { ok: true, data: res.data.map(normalizeDueCard) } : res
      })
    },

    reviewCard(cardId: number, rating: SrsRating, now?: number): Promise<Result<ReviewCardResult>> {
      return runValidated(async () => {
        const cid = v.vId(cardId, 'cardId')
        const r = v.vRating(rating)
        const at = v.vOptionalTimestamp(now) ?? Date.now()

        const execute = async (): Promise<Result<ReviewCardResult>> => {
          const curRes = await callNative<CardState | null>('getCardStateForReview', { cardId: cid })
          if (!curRes.ok) return curRes
          const current = normalizeCardState(curRes.data)
          const { state } = scheduleCard(cid, current, r, at)
          const correct: 0 | 1 = r === 1 ? 0 : 1
          const saveRes = await callNative<{ reviewLogId: number }>('saveCardReview', {
            cardId: cid,
            state,
            rating: r,
            correct,
            at
          })
          if (!saveRes.ok) return saveRes
          return {
            ok: true,
            data: {
              state,
              reviewLogId: Number(saveRes.data.reviewLogId)
            }
          }
        }

        const next = reviewQueue.then(execute, execute)
        reviewQueue = next.then(
          () => undefined,
          () => undefined
        )
        return next
      })
    },

    getMatchBest(setId: number): Promise<Result<number | null>> {
      return runValidated(async () => {
        const sid = v.vId(setId, 'setId')
        const res = await callNative<number | null>('getMatchBest', { setId: sid })
        return res.ok ? { ok: true, data: nullableNumber(res.data) } : res
      })
    },

    recordMatchSession(
      setId: number,
      elapsedMs: number,
      startedAt: number,
      finishedAt: number
    ): Promise<Result<MatchSessionResult>> {
      return runValidated(async () => {
        const sid = v.vId(setId, 'setId')
        const elapsed = v.vMatchElapsedMs(elapsedMs)
        const range = v.vMatchRange(startedAt, finishedAt)
        const res = await callNative<RawMatchSession>('recordMatchSession', {
          setId: sid,
          elapsedMs: elapsed,
          startedAt: range.startedAt,
          finishedAt: range.finishedAt
        })
        if (!res.ok) return res
        const previousBestMs = nullableNumber(res.data.previousBestMs)
        const isNewBest = isNewBestTime(elapsed, previousBestMs)
        const bestMs = isNewBest ? elapsed : previousBestMs!
        return {
          ok: true,
          data: {
            sessionId: Number(res.data.sessionId),
            elapsedMs: elapsed,
            bestMs,
            isNewBest
          }
        }
      })
    },

    logStudyAnswers(entries: StudyAnswerEntry[]): Promise<Result<LogStudyAnswersResult>> {
      return runValidated(async () => {
        const valid = v.vStudyLogEntries(entries)
        const fallbackNow = Date.now()
        const res = await callNative<LogStudyAnswersResult>('logStudyAnswers', {
          entries: valid,
          fallbackNow
        })
        return res.ok ? { ok: true, data: { logged: Number(res.data.logged) } } : res
      })
    },

    getStatsOverview(days?: number, now?: number, tzOffsetMinutes?: number): Promise<Result<StatsOverview>> {
      return runValidated(async () => {
        const d = v.vStatsDays(days)
        const at = v.vOptionalTimestamp(now) ?? Date.now()
        const tz = v.vTzOffsetMinutes(tzOffsetMinutes)
        const minWindowMs = Math.max(0, at - (d + 2) * DAY_MS)
        const maxWindowMs = at + 2 * DAY_MS

        const res = await callNative<RawStatsPayload>('getStatsRaw', { minWindowMs, maxWindowMs })
        if (!res.ok) return res

        const reviewsBySet = new Map<number, RawSetReviewAggRow>()
        for (const r of res.data.setReviewRows ?? []) {
          reviewsBySet.set(Number(r.set_id), r)
        }

        const totalByState = emptyCardStateCounts()
        let totalCards = 0
        let totalReviews = 0
        let totalCorrect = 0

        const sets: SetStatsRow[] = (res.data.setStateRows ?? []).map((row) => {
          const setId = Number(row.set_id)
          const cardCount = Number(row.card_count)
          const byState = {
            new: Number(row.state_new),
            learning: Number(row.state_learning),
            review: Number(row.state_review),
            relearning: Number(row.state_relearning)
          }
          const rev = reviewsBySet.get(setId)
          const reviewCount = rev ? Number(rev.review_count) : 0
          const correctCount = rev ? Number(rev.correct_count) : 0
          const lastReviewedAt = rev ? nullableNumber(rev.last_reviewed_at) : null

          totalCards += cardCount
          totalByState.new += byState.new
          totalByState.learning += byState.learning
          totalByState.review += byState.review
          totalByState.relearning += byState.relearning
          totalReviews += reviewCount
          totalCorrect += correctCount

          return {
            setId,
            title: String(row.title),
            cardCount,
            byState,
            masteryPercent: computeMasteryPercent(byState),
            reviewCount,
            correctCount,
            accuracyPercent: computeAccuracyPercent(correctCount, reviewCount),
            lastReviewedAt
          }
        })

        const history = buildHistoryBuckets(
          (res.data.logRows ?? []).map((r) => ({
            reviewedAt: Number(r.reviewed_at),
            correct: r.correct === 1 ? 1 : 0
          })),
          at,
          d,
          tz
        )

        return {
          ok: true,
          data: {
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
      })
    },

    getSetCardHistory(setId: number): Promise<Result<CardHistoryRow[]>> {
      return runValidated(async () => {
        const sid = v.vId(setId, 'setId')
        const res = await callNative<RawCardHistoryRow[]>('getSetCardHistoryRaw', { setId: sid })
        if (!res.ok) return res

        const rows: CardHistoryRow[] = (res.data ?? []).map((r) => {
          const csLast = nullableNumber(r.cs_last_review)
          const logLast = nullableNumber(r.last_log_at)
          const lastReview =
            csLast !== null && logLast !== null
              ? Math.max(csLast, logLast)
              : csLast ?? logLast ?? null
          const reviewCount = Number(r.review_count)
          const correctCount = Number(r.correct_count)
          return {
            cardId: Number(r.card_id),
            term: String(r.term),
            position: Number(r.position),
            state: mapCardState(nullableNumber(r.cs_state)),
            reps: Number(r.reps),
            lapses: Number(r.lapses),
            due: nullableNumber(r.due),
            lastReview,
            reviewCount,
            correctCount,
            accuracyPercent: computeAccuracyPercent(correctCount, reviewCount)
          }
        })
        return { ok: true, data: rows }
      })
    },

    getSettings(): Promise<Result<Record<string, string>>> {
      return runValidated(async () => {
        const res = await callNative<Record<string, string>>('getSettings')
        return res.ok ? { ok: true, data: normalizeSettings(res.data) } : res
      })
    },

    updateSettings(patch: SettingsPatch): Promise<Result<Record<string, string>>> {
      return runValidated(async () => {
        const clean = v.vSettingsPatch(patch)
        const serialized = serializeSettingsPatch(clean)
        const entries = Object.entries(serialized).map(([key, value]) => ({ key, value }))
        const res = await callNative<Record<string, string>>('updateSettings', { entries })
        return res.ok ? { ok: true, data: normalizeSettings(res.data) } : res
      })
    }
  }
}
