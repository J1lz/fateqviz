import type { Card } from '../../../shared/dbTypes'
import { shuffle } from '../../../shared/shuffle'

export interface FlashcardsState {
  readonly original: readonly Card[]
  readonly order: readonly number[]
  readonly index: number
  readonly flipped: boolean
  readonly shuffled: boolean
  readonly termFirst: boolean
}

export interface InitFlashcardsOptions {
  shuffle?: boolean
  rng?: () => number
}

export function initFlashcards(cards: readonly Card[], options: InitFlashcardsOptions = {}): FlashcardsState {
  const original = cards.map((c) => ({ ...c }))
  const baseOrder = original.map((_, i) => i)
  const shuffled = options.shuffle === true
  const order = shuffled ? shuffle(baseOrder, options.rng) : baseOrder
  return {
    original,
    order,
    index: 0,
    flipped: false,
    shuffled,
    termFirst: true
  }
}

export function currentCard(state: FlashcardsState): Card | null {
  if (state.order.length === 0) return null
  const origIdx = state.order[state.index]
  return origIdx === undefined ? null : (state.original[origIdx] ?? null)
}

export function orderedCards(state: FlashcardsState): Card[] {
  return state.order.map((i) => state.original[i])
}

export function cardFaces(card: Card, termFirst: boolean): { prompt: string; answer: string } {
  return termFirst
    ? { prompt: card.term, answer: card.definition }
    : { prompt: card.definition, answer: card.term }
}

export function canPrev(state: FlashcardsState): boolean {
  return state.order.length > 0 && state.index > 0
}

export function canNext(state: FlashcardsState): boolean {
  return state.order.length > 0 && state.index < state.order.length - 1
}

export function nextCard(state: FlashcardsState): FlashcardsState {
  if (state.order.length === 0) return state
  const target = Math.min(state.order.length - 1, Math.max(0, state.index + 1))
  if (target === state.index) return state
  return { ...state, index: target, flipped: false }
}

export function prevCard(state: FlashcardsState): FlashcardsState {
  if (state.order.length === 0) return state
  const target = Math.min(state.order.length - 1, Math.max(0, state.index - 1))
  if (target === state.index) return state
  return { ...state, index: target, flipped: false }
}

export function flipCard(state: FlashcardsState): FlashcardsState {
  if (state.order.length === 0) return state
  return { ...state, flipped: !state.flipped }
}

export function toggleShuffle(state: FlashcardsState, rng: () => number = Math.random): FlashcardsState {
  const baseOrder = state.original.map((_, i) => i)
  if (state.shuffled) {
    return {
      ...state,
      order: baseOrder,
      index: 0,
      flipped: false,
      shuffled: false
    }
  }
  return {
    ...state,
    order: shuffle(baseOrder, rng),
    index: 0,
    flipped: false,
    shuffled: true
  }
}

export function toggleTermFirst(state: FlashcardsState): FlashcardsState {
  return {
    ...state,
    termFirst: !state.termFirst,
    flipped: false
  }
}

export function updateCardStar(state: FlashcardsState, cardId: number, starred: 0 | 1): FlashcardsState {
  let found = false
  const original = state.original.map((c) => {
    if (c.id !== cardId) return c
    found = true
    return { ...c, starred }
  })
  if (!found) return state
  return { ...state, original }
}

export const FLASHCARD_SWIPE_MIN_PX = 56
export const FLASHCARD_SWIPE_RATIO = 1.5

export function classifyFlashcardSwipe(dx: number, dy: number): 'next' | 'prev' | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null
  const absX = Math.abs(dx)
  const absY = Math.abs(dy)
  if (absX < FLASHCARD_SWIPE_MIN_PX) return null
  if (absX <= absY * FLASHCARD_SWIPE_RATIO) return null
  return dx < 0 ? 'next' : 'prev'
}
