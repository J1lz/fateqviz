import type { Card } from './dbTypes'
import { shuffle } from './shuffle'

export type LearnStage = 'mcq' | 'written'
export type LearnStatus = 'asking' | 'feedback' | 'finished'

export interface LearnQueueItem {
  readonly card: Card
  readonly stage: LearnStage
}

export interface LearnFeedback {
  readonly correct: boolean
  readonly submitted: string
  readonly expected: string
  readonly kind: LearnStage
}

export interface LearnQuestion {
  readonly card: Card
  readonly stage: LearnStage
  readonly choices: readonly string[]
}

export interface LearnProgress {
  readonly roundIndex: number
  readonly roundNumber: number
  readonly totalRounds: number
  readonly masteredCount: number
  readonly totalCards: number
  readonly remainingInRound: number
  readonly correctCount: number
  readonly wrongCount: number
  readonly accuracy: number
  readonly percent: number
}

export interface LearnState {
  readonly status: LearnStatus
  readonly allCards: readonly Card[]
  readonly rounds: readonly (readonly Card[])[]
  readonly roundIndex: number
  readonly queue: readonly LearnQueueItem[]
  readonly currentChoices: readonly string[]
  readonly initialStage: LearnStage
  readonly feedback: LearnFeedback | null
  readonly masteredCount: number
  readonly correctCount: number
  readonly wrongCount: number
}

const MIN_ROUND_SIZE = 5
const MAX_ROUND_SIZE = 7
const DEFAULT_ROUND_SIZE = 6
const MAX_CHOICES = 4
const RETRY_OFFSET = 2

/**
 * Normalizes a typed or choice answer for case- and whitespace-insensitive comparison:
 * Unicode NFC, trim leading/trailing whitespace, collapse internal whitespace runs
 * to a single space, and lowercase using locale-aware case folding.
 */
export function normalizeAnswer(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

/**
 * Checks whether a user's typed answer matches the expected definition.
 * Empty or whitespace-only input is always rejected.
 */
export function isTypedAnswerCorrect(input: string, expected: string): boolean {
  const normalizedInput = normalizeAnswer(input)
  if (normalizedInput.length === 0) return false
  return normalizedInput === normalizeAnswer(expected)
}

/**
 * Partitions cards into balanced rounds targeting 5 to 7 cards per round (default 6).
 *
 * Exact chunking rules:
 * - 0 cards -> []
 * - 1 to 7 cards -> single round containing all cards
 * - 8 or 9 cards -> 2 balanced rounds ([4, 4] or [5, 4]) to avoid a tiny remainder
 * - 10+ cards -> round count k is chosen closest to cards.length / clampedTarget
 *   within [ceil(n / 7), floor(n / 5)], guaranteeing every round has 5 to 7 cards.
 *   Cards are distributed sequentially with the first (n % k) rounds getting +1 card.
 */
export function buildRounds(cards: readonly Card[], roundSize: number = DEFAULT_ROUND_SIZE): Card[][] {
  const n = cards.length
  if (n === 0) return []
  if (n <= MAX_ROUND_SIZE) return [cards.slice()]

  const target = Math.min(MAX_ROUND_SIZE, Math.max(MIN_ROUND_SIZE, Math.floor(roundSize)))
  let roundCount: number
  if (n < MIN_ROUND_SIZE * 2) {
    roundCount = 2
  } else {
    const minRounds = Math.ceil(n / MAX_ROUND_SIZE)
    const maxRounds = Math.floor(n / MIN_ROUND_SIZE)
    roundCount = Math.min(maxRounds, Math.max(minRounds, Math.round(n / target)))
  }

  const baseSize = Math.floor(n / roundCount)
  const remainder = n % roundCount
  const rounds: Card[][] = []
  let offset = 0
  for (let i = 0; i < roundCount; i++) {
    const size = baseSize + (i < remainder ? 1 : 0)
    rounds.push(cards.slice(offset, offset + size))
    offset += size
  }
  return rounds
}

/**
 * Builds up to 4 unique answer options for multiple choice:
 * the target card's definition plus up to 3 distinct distractor definitions from pool,
 * deduplicated by normalizeAnswer, then shuffled with Fisher-Yates.
 */
export function buildChoices(
  target: Card,
  pool: readonly Card[],
  rng: () => number = Math.random
): string[] {
  const targetNorm = normalizeAnswer(target.definition)
  const seen = new Set<string>([targetNorm])
  const distractors: string[] = []

  for (const card of pool) {
    const norm = normalizeAnswer(card.definition)
    if (norm.length === 0 || seen.has(norm)) continue
    seen.add(norm)
    distractors.push(card.definition)
  }

  const picked = shuffle(distractors, rng).slice(0, MAX_CHOICES - 1)
  return shuffle([target.definition, ...picked], rng)
}

function hasMultipleDistinctOptions(cards: readonly Card[]): boolean {
  const seen = new Set<string>()
  for (const card of cards) {
    const norm = normalizeAnswer(card.definition)
    if (norm.length > 0) seen.add(norm)
    if (seen.size >= 2) return true
  }
  return false
}

function buildRoundQueue(round: readonly Card[], initialStage: LearnStage): LearnQueueItem[] {
  return round.map((card) => ({ card, stage: initialStage }))
}

function choicesForHead(
  queue: readonly LearnQueueItem[],
  allCards: readonly Card[],
  rng: () => number
): string[] {
  if (queue.length === 0 || queue[0].stage !== 'mcq') return []
  return buildChoices(queue[0].card, allCards, rng)
}

/**
 * Initializes a Learn session from a set's cards.
 * Starts cards in 'mcq' when at least 2 distinct definitions exist; otherwise skips MCQ
 * and starts directly in 'written' so a 1-option multiple choice question never appears.
 */
export function initLearn(
  cards: readonly Card[],
  roundSize: number = DEFAULT_ROUND_SIZE,
  rng: () => number = Math.random
): LearnState {
  const allCards = cards.slice()
  const rounds = buildRounds(allCards, roundSize)
  const initialStage: LearnStage = hasMultipleDistinctOptions(allCards) ? 'mcq' : 'written'

  if (rounds.length === 0) {
    return {
      status: 'finished',
      allCards,
      rounds,
      roundIndex: 0,
      queue: [],
      currentChoices: [],
      initialStage,
      feedback: null,
      masteredCount: 0,
      correctCount: 0,
      wrongCount: 0
    }
  }

  const queue = buildRoundQueue(rounds[0], initialStage)
  return {
    status: 'asking',
    allCards,
    rounds,
    roundIndex: 0,
    queue,
    currentChoices: choicesForHead(queue, allCards, rng),
    initialStage,
    feedback: null,
    masteredCount: 0,
    correctCount: 0,
    wrongCount: 0
  }
}

export function currentQuestion(state: LearnState): LearnQuestion | null {
  if (state.status === 'finished' || state.queue.length === 0) return null
  const head = state.queue[0]
  return {
    card: head.card,
    stage: head.stage,
    choices: state.currentChoices
  }
}

export function submitMcq(state: LearnState, choice: string): LearnState {
  if (state.status !== 'asking' || state.queue.length === 0) return state
  const head = state.queue[0]
  if (head.stage !== 'mcq') return state

  const expected = head.card.definition
  const correct = normalizeAnswer(choice) === normalizeAnswer(expected)

  return {
    ...state,
    status: 'feedback',
    feedback: {
      correct,
      submitted: choice,
      expected,
      kind: 'mcq'
    },
    correctCount: state.correctCount + (correct ? 1 : 0),
    wrongCount: state.wrongCount + (correct ? 0 : 1)
  }
}

export function submitTyped(state: LearnState, input: string): LearnState {
  if (state.status !== 'asking' || state.queue.length === 0) return state
  const head = state.queue[0]
  if (head.stage !== 'written') return state

  const expected = head.card.definition
  const correct = isTypedAnswerCorrect(input, expected)

  return {
    ...state,
    status: 'feedback',
    feedback: {
      correct,
      submitted: input,
      expected,
      kind: 'written'
    },
    masteredCount: state.masteredCount + (correct ? 1 : 0),
    correctCount: state.correctCount + (correct ? 1 : 0),
    wrongCount: state.wrongCount + (correct ? 0 : 1)
  }
}

export function advanceLearn(state: LearnState, rng: () => number = Math.random): LearnState {
  if (state.status !== 'feedback' || !state.feedback || state.queue.length === 0) return state

  const [head, ...rest] = state.queue
  let nextQueue: LearnQueueItem[]

  if (state.feedback.correct) {
    if (head.stage === 'mcq') {
      nextQueue = [...rest, { card: head.card, stage: 'written' }]
    } else {
      nextQueue = rest
    }
  } else {
    const insertAt = Math.min(rest.length, RETRY_OFFSET)
    nextQueue = [...rest.slice(0, insertAt), head, ...rest.slice(insertAt)]
  }

  if (nextQueue.length === 0) {
    const nextRoundIndex = state.roundIndex + 1
    if (nextRoundIndex < state.rounds.length) {
      const roundQueue = buildRoundQueue(state.rounds[nextRoundIndex], state.initialStage)
      return {
        ...state,
        status: 'asking',
        roundIndex: nextRoundIndex,
        queue: roundQueue,
        currentChoices: choicesForHead(roundQueue, state.allCards, rng),
        feedback: null
      }
    }
    return {
      ...state,
      status: 'finished',
      queue: [],
      currentChoices: [],
      feedback: null
    }
  }

  return {
    ...state,
    status: 'asking',
    queue: nextQueue,
    currentChoices: choicesForHead(nextQueue, state.allCards, rng),
    feedback: null
  }
}

export function learnProgress(state: LearnState): LearnProgress {
  const totalCards = state.allCards.length
  const totalRounds = state.rounds.length
  const attempts = state.correctCount + state.wrongCount
  const accuracy = attempts === 0 ? 0 : Math.round((state.correctCount / attempts) * 100)
  const percent = totalCards === 0 ? 100 : Math.round((state.masteredCount / totalCards) * 100)

  return {
    roundIndex: state.roundIndex,
    roundNumber: totalRounds === 0 ? 0 : state.roundIndex + 1,
    totalRounds,
    masteredCount: state.masteredCount,
    totalCards,
    remainingInRound: state.queue.length,
    correctCount: state.correctCount,
    wrongCount: state.wrongCount,
    accuracy,
    percent
  }
}
