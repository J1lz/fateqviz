import { describe, expect, it } from 'vitest'
import { formatInterval, previewRatings, scheduleCard, SRS_RATINGS, type CardState, type SrsRating } from '../src/shared/srs'

const NOW = 1_760_000_000_000
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

describe('srs scheduling (ts-fsrs)', () => {
  it('produces deterministic, strictly monotonic due dates > now for a new card', () => {
    const first = previewRatings(10, null, NOW)
    const second = previewRatings(10, null, NOW)
    expect(first).toEqual(second)

    const dues = SRS_RATINGS.map((r) => first[r].state.due)
    expect(dues[0]).toBeGreaterThan(NOW)
    expect(dues[0]).toBeLessThan(dues[1])
    expect(dues[1]).toBeLessThan(dues[2])
    expect(dues[2]).toBeLessThan(dues[3])

    for (const r of SRS_RATINGS) {
      const s = first[r].state
      expect(s.card_id).toBe(10)
      expect(s.last_review).toBe(NOW)
      expect(Number.isSafeInteger(s.due)).toBe(true)
      expect(Number.isFinite(s.stability)).toBe(true)
      expect(Number.isFinite(s.difficulty)).toBe(true)
      expect(Number.isSafeInteger(s.reps) && s.reps >= 1).toBe(true)
      expect(Number.isSafeInteger(s.lapses) && s.lapses >= 0).toBe(true)
      expect(Number.isSafeInteger(s.state) && s.state >= 0).toBe(true)
      expect(first[r].intervalMs).toBe(s.due - NOW)
    }
  })

  it('produces strictly monotonic due dates > now for already-reviewed cards (learning, review, and practice ahead)', () => {
    const afterLearning = scheduleCard(42, null, 3, NOW).state
    const learningPreview = previewRatings(42, afterLearning, afterLearning.due)
    expect(learningPreview[1].state.due).toBeGreaterThan(afterLearning.due)
    expect(learningPreview[1].state.due).toBeLessThan(learningPreview[2].state.due)
    expect(learningPreview[2].state.due).toBeLessThan(learningPreview[3].state.due)
    expect(learningPreview[3].state.due).toBeLessThan(learningPreview[4].state.due)

    const reviewCardState = learningPreview[3].state
    const reviewPreview = previewRatings(42, reviewCardState, reviewCardState.due)
    expect(reviewPreview[1].state.due).toBeGreaterThan(reviewCardState.due)
    expect(reviewPreview[1].state.due).toBeLessThan(reviewPreview[2].state.due)
    expect(reviewPreview[2].state.due).toBeLessThan(reviewPreview[3].state.due)
    expect(reviewPreview[3].state.due).toBeLessThan(reviewPreview[4].state.due)

    // Practice ahead (reviewed early, 1 minute after last review)
    const earlyNow = (reviewCardState.last_review ?? NOW) + MIN
    const earlyPreview = previewRatings(42, reviewCardState, earlyNow)
    expect(earlyPreview[1].state.due).toBeGreaterThan(earlyNow)
    expect(earlyPreview[1].state.due).toBeLessThan(earlyPreview[2].state.due)
    expect(earlyPreview[2].state.due).toBeLessThan(earlyPreview[3].state.due)
    expect(earlyPreview[3].state.due).toBeLessThan(earlyPreview[4].state.due)
  })

  it('grows stability and interval over repeated Good reviews, and Again increments lapses and shortens interval', () => {
    let cur: CardState | null = null
    let t = NOW
    const intervals: number[] = []
    const stabilities: number[] = []

    for (let i = 0; i < 4; i++) {
      const res = scheduleCard(7, cur, 3, t)
      intervals.push(res.intervalMs)
      stabilities.push(res.state.stability)
      cur = res.state
      t = res.state.due
    }

    expect(intervals[3]).toBeGreaterThan(intervals[2])
    expect(intervals[2]).toBeGreaterThan(intervals[1])
    expect(stabilities[3]).toBeGreaterThan(stabilities[1])
    expect(cur!.lapses).toBe(0)

    const lapsed = scheduleCard(7, cur, 1, t)
    expect(lapsed.state.lapses).toBe(1)
    expect(lapsed.intervalMs).toBeLessThan(intervals[3])
    expect(lapsed.state.due).toBeGreaterThan(t)
  })

  it('previewRatings matches scheduleCard for all 4 ratings without mutating input state', () => {
    const initial: CardState = {
      card_id: 99,
      due: NOW,
      stability: 3.5,
      difficulty: 4.8,
      reps: 2,
      lapses: 0,
      state: 2,
      last_review: NOW - 3 * DAY
    }
    const snapshot = { ...initial }
    const previews = previewRatings(99, initial, NOW)

    for (const r of [1, 2, 3, 4] as SrsRating[]) {
      expect(previews[r]).toEqual(scheduleCard(99, initial, r, NOW))
    }
    expect(initial).toEqual(snapshot)
  })

  it('formatInterval formats minutes, hours, days, months, and years in EN and RU', () => {
    expect(formatInterval(0, 'en')).toBe('<1m')
    expect(formatInterval(30_000, 'ru')).toBe('<1 мин')

    expect(formatInterval(MIN, 'en')).toBe('1m')
    expect(formatInterval(10 * MIN, 'ru')).toBe('10 мин')

    expect(formatInterval(2 * HOUR, 'en')).toBe('2h')
    expect(formatInterval(5 * HOUR, 'ru')).toBe('5 ч')

    expect(formatInterval(4 * DAY, 'en')).toBe('4d')
    expect(formatInterval(8 * DAY, 'ru')).toBe('8 дн')

    expect(formatInterval(60 * DAY, 'en')).toBe('2mo')
    expect(formatInterval(90 * DAY, 'ru')).toBe('3 мес')

    expect(formatInterval(400 * DAY, 'en')).toBe('1y')
    expect(formatInterval(730 * DAY, 'ru')).toBe('2 г')
  })
})
