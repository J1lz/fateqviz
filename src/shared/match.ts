import type { Lang } from './plural'
import { shuffle } from './shuffle'

export const MIN_MATCH_CARDS = 2
export const MAX_MATCH_PAIRS = 6
export const MISMATCH_PENALTY_MS = 1000

export type MatchTileKind = 'term' | 'definition'

export interface MatchCardInput {
  id: number
  term: string
  definition: string
}

export interface MatchTile {
  id: string
  cardId: number
  kind: MatchTileKind
  text: string
}

export interface MatchSessionResult {
  sessionId: number
  elapsedMs: number
  bestMs: number
  isNewBest: boolean
}

// Selects up to maxPairs unique cards, builds 2 tiles per card (term + definition),
// and shuffles the resulting tiles deterministically when rng is supplied.
export function buildMatchRound(
  cards: readonly MatchCardInput[],
  maxPairs: number = MAX_MATCH_PAIRS,
  rng: () => number = Math.random
): MatchTile[] {
  const seen = new Set<number>()
  const unique: MatchCardInput[] = []
  for (const c of cards) {
    if (seen.has(c.id)) continue
    seen.add(c.id)
    unique.push(c)
  }

  const cap = Number.isFinite(maxPairs) ? Math.floor(maxPairs) : MAX_MATCH_PAIRS
  const pairCount = Math.min(unique.length, Math.max(0, cap))
  if (pairCount < MIN_MATCH_CARDS) return []

  const chosen = shuffle(unique, rng).slice(0, pairCount)
  const tiles: MatchTile[] = []
  for (const c of chosen) {
    tiles.push({ id: `${c.id}:term`, cardId: c.id, kind: 'term', text: c.term })
    tiles.push({ id: `${c.id}:definition`, cardId: c.id, kind: 'definition', text: c.definition })
  }
  return shuffle(tiles, rng)
}

export function isMatchPair(first: MatchTile, second: MatchTile): boolean {
  return first.id !== second.id && first.cardId === second.cardId && first.kind !== second.kind
}

export function isNewBestTime(elapsedMs: number, previousBestMs: number | null): boolean {
  return previousBestMs === null || elapsedMs < previousBestMs
}

export function formatMatchTime(ms: number, lang: Lang): string {
  const safeMs = Number.isFinite(ms) && ms > 0 ? ms : 0
  const totalTenths = Math.round(safeMs / 100)
  if (totalTenths < 600) {
    const secs = Math.floor(totalTenths / 10)
    const tenths = totalTenths % 10
    const unit = lang === 'ru' ? 'с' : 's'
    return `${secs}.${tenths} ${unit}`
  }
  const mins = Math.floor(totalTenths / 600)
  const remTenths = totalTenths % 600
  const secs = Math.floor(remTenths / 10)
  const tenths = remTenths % 10
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`
}
