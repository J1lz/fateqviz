import { describe, expect, it } from 'vitest'
import type { Folder, SetWithCount } from '../src/shared/dbTypes'
import {
  ALL,
  UNSORTED,
  checkFolderName,
  countSets,
  filterAfterEditor,
  filterSets,
  sameFilter,
  selectionAfterDelete,
  validFilter
} from '../src/renderer/features/sets/folders'

const f = (id: number, name: string): Folder => ({ id, name, created_at: 1 })
const s = (id: number, folder_id: number | null, title = `S${id}`): SetWithCount => ({
  id,
  folder_id,
  title,
  description: '',
  created_at: 1,
  updated_at: 1,
  card_count: 0
})

describe('filterSets and countSets', () => {
  const folders = [f(10, 'Work'), f(20, 'Study'), f(30, 'Empty')]
  const sets = [s(1, null), s(2, 10), s(3, 10), s(4, 20), s(5, null)]

  it('filters by all, unsorted and folder', () => {
    expect(filterSets(sets, ALL).map((x) => x.id)).toEqual([1, 2, 3, 4, 5])
    expect(filterSets(sets, UNSORTED).map((x) => x.id)).toEqual([1, 5])
    expect(filterSets(sets, { kind: 'folder', id: 10 }).map((x) => x.id)).toEqual([2, 3])
    expect(filterSets(sets, { kind: 'folder', id: 30 })).toEqual([])
  })

  it('counts all, unsorted and each folder including empty ones', () => {
    expect(countSets(sets, folders)).toEqual({
      all: 5,
      unsorted: 2,
      byFolder: { 10: 2, 20: 1, 30: 0 }
    })
  })
})

describe('checkFolderName', () => {
  const folders = [f(1, 'Работа'), f(2, 'English')]

  it('rejects empty and over-100 names', () => {
    expect(checkFolderName('   ', folders)).toBe('empty')
    expect(checkFolderName('x'.repeat(101), folders)).toBe('too-long')
    expect(checkFolderName(' ' + 'x'.repeat(100) + ' ', folders)).toBeNull()
  })

  it('rejects case-insensitive duplicates and allows renaming to itself', () => {
    expect(checkFolderName('работа', folders)).toBe('duplicate')
    expect(checkFolderName('  ENGLISH ', folders)).toBe('duplicate')
    expect(checkFolderName('работа', folders, 1)).toBeNull()
    expect(checkFolderName('English', folders, 1)).toBe('duplicate')
    expect(checkFolderName('History', folders)).toBeNull()
  })
})

describe('selection rules', () => {
  const folders = [f(1, 'A'), f(2, 'B')]

  it('selectionAfterDelete returns to ALL when the selected folder is deleted', () => {
    expect(selectionAfterDelete({ kind: 'folder', id: 1 }, 1)).toEqual(ALL)
    expect(selectionAfterDelete({ kind: 'folder', id: 2 }, 1)).toEqual({ kind: 'folder', id: 2 })
    expect(selectionAfterDelete(UNSORTED, 1)).toEqual(UNSORTED)
  })

  it('validFilter falls back to ALL when the folder is gone', () => {
    expect(validFilter({ kind: 'folder', id: 99 }, folders)).toEqual(ALL)
    expect(validFilter({ kind: 'folder', id: 2 }, folders)).toEqual({ kind: 'folder', id: 2 })
    expect(sameFilter({ kind: 'folder', id: 2 }, { kind: 'folder', id: 2 })).toBe(true)
    expect(sameFilter({ kind: 'folder', id: 2 }, { kind: 'folder', id: 1 })).toBe(false)
  })

  it('filterAfterEditor keeps matching filters and follows moved sets', () => {
    expect(filterAfterEditor(ALL, 1)).toEqual(ALL)
    expect(filterAfterEditor(ALL, null)).toEqual(ALL)
    expect(filterAfterEditor({ kind: 'folder', id: 1 }, 1)).toEqual({ kind: 'folder', id: 1 })
    expect(filterAfterEditor({ kind: 'folder', id: 1 }, 2)).toEqual({ kind: 'folder', id: 2 })
    expect(filterAfterEditor({ kind: 'folder', id: 1 }, null)).toEqual(UNSORTED)
    expect(filterAfterEditor(UNSORTED, 2)).toEqual({ kind: 'folder', id: 2 })
  })
})
