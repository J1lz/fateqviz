import { describe, expect, it } from 'vitest'
import {
  buildMatchRound,
  formatMatchTime,
  isMatchPair,
  isNewBestTime,
  MAX_MATCH_PAIRS,
  MIN_MATCH_CARDS,
  MISMATCH_PENALTY_MS,
  type MatchCardInput,
  type MatchTile
} from '../src/shared/match'

const mkCards = (n: number): MatchCardInput[] =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    term: `Term ${i + 1}`,
    definition: `Def ${i + 1}`
  }))

function seededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 0x1_0000_0000
  }
}

describe('match game pure logic', () => {
  it('exports expected constants', () => {
    expect(MIN_MATCH_CARDS).toBe(2)
    expect(MAX_MATCH_PAIRS).toBe(6)
    expect(MISMATCH_PENALTY_MS).toBe(1000)
  })

  it('returns empty array when fewer than 2 unique cards are passed', () => {
    expect(buildMatchRound([])).toEqual([])
    expect(buildMatchRound(mkCards(1))).toEqual([])
    expect(
      buildMatchRound([
        { id: 1, term: 'A', definition: 'B' },
        { id: 1, term: 'A', definition: 'B' }
      ])
    ).toEqual([])
    expect(buildMatchRound(mkCards(4), 1)).toEqual([])
  })

  it('builds 2 tiles per card for sets smaller than MAX_MATCH_PAIRS and is deterministic with custom rng', () => {
    const cards = mkCards(4)
    const a = buildMatchRound(cards, MAX_MATCH_PAIRS, seededRng(42))
    const b = buildMatchRound(cards, MAX_MATCH_PAIRS, seededRng(42))
    expect(a).toEqual(b)
    expect(a).toHaveLength(8)

    const ids = new Set(a.map((t) => t.id))
    expect(ids.size).toBe(8)

    for (const c of cards) {
      const pair = a.filter((t) => t.cardId === c.id)
      expect(pair).toHaveLength(2)
      expect(pair.find((t) => t.kind === 'term')?.text).toBe(c.term)
      expect(pair.find((t) => t.kind === 'definition')?.text).toBe(c.definition)
    }
  })

  it('caps sets larger than MAX_MATCH_PAIRS at 6 pairs (12 tiles) with unique complete pairs', () => {
    const cards = mkCards(15)
    const tiles = buildMatchRound(cards, MAX_MATCH_PAIRS, seededRng(99))
    expect(tiles).toHaveLength(12)

    const byCard = new Map<number, MatchTile[]>()
    for (const t of tiles) {
      const arr = byCard.get(t.cardId) ?? []
      arr.push(t)
      byCard.set(t.cardId, arr)
    }
    expect(byCard.size).toBe(6)
    for (const [cardId, pair] of byCard.entries()) {
      expect(pair).toHaveLength(2)
      expect(pair.map((p) => p.kind).sort()).toEqual(['definition', 'term'])
      expect(isMatchPair(pair[0], pair[1])).toBe(true)
      expect(cards.some((c) => c.id === cardId)).toBe(true)
    }
  })

  it('evaluates isMatchPair accurately across all combinations', () => {
    const t1: MatchTile = { id: '1:term', cardId: 1, kind: 'term', text: 'A' }
    const d1: MatchTile = { id: '1:definition', cardId: 1, kind: 'definition', text: 'B' }
    const t2: MatchTile = { id: '2:term', cardId: 2, kind: 'term', text: 'C' }
    const d2: MatchTile = { id: '2:definition', cardId: 2, kind: 'definition', text: 'D' }
    const sameKindOtherId: MatchTile = { id: '1:term-dup', cardId: 1, kind: 'term', text: 'A' }

    expect(isMatchPair(t1, d1)).toBe(true)
    expect(isMatchPair(d1, t1)).toBe(true)
    expect(isMatchPair(t1, t1)).toBe(false)
    expect(isMatchPair(t1, sameKindOtherId)).toBe(false)
    expect(isMatchPair(t1, t2)).toBe(false)
    expect(isMatchPair(t1, d2)).toBe(false)
  })

  it('evaluates isNewBestTime for null, faster, equal, and slower times', () => {
    expect(isNewBestTime(15000, null)).toBe(true)
    expect(isNewBestTime(12000, 15000)).toBe(true)
    expect(isNewBestTime(15000, 15000)).toBe(false)
    expect(isNewBestTime(18000, 15000)).toBe(false)
  })

  it('formats match times cleanly in EN and RU across edge cases', () => {
    expect(formatMatchTime(0, 'en')).toBe('0.0 s')
    expect(formatMatchTime(0, 'ru')).toBe('0.0 с')
    expect(formatMatchTime(-2500, 'en')).toBe('0.0 s')
    expect(formatMatchTime(Number.NaN, 'ru')).toBe('0.0 с')
    expect(formatMatchTime(Number.POSITIVE_INFINITY, 'en')).toBe('0.0 s')
    expect(formatMatchTime(Number.NEGATIVE_INFINITY, 'ru')).toBe('0.0 с')
    expect(formatMatchTime(12400, 'en')).toBe('12.4 s')
    expect(formatMatchTime(12400, 'ru')).toBe('12.4 с')
    expect(formatMatchTime(59949, 'en')).toBe('59.9 s')
    expect(formatMatchTime(59950, 'en')).toBe('1:00.0')
    expect(formatMatchTime(59950, 'ru')).toBe('1:00.0')
    expect(formatMatchTime(65200, 'en')).toBe('1:05.2')
    expect(formatMatchTime(65200, 'ru')).toBe('1:05.2')
    expect(formatMatchTime(125430, 'en')).toBe('2:05.4')
  })
})
