import { describe, expect, it } from 'vitest'
import type { Card } from '../src/shared/dbTypes'
import { normalizeAnswer } from '../src/shared/learn'
import {
  ALL_TEST_TYPES,
  generateTest,
  gradeTest,
  hasEnabledTypes,
  type TestAnswers,
  type TestQuestion
} from '../src/shared/testgen'

function makeCards(n: number): Card[] {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    set_id: 1,
    position: i,
    term: `Term ${i + 1}`,
    definition: `Definition ${i + 1}`,
    image_path: null,
    starred: 0
  }))
}

function seededRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

function collectCardIds(items: readonly TestQuestion[]): number[] {
  const ids: number[] = []
  for (const q of items) {
    if (q.type === 'matching') {
      for (const p of q.pairs) ids.push(p.card.id)
    } else {
      ids.push(q.card.id)
    }
  }
  return ids
}

describe('testgen', () => {
  it('hasEnabledTypes checks valid question types', () => {
    expect(hasEnabledTypes([])).toBe(false)
    expect(hasEnabledTypes(['mcq'])).toBe(true)
    expect(hasEnabledTypes(ALL_TEST_TYPES)).toBe(true)
  })

  it('returns an empty test for an empty card list', () => {
    const test = generateTest([], { count: 10, types: ALL_TEST_TYPES }, seededRng(1))
    expect(test.items).toEqual([])
    expect(test.totalItems).toBe(0)
    const graded = gradeTest(test, {})
    expect(graded).toEqual({ score: 0, total: 0, percent: 0, items: [], wrongItems: [] })
  })

  it('builds a 10-item test from a 12-card set with unique cards, all 4 types, and no input mutation', () => {
    const cards = makeCards(12)
    const snapshot = JSON.stringify(cards)
    const test = generateTest(cards, { count: 10, types: ALL_TEST_TYPES }, seededRng(42))

    expect(JSON.stringify(cards)).toBe(snapshot)
    expect(test.totalItems).toBe(10)

    const testedIds = collectCardIds(test.items)
    expect(testedIds).toHaveLength(10)
    expect(new Set(testedIds).size).toBe(10)

    const representedTypes = new Set(test.items.map((q) => q.type))
    expect(representedTypes).toEqual(new Set(ALL_TEST_TYPES))
  })

  it('clamps requested count to [1, cards.length]', () => {
    const cards = makeCards(5)
    expect(generateTest(cards, { count: 0, types: ['written'] }, seededRng(2)).totalItems).toBe(1)
    expect(generateTest(cards, { count: -7, types: ['written'] }, seededRng(3)).totalItems).toBe(1)
    expect(generateTest(cards, { count: 50, types: ['written'] }, seededRng(4)).totalItems).toBe(5)
  })

  it('produces unique distractors in MCQ and handles 1, 2, 3 cards and duplicate definitions', () => {
    const twelve = makeCards(12)
    const mcqTest = generateTest(twelve, { count: 10, types: ['mcq'] }, seededRng(7))
    for (const q of mcqTest.items) {
      expect(q.type).toBe('mcq')
      if (q.type === 'mcq') {
        expect(q.choices).toHaveLength(4)
        expect(new Set(q.choices.map(normalizeAnswer)).size).toBe(q.choices.length)
        expect(q.choices).toContain(q.expected)
      }
    }

    // 2 and 3 cards produce 2 and 3 unique choices cleanly
    const two = generateTest(makeCards(2), { count: 2, types: ['mcq'] }, seededRng(8))
    for (const q of two.items) {
      expect(q.type).toBe('mcq')
      if (q.type === 'mcq') {
        expect(q.choices).toHaveLength(2)
        expect(new Set(q.choices.map(normalizeAnswer)).size).toBe(2)
      }
    }

    const three = generateTest(makeCards(3), { count: 3, types: ['mcq'] }, seededRng(9))
    for (const q of three.items) {
      expect(q.type).toBe('mcq')
      if (q.type === 'mcq') {
        expect(q.choices).toHaveLength(3)
        expect(new Set(q.choices.map(normalizeAnswer)).size).toBe(3)
      }
    }

    // 1 card or duplicate definitions gracefully fall back to written
    const one = generateTest(makeCards(1), { count: 1, types: ['mcq', 'truefalse', 'matching'] }, seededRng(10))
    expect(one.totalItems).toBe(1)
    expect(one.items[0].type).toBe('written')

    const dupDefs = makeCards(4).map((c) => ({ ...c, definition: 'Same Def' }))
    const dupTest = generateTest(dupDefs, { count: 4, types: ['mcq', 'truefalse', 'matching'] }, seededRng(11))
    expect(dupTest.totalItems).toBe(4)
    expect(dupTest.items.every((q) => q.type === 'written')).toBe(true)
  })

  it('generates consistent true/false questions matching shownDefinition against card.definition', () => {
    const cards = makeCards(10)
    const test = generateTest(cards, { count: 10, types: ['truefalse'] }, seededRng(15))
    expect(test.totalItems).toBe(10)
    let sawTrue = false
    let sawFalse = false
    for (const q of test.items) {
      expect(q.type).toBe('truefalse')
      if (q.type === 'truefalse') {
        const matches = normalizeAnswer(q.shownDefinition) === normalizeAnswer(q.card.definition)
        expect(q.isTrue).toBe(matches)
        if (q.isTrue) sawTrue = true
        else sawFalse = true
      }
    }
    expect(sawTrue).toBe(true)
    expect(sawFalse).toBe(true)
  })

  it('generates matching blocks and grades per pair, falling back cleanly when matching has 1 card', () => {
    const cards = makeCards(7)
    const matchOnly = generateTest(cards, { count: 7, types: ['matching'] }, seededRng(21))
    expect(matchOnly.totalItems).toBe(7)
    expect(matchOnly.items.every((q) => q.type === 'matching')).toBe(true)
    for (const q of matchOnly.items) {
      if (q.type === 'matching') {
        expect(q.pairs.length).toBeGreaterThanOrEqual(2)
        expect(q.pairs.length).toBeLessThanOrEqual(5)
        expect(new Set(q.options.map(normalizeAnswer)).size).toBe(q.options.length)
        for (const pair of q.pairs) {
          expect(q.options).toContain(pair.expected)
        }
      }
    }

    // 1-card count with matching enabled falls back to written
    const singleMatch = generateTest(cards, { count: 1, types: ['matching'] }, seededRng(22))
    expect(singleMatch.totalItems).toBe(1)
    expect(singleMatch.items[0].type).toBe('written')
  })

  it('grades all 4 types accurately with normalization, unanswered items, and wrong-answer details', () => {
    const cards = makeCards(12)
    const test = generateTest(cards, { count: 10, types: ALL_TEST_TYPES }, seededRng(99))
    const answers: TestAnswers = {}
    const mutable: Record<string, string> = {}

    let expectedScore = 0
    let wrongCount = 0

    for (const q of test.items) {
      if (q.type === 'mcq') {
        if (wrongCount === 0) {
          // Intentionally wrong MCQ
          mutable[q.id] = q.choices.find((c) => c !== q.expected)!
          wrongCount++
        } else {
          mutable[q.id] = q.expected
          expectedScore++
        }
      } else if (q.type === 'truefalse') {
        if (wrongCount === 1) {
          // Intentionally wrong True/False
          mutable[q.id] = q.isTrue ? 'false' : 'true'
          wrongCount++
        } else {
          mutable[q.id] = q.isTrue ? 'true' : 'false'
          expectedScore++
        }
      } else if (q.type === 'written') {
        if (wrongCount === 2) {
          // Leave unanswered -> counts wrong
          wrongCount++
        } else {
          // Mixed case + extra whitespace -> counts right
          mutable[q.id] = `  ${q.expected.toUpperCase()}  `
          expectedScore++
        }
      } else {
        q.pairs.forEach((p, idx) => {
          if (idx === 0) {
            // Wrong matching pair
            mutable[p.id] = q.options.find((o) => o !== p.expected)!
            wrongCount++
          } else {
            mutable[p.id] = p.expected
            expectedScore++
          }
        })
      }
    }

    Object.assign(answers, mutable)
    const res = gradeTest(test, answers)
    expect(res.total).toBe(10)
    expect(res.score).toBe(expectedScore)
    expect(res.percent).toBe(Math.round((expectedScore / 10) * 100))
    expect(res.wrongItems).toHaveLength(10 - expectedScore)

    const wrongTf = res.wrongItems.find((w) => w.type === 'truefalse')
    expect(wrongTf).toBeDefined()
    expect(wrongTf!.expectedLabel).toContain(wrongTf!.expected)
    expect(wrongTf!.expectedLabel).toMatch(/^(True|False) \(/)

    const wrongWritten = res.wrongItems.find((w) => w.type === 'written')
    expect(wrongWritten).toBeDefined()
    expect(wrongWritten!.submitted).toBe('')
    expect(wrongWritten!.expectedLabel).toBe(wrongWritten!.expected)
  })
})
