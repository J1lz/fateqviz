import type { Card } from './dbTypes'
import { buildChoices, isTypedAnswerCorrect, normalizeAnswer } from './learn'
import { shuffle } from './shuffle'

export type TestQuestionType = 'mcq' | 'truefalse' | 'written' | 'matching'

export const ALL_TEST_TYPES: readonly TestQuestionType[] = ['mcq', 'truefalse', 'written', 'matching']

const VALID_TYPE_SET = new Set<string>(ALL_TEST_TYPES)
const MIN_MATCHING_SIZE = 2
const MAX_MATCHING_SIZE = 5

export interface TestConfig {
  readonly count: number
  readonly types: readonly TestQuestionType[]
}

export interface TestMcqQuestion {
  readonly id: string
  readonly type: 'mcq'
  readonly card: Card
  readonly prompt: string
  readonly choices: readonly string[]
  readonly expected: string
}

export interface TestTrueFalseQuestion {
  readonly id: string
  readonly type: 'truefalse'
  readonly card: Card
  readonly prompt: string
  readonly shownDefinition: string
  readonly isTrue: boolean
  readonly expected: string
}

export interface TestWrittenQuestion {
  readonly id: string
  readonly type: 'written'
  readonly card: Card
  readonly prompt: string
  readonly expected: string
}

export interface TestMatchingPair {
  readonly id: string
  readonly card: Card
  readonly term: string
  readonly expected: string
}

export interface TestMatchingQuestion {
  readonly id: string
  readonly type: 'matching'
  readonly pairs: readonly TestMatchingPair[]
  readonly options: readonly string[]
}

export type TestQuestion =
  | TestMcqQuestion
  | TestTrueFalseQuestion
  | TestWrittenQuestion
  | TestMatchingQuestion

export interface GeneratedTest {
  readonly items: readonly TestQuestion[]
  readonly totalItems: number
}

export type TestAnswers = Readonly<Record<string, string>>

export interface GradeLabels {
  readonly trueLabel?: string
  readonly falseLabel?: string
  readonly emptyLabel?: string
}

export interface GradedItem {
  readonly id: string
  readonly questionId: string
  readonly type: TestQuestionType
  readonly card: Card
  readonly prompt: string
  readonly shownDefinition?: string
  readonly isTrue?: boolean
  readonly submitted: string
  readonly submittedLabel: string
  readonly expected: string
  readonly expectedLabel: string
  readonly correct: boolean
}

export interface TestResult {
  readonly score: number
  readonly total: number
  readonly percent: number
  readonly items: readonly GradedItem[]
  readonly wrongItems: readonly GradedItem[]
}

function sanitizeTypes(types: readonly TestQuestionType[]): TestQuestionType[] {
  const seen = new Set<TestQuestionType>()
  const out: TestQuestionType[] = []
  for (const type of types) {
    if (VALID_TYPE_SET.has(type) && !seen.has(type)) {
      seen.add(type)
      out.push(type)
    }
  }
  return out
}

export function hasEnabledTypes(types: readonly TestQuestionType[]): boolean {
  return sanitizeTypes(types).length > 0
}

function countDistinctDefinitions(cards: readonly Card[]): number {
  const seen = new Set<string>()
  for (const card of cards) {
    const norm = normalizeAnswer(card.definition)
    if (norm.length > 0) seen.add(norm)
  }
  return seen.size
}

function splitMatchingSizes(n: number): number[] {
  if (n < MIN_MATCHING_SIZE) return []
  if (n <= MAX_MATCHING_SIZE) return [n]
  const blockCount = Math.ceil(n / MAX_MATCHING_SIZE)
  const base = Math.floor(n / blockCount)
  const rem = n % blockCount
  const sizes: number[] = []
  for (let i = 0; i < blockCount; i++) {
    sizes.push(base + (i < rem ? 1 : 0))
  }
  return sizes
}

function buildTrueFalse(
  id: string,
  card: Card,
  allCards: readonly Card[],
  rng: () => number
): TestTrueFalseQuestion | TestWrittenQuestion {
  const targetNorm = normalizeAnswer(card.definition)
  const seen = new Set<string>([targetNorm])
  const distractors: string[] = []
  for (const other of allCards) {
    const norm = normalizeAnswer(other.definition)
    if (norm.length === 0 || seen.has(norm)) continue
    seen.add(norm)
    distractors.push(other.definition)
  }

  if (distractors.length === 0) {
    return {
      id,
      type: 'written',
      card,
      prompt: card.term,
      expected: card.definition
    }
  }

  const isTrue = rng() < 0.5
  const shownDefinition = isTrue ? card.definition : shuffle(distractors, rng)[0]
  return {
    id,
    type: 'truefalse',
    card,
    prompt: card.term,
    shownDefinition,
    isTrue,
    expected: card.definition
  }
}

function buildMcq(
  id: string,
  card: Card,
  allCards: readonly Card[],
  rng: () => number
): TestMcqQuestion | TestWrittenQuestion {
  const choices = buildChoices(card, allCards, rng)
  if (choices.length < 2) {
    return {
      id,
      type: 'written',
      card,
      prompt: card.term,
      expected: card.definition
    }
  }
  return {
    id,
    type: 'mcq',
    card,
    prompt: card.term,
    choices,
    expected: card.definition
  }
}

function buildSingleQuestion(
  id: string,
  type: Exclude<TestQuestionType, 'matching'>,
  card: Card,
  allCards: readonly Card[],
  rng: () => number
): TestMcqQuestion | TestTrueFalseQuestion | TestWrittenQuestion {
  if (type === 'mcq') return buildMcq(id, card, allCards, rng)
  if (type === 'truefalse') return buildTrueFalse(id, card, allCards, rng)
  return {
    id,
    type: 'written',
    card,
    prompt: card.term,
    expected: card.definition
  }
}

function buildMatchingBlock(
  id: string,
  blockCards: readonly Card[],
  rng: () => number
): TestMatchingQuestion | null {
  if (blockCards.length < MIN_MATCHING_SIZE) return null
  const seen = new Set<string>()
  const uniqueDefs: string[] = []
  for (const card of blockCards) {
    const norm = normalizeAnswer(card.definition)
    if (norm.length === 0 || seen.has(norm)) continue
    seen.add(norm)
    uniqueDefs.push(card.definition)
  }
  if (uniqueDefs.length < MIN_MATCHING_SIZE) return null

  const pairs: TestMatchingPair[] = blockCards.map((card, idx) => ({
    id: `${id}-p-${idx + 1}`,
    card,
    term: card.term,
    expected: card.definition
  }))

  return {
    id,
    type: 'matching',
    pairs,
    options: shuffle(uniqueDefs, rng)
  }
}

/**
 * Generates a test from a set of cards without mutating the input array.
 * Each selected card appears at most once; totalItems always equals the clamped target count.
 */
export function generateTest(
  cards: readonly Card[],
  config: TestConfig,
  rng: () => number = Math.random
): GeneratedTest {
  if (cards.length === 0) {
    return { items: [], totalItems: 0 }
  }

  const rawCount = Number.isFinite(config.count) ? Math.floor(config.count) : cards.length
  const targetCount = Math.min(cards.length, Math.max(1, rawCount))
  const selected = shuffle(cards, rng).slice(0, targetCount)

  const requestedTypes = sanitizeTypes(config.types)
  const enabledTypes = requestedTypes.length > 0 ? requestedTypes : [...ALL_TEST_TYPES]
  const hasDistractors = countDistinctDefinitions(cards) >= 2
  const effectiveTypes: TestQuestionType[] = hasDistractors ? enabledTypes : ['written']

  const wantsMatching = effectiveTypes.includes('matching')
  const otherTypes = effectiveTypes.filter((t): t is Exclude<TestQuestionType, 'matching'> => t !== 'matching')

  let matchCount = 0
  if (wantsMatching && targetCount >= MIN_MATCHING_SIZE) {
    if (otherTypes.length === 0) {
      matchCount = targetCount
    } else if (targetCount >= otherTypes.length + MIN_MATCHING_SIZE) {
      const ideal = Math.max(MIN_MATCHING_SIZE, Math.round(targetCount / effectiveTypes.length))
      matchCount = Math.min(ideal, targetCount - otherTypes.length)
    } else {
      matchCount = MIN_MATCHING_SIZE
    }
  }

  const singleCards = selected.slice(0, targetCount - matchCount)
  const matchCards = selected.slice(targetCount - matchCount)

  const fallbackSingleTypes: Exclude<TestQuestionType, 'matching'>[] =
    otherTypes.length > 0 ? otherTypes : ['written']

  const items: TestQuestion[] = []
  let qIndex = 0
  const nextId = () => `q-${++qIndex}`

  for (let i = 0; i < singleCards.length; i++) {
    const type = fallbackSingleTypes[i % fallbackSingleTypes.length]
    items.push(buildSingleQuestion(nextId(), type, singleCards[i], cards, rng))
  }

  if (matchCards.length > 0) {
    const sizes = splitMatchingSizes(matchCards.length)
    let offset = 0
    let fallbackIdx = singleCards.length
    for (const size of sizes) {
      const slice = matchCards.slice(offset, offset + size)
      offset += size
      const block = buildMatchingBlock(nextId(), slice, rng)
      if (block) {
        items.push(block)
      } else {
        // Undo the unused question id increment and fall back each card individually.
        qIndex--
        for (const card of slice) {
          const type = fallbackSingleTypes[fallbackIdx % fallbackSingleTypes.length]
          fallbackIdx++
          items.push(buildSingleQuestion(nextId(), type, card, cards, rng))
        }
      }
    }
  }

  const totalItems = items.reduce(
    (sum, item) => sum + (item.type === 'matching' ? item.pairs.length : 1),
    0
  )

  return { items, totalItems }
}

/**
 * Grades a generated test against user answers. Unanswered items grade as incorrect.
 */
export function gradeTest(
  test: GeneratedTest,
  answers: TestAnswers,
  labels: GradeLabels = {}
): TestResult {
  const trueLabel = labels.trueLabel ?? 'True'
  const falseLabel = labels.falseLabel ?? 'False'
  const emptyLabel = labels.emptyLabel ?? ''

  const graded: GradedItem[] = []

  for (const question of test.items) {
    if (question.type === 'mcq') {
      const submitted = answers[question.id] ?? ''
      const correct =
        submitted.trim().length > 0 &&
        normalizeAnswer(submitted) === normalizeAnswer(question.expected)
      graded.push({
        id: question.id,
        questionId: question.id,
        type: 'mcq',
        card: question.card,
        prompt: question.prompt,
        submitted,
        submittedLabel: submitted.trim() || emptyLabel,
        expected: question.expected,
        expectedLabel: question.expected,
        correct
      })
    } else if (question.type === 'truefalse') {
      const submitted = answers[question.id] ?? ''
      const correct =
        (submitted === 'true' && question.isTrue) ||
        (submitted === 'false' && !question.isTrue)
      const submittedLabel =
        submitted === 'true' ? trueLabel : submitted === 'false' ? falseLabel : emptyLabel
      const truthWord = question.isTrue ? trueLabel : falseLabel
      graded.push({
        id: question.id,
        questionId: question.id,
        type: 'truefalse',
        card: question.card,
        prompt: question.prompt,
        shownDefinition: question.shownDefinition,
        isTrue: question.isTrue,
        submitted,
        submittedLabel,
        expected: question.expected,
        expectedLabel: `${truthWord} (${question.expected})`,
        correct
      })
    } else if (question.type === 'written') {
      const submitted = answers[question.id] ?? ''
      const correct = isTypedAnswerCorrect(submitted, question.expected)
      graded.push({
        id: question.id,
        questionId: question.id,
        type: 'written',
        card: question.card,
        prompt: question.prompt,
        submitted,
        submittedLabel: submitted.trim() || emptyLabel,
        expected: question.expected,
        expectedLabel: question.expected,
        correct
      })
    } else {
      for (const pair of question.pairs) {
        const submitted = answers[pair.id] ?? ''
        const correct =
          submitted.trim().length > 0 &&
          normalizeAnswer(submitted) === normalizeAnswer(pair.expected)
        graded.push({
          id: pair.id,
          questionId: question.id,
          type: 'matching',
          card: pair.card,
          prompt: pair.term,
          submitted,
          submittedLabel: submitted.trim() || emptyLabel,
          expected: pair.expected,
          expectedLabel: pair.expected,
          correct
        })
      }
    }
  }

  const score = graded.filter((item) => item.correct).length
  const total = test.totalItems
  const percent = total === 0 ? 0 : Math.round((score / total) * 100)
  const wrongItems = graded.filter((item) => !item.correct)

  return {
    score,
    total,
    percent,
    items: graded,
    wrongItems
  }
}
