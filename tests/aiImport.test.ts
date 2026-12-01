import { describe, expect, it } from 'vitest'
import { buildAiImportPrompt, looksLikeJsonImport, parseAiSetJson } from '../src/shared/aiImport'
import { LIMITS } from '../src/shared/dbTypes'
import { exportSetToJson } from '../src/shared/exportSet'
import { MAX_IMPORT_CARDS } from '../src/shared/parseCards'

describe('buildAiImportPrompt', () => {
  it('wraps RU prompt in guillemets and ends with dot divider and trailing blank lines', () => {
    const prompt = buildAiImportPrompt('ru')
    expect(prompt.startsWith('«')).toBe(true)
    expect(prompt.endsWith('»\n\n..........\n\n')).toBe(true)
    expect(prompt).toContain('готовый файл .json (UTF-8)')
    expect(prompt).toContain('```json')
    expect(prompt).toContain('"format": "fateqviz-set"')
    expect(prompt).toContain('"version": 1')
    expect(prompt).toContain('"starred": 0')
    expect(prompt).not.toContain('\u2014')
    expect(prompt.toLowerCase()).not.toContain('quiz' + 'let')
    expect(prompt).not.toMatch(/https?:\/\//i)
  })

  it('wraps EN prompt in triple quotes and ends with dot divider and trailing blank lines', () => {
    const prompt = buildAiImportPrompt('en')
    expect(prompt.startsWith('"""')).toBe(true)
    expect(prompt.endsWith('"""\n\n..........\n\n')).toBe(true)
    expect(prompt).toContain('ready-to-download .json file (UTF-8)')
    expect(prompt).toContain('```json')
    expect(prompt).toContain('"format": "fateqviz-set"')
    expect(prompt).toContain('"version": 1')
    expect(prompt).not.toContain('\u2014')
    expect(prompt.toLowerCase()).not.toContain('quiz' + 'let')
    expect(prompt).not.toMatch(/https?:\/\//i)
  })
})

describe('parseAiSetJson', () => {
  it('parses standard fateqviz-set v1 JSON with UTF-8 BOM', () => {
    const json = exportSetToJson(
      { title: 'Астрономия', description: 'Солнечная система' },
      [
        { term: 'Меркурий', definition: 'Первая планета от Солнца', starred: 1 },
        { term: 'Венера', definition: 'Вторая планета от Солнца', starred: 0 }
      ],
      '2026-12-01T10:00:00.000Z'
    )
    const res = parseAiSetJson('\uFEFF' + json)
    expect(res).toEqual({
      ok: true,
      data: {
        title: 'Астрономия',
        description: 'Солнечная система',
        cards: [
          { term: 'Меркурий', definition: 'Первая планета от Солнца', starred: 1 },
          { term: 'Венера', definition: 'Вторая планета от Солнца', starred: 0 }
        ],
        badCards: []
      }
    })
  })

  it('extracts fenced json with intro/outro prose, trailing commas, and boolean starred', () => {
    const raw = [
      'Here are your study cards!',
      '',
      '```json',
      '{',
      '  "format": "fateqviz-set",',
      '  "version": 1,',
      '  "set": {',
      '    "title": "Physics Basics",',
      '    "description": "Forces and motion",',
      '  },',
      '  "cards": [',
      '    { "term": "Force, [N]", "definition": "F = m * a, \\"Newton\\"", "starred": true, },',
      '    { "term": "Mass", "definition": "Resistance to acceleration", "starred": false },',
      '  ],',
      '}',
      '```',
      '',
      'Hope this helps!'
    ].join('\n')

    const res = parseAiSetJson(raw)
    expect(res).toEqual({
      ok: true,
      data: {
        title: 'Physics Basics',
        description: 'Forces and motion',
        cards: [
          { term: 'Force, [N]', definition: 'F = m * a, "Newton"', starred: 1 },
          { term: 'Mass', definition: 'Resistance to acceleration', starred: 0 }
        ],
        badCards: []
      }
    })
  })

  it('extracts bare JSON embedded in prose without markdown fences', () => {
    const raw = [
      '[Generated output] Sure, here is the JSON:',
      '{',
      '  "title": "French Verbs",',
      '  "cards": [',
      '    { "term": "être", "definition": "to be" },',
      '    { "term": "avoir", "definition": "to have" }',
      '  ]',
      '}',
      'Let me know if you want more {cards}!'
    ].join('\n')

    const res = parseAiSetJson(raw)
    expect(res).toEqual({
      ok: true,
      data: {
        title: 'French Verbs',
        description: null,
        cards: [
          { term: 'être', definition: 'to be', starred: 0 },
          { term: 'avoir', definition: 'to have', starred: 0 }
        ],
        badCards: []
      }
    })
  })

  it('supports simplified set objects and bare card arrays with field aliases', () => {
    const simplified = JSON.stringify({
      title: 'Vocab',
      items: [{ word: 'ubiquitous', translation: 'вездесущий', starred: 1 }]
    })
    expect(parseAiSetJson(simplified)).toEqual({
      ok: true,
      data: {
        title: 'Vocab',
        description: null,
        cards: [{ term: 'ubiquitous', definition: 'вездесущий', starred: 1 }],
        badCards: []
      }
    })

    const flashcardsObj = JSON.stringify({
      set: { title: 'QA' },
      flashcards: [{ question: '2+2', answer: '4' }]
    })
    expect(parseAiSetJson(flashcardsObj)).toEqual({
      ok: true,
      data: {
        title: 'QA',
        description: null,
        cards: [{ term: '2+2', definition: '4', starred: 0 }],
        badCards: []
      }
    })

    const bareArray = JSON.stringify([
      { front: 'CPU', back: 'Central Processing Unit', starred: true },
      { question: 'RAM', answer: 'Random Access Memory' }
    ])
    expect(parseAiSetJson(bareArray)).toEqual({
      ok: true,
      data: {
        title: null,
        description: null,
        cards: [
          { term: 'CPU', definition: 'Central Processing Unit', starred: 1 },
          { term: 'RAM', definition: 'Random Access Memory', starred: 0 }
        ],
        badCards: []
      }
    })
  })

  it('keeps valid cards and collects malformed cards into badCards with 1-based indices', () => {
    const raw = JSON.stringify({
      title: 'Mixed Batch',
      cards: [
        { term: 'Valid 1', definition: 'Def 1', starred: 1 },
        { term: 'Empty def', definition: '   ' },
        { term: 'Valid 2', definition: 'Def 2' },
        { term: 'Too long', definition: 'x'.repeat(LIMITS.text + 1) },
        { term: 'Valid 3', definition: 'Def 3', starred: false },
        'not-an-object',
        { term: '', definition: 'No term' },
        { term: 'Bad star', definition: 'Def', starred: 2 }
      ]
    })

    const res = parseAiSetJson(raw)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.data.cards).toEqual([
      { term: 'Valid 1', definition: 'Def 1', starred: 1 },
      { term: 'Valid 2', definition: 'Def 2', starred: 0 },
      { term: 'Valid 3', definition: 'Def 3', starred: 0 }
    ])
    expect(res.data.badCards.map(({ index, reason }) => ({ index, reason }))).toEqual([
      { index: 2, reason: 'empty_definition' },
      { index: 4, reason: 'too_long' },
      { index: 6, reason: 'not_object' },
      { index: 7, reason: 'empty_term' },
      { index: 8, reason: 'invalid_starred' }
    ])
    expect(res.data.badCards.every((b) => b.raw.length > 0 && b.raw.length <= 120)).toBe(true)
  })

  it('returns typed error codes for fatal JSON errors', () => {
    expect(parseAiSetJson('{broken json')).toEqual({ ok: false, code: 'invalid_syntax' })
    expect(
      parseAiSetJson(
        JSON.stringify({
          format: 'fateqviz-set',
          version: 2,
          set: { title: 'S', description: '' },
          cards: [{ term: 'A', definition: 'B' }]
        })
      )
    ).toEqual({ ok: false, code: 'unsupported_version' })
    expect(parseAiSetJson(JSON.stringify({ title: 'No cards' }))).toEqual({
      ok: false,
      code: 'missing_cards'
    })
    expect(parseAiSetJson(JSON.stringify({ title: 'Empty', cards: [] }))).toEqual({
      ok: false,
      code: 'empty_cards'
    })
    expect(
      parseAiSetJson(
        JSON.stringify({
          title: 'Too many',
          cards: Array.from({ length: MAX_IMPORT_CARDS + 1 }, (_, i) => ({
            term: `t${i}`,
            definition: `d${i}`
          }))
        })
      )
    ).toEqual({ ok: false, code: 'too_many_cards' })
    expect(parseAiSetJson(JSON.stringify({ title: 123, cards: [{ term: 'a', definition: 'b' }] }))).toEqual({
      ok: false,
      code: 'invalid_title'
    })
    expect(
      parseAiSetJson(
        JSON.stringify({
          title: 'OK',
          description: 'd'.repeat(LIMITS.description + 1),
          cards: [{ term: 'a', definition: 'b' }]
        })
      )
    ).toEqual({ ok: false, code: 'invalid_description' })
  })

  it('parses valid raw JSON even when card text contains triple backticks', () => {
    const raw = JSON.stringify({
      title: 'Markdown Notes',
      cards: [{ term: 'Code fence', definition: 'Use ```json\n{}\n``` in Markdown' }]
    })
    const res = parseAiSetJson(raw)
    expect(res).toEqual({
      ok: true,
      data: {
        title: 'Markdown Notes',
        description: null,
        cards: [{ term: 'Code fence', definition: 'Use ```json\n{}\n``` in Markdown', starred: 0 }],
        badCards: []
      }
    })
  })
})

describe('looksLikeJsonImport', () => {
  it('detects JSON files, fenced json blocks, fateqviz-set format, and card JSON structures', () => {
    expect(looksLikeJsonImport('anything', true)).toBe(true)
    expect(looksLikeJsonImport('Sure!\n```json\n{"cards":[]}\n```', false)).toBe(true)
    expect(looksLikeJsonImport('{"format": "fateqviz-set", "version": 1}', false)).toBe(true)
    expect(looksLikeJsonImport('{"title":"T","cards":[{"term":"a","definition":"b"}]}', false)).toBe(true)
    expect(looksLikeJsonImport('[{"front":"A","back":"B"}]', false)).toBe(true)
  })

  it('does not misclassify plain CSV/TSV/dash text containing braces or brackets as JSON', () => {
    expect(looksLikeJsonImport('', false)).toBe(false)
    expect(looksLikeJsonImport('Set notation\t{1, 2, 3}\nInterval\t[a, b]', false)).toBe(false)
    expect(looksLikeJsonImport('"{1, 2}","[a, b]"\n"plain","text"', false)).toBe(false)
    expect(looksLikeJsonImport('Object literal - {"k": 1}\nArray literal - [1, 2]', false)).toBe(false)
    expect(looksLikeJsonImport('[1, 2, 3]', false)).toBe(false)
  })
})
