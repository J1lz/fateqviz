import { LIMITS, type Result } from '../../../shared/dbTypes'
import type { Strings } from '../../strings'

// Pure helpers for the set forms. The main process stays the source of truth; these only give fast inline feedback.
export type CardEdit = 'unchanged' | 'empty' | 'save'

export function cardEdit(old: { term: string; definition: string }, term: string, definition: string): CardEdit {
  const [tm, df] = [term.trim(), definition.trim()]
  if (!tm || !df) return 'empty'
  return tm === old.term.trim() && df === old.definition.trim() ? 'unchanged' : 'save'
}

export type TitleCheck = 'empty' | 'too-long' | null
export function checkTitle(title: string): TitleCheck {
  const s = title.trim()
  return !s ? 'empty' : s.length > LIMITS.title ? 'too-long' : null
}

// Raw main-process message to localized text. Unknown messages fall back to the generic database error.
export function mapError(raw: string, s: Strings): string {
  if (/^title must not be empty/.test(raw)) return s.errTitleEmpty
  if (/^name must not be empty/.test(raw)) return s.errFolderEmpty
  if (/^term must not be empty/.test(raw)) return s.errTermEmpty
  if (/^definition must not be empty/.test(raw)) return s.errDefEmpty
  if (/is longer than/.test(raw)) return s.errTooLong
  if (/not found$/.test(raw)) return s.errNotFound
  if (/Image file is too large/i.test(raw)) return s.errImageTooLarge
  if (/Unsupported image format|not a valid PNG|does not match its extension|Image file is empty|Selected image/i.test(raw)) {
    return s.errImageInvalid
  }
  if (/^Media error$/.test(raw)) return s.errMedia
  return s.dbError
}

// IPC may also reject (channel gone): never let that escape as an unhandled rejection.
export async function callApi<T>(p: Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await p
  } catch {
    return { ok: false, error: 'Database error' }
  }
}
