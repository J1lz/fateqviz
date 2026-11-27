import { LIMITS, type Folder, type SetWithCount } from '../../../shared/dbTypes'

// Pure folder logic for the home page: filter, counts, name check, selection rules.
export type Filter = { kind: 'all' } | { kind: 'unsorted' } | { kind: 'folder'; id: number }

export const ALL: Filter = { kind: 'all' }
export const UNSORTED: Filter = { kind: 'unsorted' }

export const sameFilter = (a: Filter, b: Filter): boolean => a.kind === b.kind && (a.kind !== 'folder' || (b.kind === 'folder' && a.id === b.id))

// Does a set that lives in folderId (null = no folder) belong to this filter?
export function matchesFilter(folderId: number | null, filter: Filter): boolean {
  if (filter.kind === 'all') return true
  if (filter.kind === 'unsorted') return folderId === null
  return folderId === filter.id
}

export function filterSets(sets: SetWithCount[], filter: Filter): SetWithCount[] {
  return sets.filter((s) => matchesFilter(s.folder_id, filter))
}

export interface Counts {
  all: number
  unsorted: number
  byFolder: Record<number, number>
}

// Every folder gets an entry, also an empty one. A set pointing at an unknown folder counts as unsorted.
export function countSets(sets: SetWithCount[], folders: Folder[]): Counts {
  const byFolder: Record<number, number> = {}
  for (const f of folders) byFolder[f.id] = 0
  let unsorted = 0
  for (const s of sets) {
    if (s.folder_id !== null && s.folder_id in byFolder) byFolder[s.folder_id]++
    else unsorted++
  }
  return { all: sets.length, unsorted, byFolder }
}

export type FolderNameCheck = 'empty' | 'too-long' | 'duplicate' | null

// The database allows duplicate names, the UI does not: case-insensitive, trimmed.
// exceptId lets a rename keep (or re-case) its own name.
export function checkFolderName(name: string, folders: Folder[], exceptId?: number): FolderNameCheck {
  const s = name.trim()
  if (!s) return 'empty'
  if (s.length > LIMITS.folderName) return 'too-long'
  const key = s.toLocaleLowerCase()
  return folders.some((f) => f.id !== exceptId && f.name.trim().toLocaleLowerCase() === key) ? 'duplicate' : null
}

// After a folder is deleted its sets are kept; a selection on that folder returns to "All sets".
export function selectionAfterDelete(filter: Filter, deletedId: number): Filter {
  return filter.kind === 'folder' && filter.id === deletedId ? ALL : filter
}

// A selected folder that no longer exists falls back to "All sets".
export function validFilter(filter: Filter, folders: Folder[]): Filter {
  return filter.kind === 'folder' && !folders.some((f) => f.id === filter.id) ? ALL : filter
}

// Back from the editor: keep the filter while the edited set still matches it, else follow the set to its folder.
export function filterAfterEditor(filter: Filter, folderId: number | null): Filter {
  if (matchesFilter(folderId, filter)) return filter
  return folderId === null ? UNSORTED : { kind: 'folder', id: folderId }
}
