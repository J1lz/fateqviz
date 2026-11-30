import { LIMITS, type SettingsPatch, type SrsRating, type StudyAnswerEntry } from '../../shared/dbTypes'
import { MAX_TTS_VOICE_URI, SETTING_KEYS } from '../../shared/settings'

export class ValidationError extends Error {}
const bad = (m: string): never => {
  throw new ValidationError(m)
}

export function vId(v: unknown, what = 'id'): number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : bad(`${what} must be a positive integer`)
}
export function vNullableId(v: unknown, what = 'id'): number | null {
  return v === null ? null : vId(v, what)
}
// Trimmed string with a length cap. Empty is rejected unless allowEmpty.
export function vText(v: unknown, max: number, what: string, allowEmpty = false): string {
  if (typeof v !== 'string') return bad(`${what} must be a string`)
  const s = v.trim()
  if (!s && !allowEmpty) return bad(`${what} must not be empty`)
  return s.length > max ? bad(`${what} is longer than ${max} characters`) : s
}
const obj = (v: unknown, what: string): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : bad(`${what} must be an object`)

export const vFolderName = (v: unknown) => vText(v, LIMITS.folderName, 'name')
export function vCardInput(v: unknown): { term: string; definition: string; starred?: 0 | 1 } {
  const o = obj(v, 'card')
  const res: { term: string; definition: string; starred?: 0 | 1 } = {
    term: vText(o.term, LIMITS.text, 'term'),
    definition: vText(o.definition, LIMITS.text, 'definition')
  }
  if (o.starred !== undefined) {
    if (o.starred !== 0 && o.starred !== 1) return bad('starred must be 0 or 1')
    res.starred = o.starred
  }
  return res
}
// description may be empty (or missing); title may not.
export function vSetPatch(v: unknown): { title: string; description: string } {
  const o = obj(v, 'set')
  return { title: vText(o.title, LIMITS.title, 'title'), description: vText(o.description ?? '', LIMITS.description, 'description', true) }
}
export function vNewSet(v: unknown) {
  const o = obj(v, 'set')
  const cards = o.cards === undefined ? [] : Array.isArray(o.cards) && o.cards.length <= 1000 ? o.cards.map(vCardInput) : bad('cards must be an array of at most 1000')
  return { ...vSetPatch(o), folderId: o.folderId === undefined ? null : vNullableId(o.folderId, 'folderId'), cards }
}
export function vIdList(v: unknown): number[] {
  return Array.isArray(v) && v.length <= 100000 ? v.map((x) => vId(x)) : bad('order must be an array of ids')
}
export const vDirection = (v: unknown): 'up' | 'down' => (v === 'up' || v === 'down' ? v : bad('direction must be up or down'))
export const vRating = (v: unknown): SrsRating => (v === 1 || v === 2 || v === 3 || v === 4 ? v : bad('rating must be 1, 2, 3 or 4'))
export function vOptionalTimestamp(v: unknown, what = 'now'): number | undefined {
  if (v === undefined) return undefined
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : bad(`${what} must be a non-negative integer`)
}
export function vOptionalNullableId(v: unknown, what = 'id'): number | null {
  return v === undefined || v === null ? null : vId(v, what)
}
export function vOptionalBool(v: unknown, what = 'flag'): boolean {
  if (v === undefined) return false
  return typeof v === 'boolean' ? v : bad(`${what} must be a boolean`)
}

export const MAX_MATCH_ELAPSED_MS = 86_400_000

export function vMatchElapsedMs(v: unknown): number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 1 && v <= MAX_MATCH_ELAPSED_MS
    ? v
    : bad(`elapsedMs must be an integer between 1 and ${MAX_MATCH_ELAPSED_MS}`)
}

export function vTimestamp(v: unknown, what = 'timestamp'): number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : bad(`${what} must be a non-negative integer`)
}

export function vMatchRange(startedAt: unknown, finishedAt: unknown): { startedAt: number; finishedAt: number } {
  const s = vTimestamp(startedAt, 'startedAt')
  const f = vTimestamp(finishedAt, 'finishedAt')
  if (f < s) bad('finishedAt must be greater than or equal to startedAt')
  return { startedAt: s, finishedAt: f }
}

export const MAX_STUDY_LOG_BATCH = 500
export const MIN_STATS_DAYS = 1
export const MAX_STATS_DAYS = 90
export const MAX_TZ_OFFSET_MINUTES = 840

export function vStudyLogEntries(v: unknown): StudyAnswerEntry[] {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_STUDY_LOG_BATCH) {
    return bad(`entries must be an array of 1 to ${MAX_STUDY_LOG_BATCH} items`)
  }
  return v.map((item, i) => {
    const o = obj(item, `entries[${i}]`)
    const cardId = vId(o.cardId, `entries[${i}].cardId`)
    const mode = o.mode === 'learn' || o.mode === 'test' ? o.mode : bad(`entries[${i}].mode must be learn or test`)
    const correct = o.correct === 0 || o.correct === 1 ? o.correct : bad(`entries[${i}].correct must be 0 or 1`)
    const reviewedAt = vOptionalTimestamp(o.reviewedAt, `entries[${i}].reviewedAt`)
    return reviewedAt === undefined ? { cardId, mode, correct } : { cardId, mode, correct, reviewedAt }
  })
}

export function vStatsDays(v: unknown): number {
  if (v === undefined) return 14
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= MIN_STATS_DAYS && v <= MAX_STATS_DAYS
    ? v
    : bad(`days must be an integer between ${MIN_STATS_DAYS} and ${MAX_STATS_DAYS}`)
}

export function vTzOffsetMinutes(v: unknown): number {
  if (v === undefined) return 0
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= -MAX_TZ_OFFSET_MINUTES && v <= MAX_TZ_OFFSET_MINUTES
    ? v
    : bad(`tzOffsetMinutes must be an integer between ${-MAX_TZ_OFFSET_MINUTES} and ${MAX_TZ_OFFSET_MINUTES}`)
}

const ALLOWED_SETTING_KEYS = new Set<string>(Object.values(SETTING_KEYS))

export function vSettingsPatch(v: unknown): SettingsPatch {
  const o = obj(v, 'settings')
  const proto = Object.getPrototypeOf(o)
  if (proto !== Object.prototype && proto !== null) {
    return bad('settings must be a plain object')
  }
  const keys = Object.keys(o)
  if (keys.length === 0) {
    return bad('settings patch must not be empty')
  }

  const patch: SettingsPatch = {}
  for (const key of keys) {
    if (!ALLOWED_SETTING_KEYS.has(key)) {
      return bad(`unknown setting key: ${key}`)
    }
    const val = o[key]
    if (key === SETTING_KEYS.theme) {
      if (val !== 'light' && val !== 'dark') return bad('theme must be light or dark')
      patch.theme = val
    } else if (key === SETTING_KEYS.language) {
      if (val !== 'en' && val !== 'ru') return bad('language must be en or ru')
      patch.language = val
    } else if (key === SETTING_KEYS.defaultShuffle) {
      if (typeof val !== 'boolean') return bad('defaultShuffle must be a boolean')
      patch.defaultShuffle = val
    } else if (key === SETTING_KEYS.ttsVoiceUri) {
      patch.ttsVoiceUri = vText(val, MAX_TTS_VOICE_URI, 'ttsVoiceUri', true)
    } else if (key === SETTING_KEYS.reducedMotion) {
      if (typeof val !== 'boolean') return bad('reducedMotion must be a boolean')
      patch.reducedMotion = val
    }
  }
  return patch
}
