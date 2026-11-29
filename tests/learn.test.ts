import { describe, expect, it } from 'vitest'
import type { Card } from '../src/shared/dbTypes'
import {
  advanceLearn,
  buildChoices,
  buildRounds,
  currentQuestion,
  initLearn,
  isTypedAnswerCorrect,
  learnProgress,
  normalizeAnswer,
  submitMcq,
  submitTyped
} from '../src/shared/learn'

function makeCard(id: number, term = `Term ${id}`, definition = `Def ${id}`): Card {
  return {
    id,
    set_id: 1,
    position: id - 1,
    term,
    definition,
    image_path: null,
    starred: 0
  }
}

function makeDeck(count: number): Card[] {
  return Array.from({ length: count }, (_, i) => makeCard(i + 1))
}

function makeRng(seed = 42): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

describe('normalizeAnswer and isTypedAnswerCorrect', () => {
  it('normalizes Latin and Cyrillic case, trims, collapses whitespace runs, and applies NFC', () => {
    expect(normalizeAnswer('  HeLLo   WoRLd \t\n ')).toBe('hello world')
    expect(normalizeAnswer('  ПРИВЕТ \t  МиР\n')).toBe('привет мир')
    // Decomposed Cyrillic й (и + combining breve) vs composed NFC й
    expect(normalizeAnswer('И\u0306огурт')).toBe(normalizeAnswer('йогурт'))
    // Decomposed Latin é (e + combining acute) vs composed NFC é
    expect(normalizeAnswer('cafe\u0301')).toBe(normalizeAnswer('CAFÉ'))
  })

  it('rejects empty or whitespace-only typed answers', () => {
    expect(isTypedAnswerCorrect('', 'Def 1')).toBe(false)
    expect(isTypedAnswerCorrect('   \t\n  ', 'Def 1')).toBe(false)
    expect(isTypedAnswerCorrect('   ', '   ')).toBe(false)
  })

  it('matches typed answers ignoring case and extra whitespace', () => {
    expect(isTypedAnswerCorrect('  d3  ', 'D3')).toBe(true)
    expect(isTypedAnswerCorrect('Векторная   сумма\nимпульсов', '  векторная сумма импульсов  ')).toBe(true)
    expect(isTypedAnswerCorrect('D1', 'D3')).toBe(false)
  })
})

describe('buildRounds', () => {
  it('returns an empty list for an empty set', () => {
    expect(buildRounds([])).toEqual([])
  })

  it.each([
    [1, [1]],
    [4, [4]],
    [6, [6]],
    [7, [7]],
    [8, [4, 4]],
    [9, [5, 4]],
    [10, [5, 5]],
    [12, [6, 6]],
    [13, [7, 6]],
    [14, [7, 7]],
    [15, [5, 5, 5]],
    [19, [7, 6, 6]]
  ])('chunks %i cards into rounds %j preserving every card once without mutating input', (count, expectedSizes) => {
    const deck = makeDeck(count)
    const snapshot = deck.map((c) => c.id)
    const rounds = buildRounds(deck)

    expect(rounds.map((r) => r.length)).toEqual(expectedSizes)
    expect(rounds.flat().map((c) => c.id)).toEqual(snapshot)
    expect(deck.map((c) => c.id)).toEqual(snapshot)

    if (count >= 10) {
      for (const round of rounds) {
        expect(round.length).toBeGreaterThanOrEqual(5)
        expect(round.length).toBeLessThanOrEqual(7)
      }
    }
  })
})

describe('buildChoices', () => {
  it('returns 4 unique options including target for sets of 4+ distinct cards', () => {
    const deck = makeDeck(10)
    const target = deck[2]
    const choices = buildChoices(target, deck, makeRng(7))

    expect(choices).toHaveLength(4)
    expect(choices).toContain(target.definition)
    expect(new Set(choices.map(normalizeAnswer)).size).toBe(4)
  })

  it('returns fewer options for 2-card and 3-card sets', () => {
    const two = makeDeck(2)
    const choices2 = buildChoices(two[0], two, makeRng(1))
    expect(choices2).toHaveLength(2)
    expect(choices2).toContain('Def 1')
    expect(choices2).toContain('Def 2')

    const three = makeDeck(3)
    const choices3 = buildChoices(three[1], three, makeRng(2))
    expect(choices3).toHaveLength(3)
    expect(choices3).toContain('Def 2')
    expect(new Set(choices3.map(normalizeAnswer)).size).toBe(3)
  })

  it('deduplicates identical definitions regardless of case or surrounding whitespace', () => {
    const cards = [
      makeCard(1, 'T1', 'Alpha'),
      makeCard(2, 'T2', '  alpha  '),
      makeCard(3, 'T3', 'Beta'),
      makeCard(4, 'T4', 'BETA'),
      makeCard(5, 'T5', 'Gamma')
    ]
    const choices = buildChoices(cards[0], cards, makeRng(3))

    expect(choices).toHaveLength(3)
    expect(choices).toContain('Alpha')
    expect(new Set(choices.map(normalizeAnswer))).toEqual(new Set(['alpha', 'beta', 'gamma']))
  })

  it('does not mutate the input pool', () => {
    const deck = makeDeck(6)
    const before = deck.map((c) => c.id)
    buildChoices(deck[0], deck, makeRng(11))
    expect(deck.map((c) => c.id)).toEqual(before)
  })
})

describe('Learn state machine', () => {
  it('finishes immediately for an empty set', () => {
    const state = initLearn([], 6, makeRng(1))
    expect(state.status).toBe('finished')
    expect(currentQuestion(state)).toBeNull()
    expect(learnProgress(state)).toMatchObject({
      totalCards: 0,
      masteredCount: 0,
      totalRounds: 0,
      roundNumber: 0,
      accuracy: 0,
      percent: 100
    })
  })

  it('skips MCQ and starts directly in written stage for a 1-card set or sets with < 2 distinct answers', () => {
    const rng = makeRng(5)
    let one = initLearn([makeCard(1, 'Solo', 'Only answer')], 6, rng)
    expect(one.status).toBe('asking')
    expect(currentQuestion(one)).toEqual({
      card: one.allCards[0],
      stage: 'written',
      choices: []
    })

    one = submitTyped(one, '  only   ANSWER ')
    expect(one.status).toBe('feedback')
    expect(one.feedback).toEqual({
      correct: true,
      submitted: '  only   ANSWER ',
      expected: 'Only answer',
      kind: 'written'
    })
    one = advanceLearn(one, rng)
    expect(one.status).toBe('finished')
    expect(learnProgress(one)).toMatchObject({
      masteredCount: 1,
      correctCount: 1,
      wrongCount: 0,
      accuracy: 100,
      percent: 100
    })

    const dupes = [makeCard(1, 'A', 'Same'), makeCard(2, 'B', '  same  ')]
    const dupState = initLearn(dupes, 6, rng)
    expect(currentQuestion(dupState)?.stage).toBe('written')
  })

  it('promotes correct MCQ to written, retries wrong answers later (not immediately), and masters written', () => {
    const deck = makeDeck(4)
    const rng = makeRng(13)
    let state = initLearn(deck, 6, rng)

    // Card 1 MCQ: answer wrong -> feedback stores details, stays in mcq, returns 2 positions later
    const q1 = currentQuestion(state)!
    expect(q1.card.id).toBe(1)
    expect(q1.stage).toBe('mcq')
    expect(q1.choices).toHaveLength(4)
    const wrongChoice = q1.choices.find((c) => c !== q1.card.definition)!

    state = submitMcq(state, wrongChoice)
    expect(state.status).toBe('feedback')
    expect(state.feedback).toEqual({
      correct: false,
      submitted: wrongChoice,
      expected: 'Def 1',
      kind: 'mcq'
    })
    expect(state.wrongCount).toBe(1)
    expect(state.correctCount).toBe(0)

    state = advanceLearn(state, rng)
    expect(state.status).toBe('asking')
    // Next card is Card 2, NOT Card 1 immediately
    expect(currentQuestion(state)?.card.id).toBe(2)
    expect(state.queue.map((item) => `${item.card.id}:${item.stage}`)).toEqual([
      '2:mcq',
      '3:mcq',
      '1:mcq',
      '4:mcq'
    ])

    // Answer Card 2 MCQ correctly -> promoted to written at end of queue
    state = submitMcq(state, 'Def 2')
    expect(state.feedback?.correct).toBe(true)
    state = advanceLearn(state, rng)
    expect(state.queue.map((item) => `${item.card.id}:${item.stage}`)).toEqual([
      '3:mcq',
      '1:mcq',
      '4:mcq',
      '2:written'
    ])

    // Answer Card 3 MCQ correctly
    state = advanceLearn(submitMcq(state, 'Def 3'), rng)
    // Card 1 returns in mcq stage
    expect(currentQuestion(state)?.card.id).toBe(1)
    expect(currentQuestion(state)?.stage).toBe('mcq')
    state = advanceLearn(submitMcq(state, 'Def 1'), rng)

    // Answer Card 4 MCQ correctly -> now all 4 are in written stage
    state = advanceLearn(submitMcq(state, 'Def 4'), rng)
    expect(state.queue.map((item) => `${item.card.id}:${item.stage}`)).toEqual([
      '2:written',
      '3:written',
      '1:written',
      '4:written'
    ])

    // Fail Card 2 in written stage -> stays written and re-queues 2 positions behind
    state = submitTyped(state, 'wrong')
    expect(state.feedback).toEqual({
      correct: false,
      submitted: 'wrong',
      expected: 'Def 2',
      kind: 'written'
    })
    expect(state.masteredCount).toBe(0)
    state = advanceLearn(state, rng)
    expect(state.queue.map((item) => `${item.card.id}:${item.stage}`)).toEqual([
      '3:written',
      '1:written',
      '2:written',
      '4:written'
    ])

    // Finish all 4 written cards correctly
    for (const expectedId of [3, 1, 2, 4]) {
      const q = currentQuestion(state)!
      expect(q.card.id).toBe(expectedId)
      expect(q.stage).toBe('written')
      state = submitTyped(state, `  def   ${expectedId} `)
      expect(state.feedback?.correct).toBe(true)
      state = advanceLearn(state, rng)
    }

    expect(state.status).toBe('finished')
    expect(currentQuestion(state)).toBeNull()
    expect(learnProgress(state)).toEqual({
      roundIndex: 0,
      roundNumber: 1,
      totalRounds: 1,
      masteredCount: 4,
      totalCards: 4,
      remainingInRound: 0,
      correctCount: 8,
      wrongCount: 2,
      accuracy: 80,
      percent: 100
    })
  })

  it('advances across multiple rounds cleanly until finished', () => {
    const deck = makeDeck(12)
    const rng = makeRng(99)
    let state = initLearn(deck, 6, rng)
    expect(learnProgress(state)).toMatchObject({
      roundNumber: 1,
      totalRounds: 2,
      totalCards: 12
    })

    // Complete round 1 (6 MCQ + 6 written = 12 steps)
    for (let step = 0; step < 12; step++) {
      const q = currentQuestion(state)!
      state = q.stage === 'mcq' ? submitMcq(state, q.card.definition) : submitTyped(state, q.card.definition)
      state = advanceLearn(state, rng)
    }

    expect(state.status).toBe('asking')
    expect(learnProgress(state)).toMatchObject({
      roundNumber: 2,
      totalRounds: 2,
      masteredCount: 6,
      remainingInRound: 6
    })
    expect(currentQuestion(state)?.card.id).toBe(7)

    // Complete round 2
    for (let step = 0; step < 12; step++) {
      const q = currentQuestion(state)!
      state = q.stage === 'mcq' ? submitMcq(state, q.card.definition) : submitTyped(state, q.card.definition)
      state = advanceLearn(state, rng)
    }

    expect(state.status).toBe('finished')
    expect(learnProgress(state)).toMatchObject({
      masteredCount: 12,
      totalCards: 12,
      correctCount: 24,
      wrongCount: 0,
      accuracy: 100,
      percent: 100
    })
  })
})
