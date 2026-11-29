import { describe, expect, it } from 'vitest'
import type { Card } from '../src/shared/dbTypes'
import {
  canNext,
  canPrev,
  cardFaces,
  currentCard,
  flipCard,
  initFlashcards,
  nextCard,
  orderedCards,
  prevCard,
  toggleShuffle,
  toggleTermFirst,
  updateCardStar
} from '../src/renderer/features/study/flashcardsState'

function makeCards(n: number): Card[] {
  return Array.from({ length: n }, (_, i) => ({
    id: 100 + i,
    set_id: 1,
    position: i,
    term: `Term ${i + 1}`,
    definition: `Def ${i + 1}`,
    image_path: null,
    starred: 0
  }))
}

describe('flashcardsState', () => {
  it('initializes in original order at card 0, front side, term-first, unshuffled', () => {
    const cards = makeCards(3)
    const s = initFlashcards(cards)
    cards[0].term = 'Mutated outside'
    expect(s.index).toBe(0)
    expect(s.flipped).toBe(false)
    expect(s.shuffled).toBe(false)
    expect(s.termFirst).toBe(true)
    expect(currentCard(s)?.term).toBe('Term 1')
    expect(orderedCards(s).map((c) => c.id)).toEqual([100, 101, 102])
    expect(canPrev(s)).toBe(false)
    expect(canNext(s)).toBe(true)
  })

  it('handles an empty card list safely across all transitions', () => {
    const s0 = initFlashcards([])
    expect(currentCard(s0)).toBeNull()
    expect(canPrev(s0)).toBe(false)
    expect(canNext(s0)).toBe(false)
    expect(nextCard(s0)).toBe(s0)
    expect(prevCard(s0)).toBe(s0)
    expect(flipCard(s0)).toBe(s0)
    const s1 = toggleShuffle(s0)
    expect(s1.shuffled).toBe(true)
    expect(currentCard(s1)).toBeNull()
  })

  it('handles a single-card set with both prev and next disabled', () => {
    const s0 = initFlashcards(makeCards(1))
    expect(canPrev(s0)).toBe(false)
    expect(canNext(s0)).toBe(false)
    expect(nextCard(s0)).toBe(s0)
    expect(prevCard(s0)).toBe(s0)
    const s1 = flipCard(s0)
    expect(s1.flipped).toBe(true)
    expect(nextCard(s1)).toBe(s1)
  })

  it('navigates next and previous with clamping and resets flip to front on move', () => {
    let s = initFlashcards(makeCards(3))
    s = flipCard(s)
    expect(s.flipped).toBe(true)

    s = nextCard(s)
    expect(s.index).toBe(1)
    expect(s.flipped).toBe(false)
    expect(currentCard(s)?.id).toBe(101)
    expect(canPrev(s)).toBe(true)
    expect(canNext(s)).toBe(true)

    s = flipCard(s)
    s = nextCard(s)
    expect(s.index).toBe(2)
    expect(s.flipped).toBe(false)
    expect(canNext(s)).toBe(false)

    // Clamped at the end: does not move or reset flip when already at the last card
    const flippedLast = flipCard(s)
    expect(nextCard(flippedLast)).toBe(flippedLast)

    s = prevCard(flippedLast)
    expect(s.index).toBe(1)
    expect(s.flipped).toBe(false)

    s = prevCard(s)
    expect(s.index).toBe(0)
    expect(canPrev(s)).toBe(false)
    const flippedFirst = flipCard(s)
    expect(prevCard(flippedFirst)).toBe(flippedFirst)
  })

  it('toggles termFirst vs definitionFirst and resets flip to front', () => {
    const card = makeCards(1)[0]
    expect(cardFaces(card, true)).toEqual({ prompt: 'Term 1', answer: 'Def 1' })
    expect(cardFaces(card, false)).toEqual({ prompt: 'Def 1', answer: 'Term 1' })

    let s = initFlashcards(makeCards(2))
    s = nextCard(s)
    s = flipCard(s)
    expect(s.flipped).toBe(true)

    s = toggleTermFirst(s)
    expect(s.termFirst).toBe(false)
    expect(s.flipped).toBe(false)
    expect(s.index).toBe(1)

    s = toggleTermFirst(s)
    expect(s.termFirst).toBe(true)
    expect(s.flipped).toBe(false)
  })

  it('shuffles cards and restores exact original order when turned off, keeping star changes', () => {
    let s = initFlashcards(makeCards(4))
    s = nextCard(s)
    s = flipCard(s)

    // Deterministic rng = () => 0 cycles [0,1,2,3] -> [1,2,3,0]
    s = toggleShuffle(s, () => 0)
    expect(s.shuffled).toBe(true)
    expect(s.index).toBe(0)
    expect(s.flipped).toBe(false)
    expect(orderedCards(s).map((c) => c.id)).toEqual([101, 102, 103, 100])

    // Star card 103 while shuffled
    s = updateCardStar(s, 103, 1)
    expect(orderedCards(s).find((c) => c.id === 103)?.starred).toBe(1)

    // Turn shuffle off: back to [100, 101, 102, 103], star on 103 preserved
    s = toggleShuffle(s)
    expect(s.shuffled).toBe(false)
    expect(s.index).toBe(0)
    expect(s.flipped).toBe(false)
    expect(orderedCards(s).map((c) => c.id)).toEqual([100, 101, 102, 103])
    expect(orderedCards(s)[3].starred).toBe(1)
  })

  it('updates starred flag in place without resetting index or flip, and ignores unknown ids', () => {
    let s = initFlashcards(makeCards(3))
    s = nextCard(s)
    s = flipCard(s)

    const unchanged = updateCardStar(s, 999, 1)
    expect(unchanged).toBe(s)

    s = updateCardStar(s, 101, 1)
    expect(s.index).toBe(1)
    expect(s.flipped).toBe(true)
    expect(currentCard(s)?.starred).toBe(1)

    s = updateCardStar(s, 101, 0)
    expect(currentCard(s)?.starred).toBe(0)
  })
})
