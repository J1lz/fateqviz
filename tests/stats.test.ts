import { describe, expect, it } from 'vitest'
import {
  buildHistoryBuckets,
  computeAccuracyPercent,
  computeMasteryPercent,
  formatShortDayLabel,
  localDateKey,
  mapCardState
} from '../src/shared/stats'

describe('stats pure helpers', () => {
  it('maps FSRS numeric card_state values consistently with fallback to new', () => {
    expect(mapCardState(null)).toBe('new')
    expect(mapCardState(undefined)).toBe('new')
    expect(mapCardState(0)).toBe('new')
    expect(mapCardState(1)).toBe('learning')
    expect(mapCardState(2)).toBe('review')
    expect(mapCardState(3)).toBe('relearning')
    expect(mapCardState(-1)).toBe('new')
    expect(mapCardState(99)).toBe('new')
    expect(mapCardState(Number.NaN)).toBe('new')
  })

  it('computes mastery percentage with rounding, empty guard, and 0..100 clamping', () => {
    expect(computeMasteryPercent({ new: 0, learning: 0, review: 0, relearning: 0 })).toBe(0)
    expect(computeMasteryPercent({ new: 4, learning: 0, review: 0, relearning: 0 })).toBe(0)
    expect(computeMasteryPercent({ new: 1, learning: 1, review: 1, relearning: 1 })).toBe(25)
    expect(computeMasteryPercent({ new: 0, learning: 1, review: 2, relearning: 0 })).toBe(67)
    expect(computeMasteryPercent({ new: 0, learning: 0, review: 5, relearning: 0 })).toBe(100)
    expect(computeMasteryPercent({ new: 0, learning: 0, review: -2, relearning: 5 })).toBe(0)
  })

  it('computes accuracy percentage with null on zero/negative total and 0..100 clamping', () => {
    expect(computeAccuracyPercent(0, 0)).toBeNull()
    expect(computeAccuracyPercent(3, -1)).toBeNull()
    expect(computeAccuracyPercent(0, 5)).toBe(0)
    expect(computeAccuracyPercent(3, 4)).toBe(75)
    expect(computeAccuracyPercent(8, 9)).toBe(89)
    expect(computeAccuracyPercent(5, 5)).toBe(100)
    expect(computeAccuracyPercent(10, 5)).toBe(100)
    expect(computeAccuracyPercent(-2, 5)).toBe(0)
  })

  it('formats localDateKey deterministically for UTC and positive/negative offsets', () => {
    const ts = Date.UTC(2026, 4, 15, 22, 30, 0) // 2026-05-15T22:30:00Z
    expect(localDateKey(ts, 0)).toBe('2026-05-15')
    expect(localDateKey(ts, 180)).toBe('2026-05-16') // UTC+3 crosses midnight forward
    expect(localDateKey(ts, -300)).toBe('2026-05-15')

    const earlyUtc = Date.UTC(2026, 4, 15, 1, 15, 0) // 2026-05-15T01:15:00Z
    expect(localDateKey(earlyUtc, 0)).toBe('2026-05-15')
    expect(localDateKey(earlyUtc, -120)).toBe('2026-05-14') // UTC-2 crosses midnight backward
    expect(localDateKey(Date.UTC(2024, 1, 29, 12, 0, 0), 0)).toBe('2024-02-29')
  })

  it('builds contiguous history buckets for empty input', () => {
    const nowMs = Date.UTC(2026, 5, 14, 12, 0, 0) // 2026-06-14
    const buckets = buildHistoryBuckets([], nowMs, 14, 0)
    expect(buckets).toHaveLength(14)
    expect(buckets[0].dateKey).toBe('2026-06-01')
    expect(buckets[13].dateKey).toBe('2026-06-14')
    expect(buckets.every((b) => b.total === 0 && b.correct === 0 && b.wrong === 0)).toBe(true)
  })

  it('aggregates multi-day rows and ignores rows outside the window', () => {
    const nowMs = Date.UTC(2026, 5, 14, 18, 0, 0) // 2026-06-14
    const rows = [
      // Too old (14 days before -> 2026-05-31, outside 14-day window 06-01..06-14)
      { reviewedAt: Date.UTC(2026, 4, 31, 23, 59, 59), correct: 1 as const },
      // First day in window (2026-06-01)
      { reviewedAt: Date.UTC(2026, 5, 1, 0, 0, 1), correct: 1 as const },
      // Middle day (2026-06-10): 2 correct, 1 wrong
      { reviewedAt: Date.UTC(2026, 5, 10, 9, 0, 0), correct: 1 as const },
      { reviewedAt: Date.UTC(2026, 5, 10, 10, 0, 0), correct: 0 as const },
      { reviewedAt: Date.UTC(2026, 5, 10, 11, 0, 0), correct: 1 as const },
      // Today (2026-06-14): 1 wrong
      { reviewedAt: Date.UTC(2026, 5, 14, 8, 0, 0), correct: 0 as const },
      // Future day (2026-06-15): ignored
      { reviewedAt: Date.UTC(2026, 5, 15, 0, 0, 1), correct: 1 as const }
    ]

    const buckets = buildHistoryBuckets(rows, nowMs, 14, 0)
    expect(buckets).toHaveLength(14)
    expect(buckets[0]).toEqual({ dateKey: '2026-06-01', total: 1, correct: 1, wrong: 0 })
    expect(buckets[9]).toEqual({ dateKey: '2026-06-10', total: 3, correct: 2, wrong: 1 })
    expect(buckets[13]).toEqual({ dateKey: '2026-06-14', total: 1, correct: 0, wrong: 1 })
    const totalSum = buckets.reduce((acc, b) => acc + b.total, 0)
    expect(totalSum).toBe(5)
  })

  it('respects timezone offset boundaries when bucketing reviews', () => {
    // 2026-06-14T22:30:00Z is 2026-06-15 05:30 in UTC+7 (+420) and 2026-06-14 17:30 in UTC-5 (-300)
    const nowMs = Date.UTC(2026, 5, 14, 22, 30, 0)
    const rows = [
      { reviewedAt: Date.UTC(2026, 5, 14, 16, 30, 0), correct: 1 as const }, // 23:30 on 06-14 in UTC+7
      { reviewedAt: Date.UTC(2026, 5, 14, 17, 30, 0), correct: 0 as const } // 00:30 on 06-15 in UTC+7
    ]

    const plus7 = buildHistoryBuckets(rows, nowMs, 3, 420)
    expect(plus7.map((b) => b.dateKey)).toEqual(['2026-06-13', '2026-06-14', '2026-06-15'])
    expect(plus7[1]).toEqual({ dateKey: '2026-06-14', total: 1, correct: 1, wrong: 0 })
    expect(plus7[2]).toEqual({ dateKey: '2026-06-15', total: 1, correct: 0, wrong: 1 })

    const minus5 = buildHistoryBuckets(rows, nowMs, 3, -300)
    expect(minus5.map((b) => b.dateKey)).toEqual(['2026-06-12', '2026-06-13', '2026-06-14'])
    expect(minus5[2]).toEqual({ dateKey: '2026-06-14', total: 2, correct: 1, wrong: 1 })
  })

  it('formats compact day labels for EN and RU', () => {
    expect(formatShortDayLabel('2026-06-05', 'en')).toBe('06/05')
    expect(formatShortDayLabel('2026-06-05', 'ru')).toBe('05.06')
    expect(formatShortDayLabel('2026-12-31', 'en')).toBe('12/31')
    expect(formatShortDayLabel('2026-12-31', 'ru')).toBe('31.12')
    expect(formatShortDayLabel('invalid', 'en')).toBe('invalid')
  })
})
