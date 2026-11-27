import { describe, expect, it } from 'vitest'
import { cardEdit, checkTitle, mapError } from '../src/renderer/features/sets/draft'
import { STRINGS } from '../src/renderer/strings'

const old = { term: 'Cat', definition: 'Animal' }
describe('cardEdit', () => {
  it('classifies edits', () => {
    expect(cardEdit(old, 'Cat', 'Animal')).toBe('unchanged')
    expect(cardEdit(old, '  Cat ', 'Animal  ')).toBe('unchanged')
    expect(cardEdit(old, '   ', 'Animal')).toBe('empty')
    expect(cardEdit(old, 'Cat', '')).toBe('empty')
    expect(cardEdit(old, 'Dog', 'Animal')).toBe('save')
  })
})
describe('checkTitle', () => {
  it('empty, too long, ok', () => {
    expect(checkTitle('  ')).toBe('empty')
    expect(checkTitle('x'.repeat(201))).toBe('too-long')
    expect(checkTitle(' ' + 'x'.repeat(200) + ' ')).toBeNull()
  })
})
describe('mapError', () => {
  for (const lang of ['en', 'ru'] as const) {
    const s = STRINGS[lang]
    it(`maps main messages (${lang})`, () => {
      expect(mapError('title must not be empty', s)).toBe(s.errTitleEmpty)
      expect(mapError('name must not be empty', s)).toBe(s.errFolderEmpty)
      expect(mapError('term must not be empty', s)).toBe(s.errTermEmpty)
      expect(mapError('definition must not be empty', s)).toBe(s.errDefEmpty)
      expect(mapError('description is longer than 2000 characters', s)).toBe(s.errTooLong)
      expect(mapError('Set not found', s)).toBe(s.errNotFound)
      expect(mapError('Database error', s)).toBe(s.dbError)
      expect(mapError('boom', s)).toBe(s.dbError)
    })
  }
})
