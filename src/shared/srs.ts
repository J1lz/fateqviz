import { createEmptyCard, fsrs, Rating, State, type Card as FsrsCard, type Grade } from 'ts-fsrs'
import type { Lang } from './plural'

export type SrsRating = 1 | 2 | 3 | 4

export const SRS_RATINGS: readonly SrsRating[] = [1, 2, 3, 4] as const

export interface CardState {
  card_id: number
  due: number
  stability: number
  difficulty: number
  reps: number
  lapses: number
  state: number
  last_review: number | null
}

export interface ScheduledResult {
  state: CardState
  intervalMs: number
}

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const MONTH_MS = 30 * DAY_MS
const YEAR_MS = 365 * DAY_MS

// Deterministic FSRS scheduler: no random fuzz, short-term learning steps enabled, no daily caps.
const scheduler = fsrs({
  enable_fuzz: false,
  enable_short_term: true
})

const RATING_TO_GRADE: Record<SrsRating, Grade> = {
  1: Rating.Again,
  2: Rating.Hard,
  3: Rating.Good,
  4: Rating.Easy
}

function clampState(n: number): State {
  if (n === State.Learning || n === State.Review || n === State.Relearning) return n
  return State.New
}

function toFsrsCard(current: CardState | null, now: number): FsrsCard {
  if (current === null) {
    return createEmptyCard(new Date(now))
  }
  const state = clampState(current.state)
  const elapsedFromLast = current.last_review !== null ? Math.max(0, current.due - current.last_review) : 0
  const scheduledDays = current.last_review !== null ? Math.max(0, Math.round(elapsedFromLast / DAY_MS)) : 0
  const learningSteps = state === State.Learning && elapsedFromLast >= 10 * MINUTE_MS ? 1 : 0
  return {
    due: new Date(current.due),
    stability: Number.isFinite(current.stability) ? Math.max(0, current.stability) : 0,
    difficulty: Number.isFinite(current.difficulty) ? Math.max(0, current.difficulty) : 0,
    scheduled_days: scheduledDays,
    learning_steps: learningSteps,
    reps: Math.max(0, Math.trunc(current.reps)),
    lapses: Math.max(0, Math.trunc(current.lapses)),
    state,
    last_review: current.last_review !== null ? new Date(current.last_review) : undefined
  }
}

function sanitizeFinite(n: number): number {
  return Number.isFinite(n) ? n : 0
}

function sanitizeNonNegInt(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0
}

/**
 * Computes deterministic next-review states for all 4 ratings without mutating inputs.
 * Guarantees due(1) < due(2) < due(3) < due(4) and due(1) > now.
 */
export function previewRatings(cardId: number, current: CardState | null, now: number): Record<SrsRating, ScheduledResult> {
  const nowInt = Math.trunc(now)
  const fsrsCard = toFsrsCard(current, nowInt)
  const repeat = scheduler.repeat(fsrsCard, new Date(nowInt))

  const out = {} as Record<SrsRating, ScheduledResult>
  let prevDue = nowInt

  for (const rating of SRS_RATINGS) {
    const nextCard = repeat[RATING_TO_GRADE[rating]].card
    let due = Math.trunc(nextCard.due.getTime())
    const minDue = rating === 1 ? nowInt + MINUTE_MS : prevDue + MINUTE_MS
    if (!Number.isSafeInteger(due) || due < minDue) {
      due = minDue
    }
    prevDue = due

    const state: CardState = {
      card_id: cardId,
      due,
      stability: sanitizeFinite(nextCard.stability),
      difficulty: sanitizeFinite(nextCard.difficulty),
      reps: sanitizeNonNegInt(nextCard.reps),
      lapses: sanitizeNonNegInt(nextCard.lapses),
      state: clampState(nextCard.state),
      last_review: nowInt
    }
    out[rating] = {
      state,
      intervalMs: due - nowInt
    }
  }

  return out
}

export function scheduleCard(cardId: number, current: CardState | null, rating: SrsRating, now: number): ScheduledResult {
  return previewRatings(cardId, current, now)[rating]
}

export function formatInterval(intervalMs: number, lang: Lang): string {
  const ms = Number.isFinite(intervalMs) ? Math.max(0, intervalMs) : 0
  if (ms < MINUTE_MS) {
    return lang === 'ru' ? '<1 мин' : '<1m'
  }
  if (ms < HOUR_MS) {
    const mins = Math.round(ms / MINUTE_MS)
    if (mins < 60) {
      return lang === 'ru' ? `${mins} мин` : `${mins}m`
    }
  }
  if (ms < DAY_MS) {
    const hours = Math.round(ms / HOUR_MS)
    if (hours < 24) {
      return lang === 'ru' ? `${hours} ч` : `${hours}h`
    }
  }
  if (ms < MONTH_MS) {
    const days = Math.round(ms / DAY_MS)
    if (days < 30) {
      return lang === 'ru' ? `${days} дн` : `${days}d`
    }
  }
  if (ms < YEAR_MS) {
    const months = Math.round(ms / MONTH_MS)
    if (months < 12) {
      return lang === 'ru' ? `${months} мес` : `${months}mo`
    }
  }
  const years = Math.max(1, Math.round(ms / YEAR_MS))
  return lang === 'ru' ? `${years} г` : `${years}y`
}
