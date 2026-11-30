import type { Lang } from './plural'

export type CardStateKey = 'new' | 'learning' | 'review' | 'relearning'

export type StudyLogMode = 'learn' | 'test'

export interface StudyAnswerEntry {
  cardId: number
  mode: StudyLogMode
  correct: 0 | 1
  reviewedAt?: number
}

export interface LogStudyAnswersResult {
  logged: number
}

export interface CardStateCounts {
  new: number
  learning: number
  review: number
  relearning: number
}

export interface HistoryDayBucket {
  dateKey: string
  total: number
  correct: number
  wrong: number
}

export interface SetStatsRow {
  setId: number
  title: string
  cardCount: number
  byState: CardStateCounts
  masteryPercent: number
  reviewCount: number
  correctCount: number
  accuracyPercent: number | null
  lastReviewedAt: number | null
}

export interface StatsTotals {
  sets: number
  cards: number
  reviews: number
  correctReviews: number
  accuracyPercent: number | null
  byState: CardStateCounts
  overallMasteryPercent: number
}

export interface StatsOverview {
  totals: StatsTotals
  sets: SetStatsRow[]
  history: HistoryDayBucket[]
}

export interface CardHistoryRow {
  cardId: number
  term: string
  position: number
  state: CardStateKey
  reps: number
  lapses: number
  due: number | null
  lastReview: number | null
  reviewCount: number
  correctCount: number
  accuracyPercent: number | null
}

export interface HistoryLogRow {
  reviewedAt: number
  correct: 0 | 1
}

const DAY_MS = 86_400_000
const MINUTE_MS = 60_000

export function emptyCardStateCounts(): CardStateCounts {
  return { new: 0, learning: 0, review: 0, relearning: 0 }
}

/**
 * Maps FSRS numeric card_state.state consistently with src/shared/srs.ts:
 * missing or 0 -> 'new', 1 -> 'learning', 2 -> 'review', 3 -> 'relearning',
 * any unexpected value falls back to 'new'.
 */
export function mapCardState(state: number | null | undefined): CardStateKey {
  if (state === 1) return 'learning'
  if (state === 2) return 'review'
  if (state === 3) return 'relearning'
  return 'new'
}

export function computeMasteryPercent(byState: CardStateCounts): number {
  const total = byState.new + byState.learning + byState.review + byState.relearning
  if (!Number.isFinite(total) || total <= 0) return 0
  const review = Number.isFinite(byState.review) ? byState.review : 0
  const raw = Math.round((review / total) * 100)
  return Math.min(100, Math.max(0, raw))
}

export function computeAccuracyPercent(correct: number, total: number): number | null {
  if (!Number.isFinite(total) || total <= 0) return null
  const safeCorrect = Number.isFinite(correct) ? correct : 0
  const raw = Math.round((safeCorrect / total) * 100)
  return Math.min(100, Math.max(0, raw))
}

/**
 * Formats a UTC millisecond timestamp into YYYY-MM-DD for the given timezone offset
 * without depending on the host system timezone.
 * tzOffsetMinutes is minutes east of UTC (localMs = timestampMs + tzOffsetMinutes * 60_000;
 * in a browser pass -new Date().getTimezoneOffset()).
 */
export function localDateKey(timestampMs: number, tzOffsetMinutes = 0): string {
  const offsetMs = (Number.isFinite(tzOffsetMinutes) ? Math.trunc(tzOffsetMinutes) : 0) * MINUTE_MS
  const shifted = new Date(timestampMs + offsetMs)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const d = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Produces exactly `days` contiguous calendar day buckets ending on localDateKey(nowMs, tzOffsetMinutes).
 * Rows outside the window are ignored.
 */
export function buildHistoryBuckets(
  rows: readonly HistoryLogRow[],
  nowMs: number,
  days = 14,
  tzOffsetMinutes = 0
): HistoryDayBucket[] {
  const count = Number.isFinite(days) ? Math.max(1, Math.trunc(days)) : 14
  const offsetMin = Number.isFinite(tzOffsetMinutes) ? Math.trunc(tzOffsetMinutes) : 0
  const shiftedEnd = new Date(nowMs + offsetMin * MINUTE_MS)
  const endUtcMidnight = Date.UTC(
    shiftedEnd.getUTCFullYear(),
    shiftedEnd.getUTCMonth(),
    shiftedEnd.getUTCDate()
  )

  const buckets: HistoryDayBucket[] = []
  const byDate = new Map<string, HistoryDayBucket>()

  for (let i = count - 1; i >= 0; i--) {
    const dateKey = localDateKey(endUtcMidnight - i * DAY_MS, 0)
    const bucket: HistoryDayBucket = { dateKey, total: 0, correct: 0, wrong: 0 }
    buckets.push(bucket)
    byDate.set(dateKey, bucket)
  }

  for (const row of rows) {
    if (!Number.isFinite(row.reviewedAt)) continue
    const key = localDateKey(row.reviewedAt, offsetMin)
    const bucket = byDate.get(key)
    if (!bucket) continue
    bucket.total += 1
    if (row.correct === 1) bucket.correct += 1
    else bucket.wrong += 1
  }

  return buckets
}

/**
 * Formats a YYYY-MM-DD date key into a compact axis label: DD.MM for RU, MM/DD for EN.
 */
export function formatShortDayLabel(dateKey: string, lang: Lang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!m) return dateKey
  const month = m[2]
  const day = m[3]
  return lang === 'ru' ? `${day}.${month}` : `${month}/${day}`
}
