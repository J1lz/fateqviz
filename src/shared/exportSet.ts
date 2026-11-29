import { LIMITS, type Card, type Result, type SetRow } from './dbTypes'
import { MAX_IMPORT_CARDS } from './parseCards'

export interface ExportedSetCard {
  term: string
  definition: string
  starred: 0 | 1
}

export interface ExportedSetV1 {
  format: 'fateqviz-set'
  version: 1
  exportedAt: string
  set: {
    title: string
    description: string
  }
  cards: ExportedSetCard[]
}

export interface ParsedSetJson {
  title: string
  description: string
  cards: ExportedSetCard[]
}

const RESERVED_WIN_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i
const MAX_EXPORT_STEM_LEN = 80

function escapeCsvField(value: string): string {
  const needsQuote =
    value.includes(',') ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r') ||
    value.trim() !== value
  if (!needsQuote) return value
  return `"${value.replace(/"/g, '""')}"`
}

// RFC 4180 CSV: two columns (term,definition) per card with CRLF line endings.
export function exportSetToCsv(cards: readonly Pick<Card, 'term' | 'definition'>[]): string {
  if (cards.length === 0) return ''
  return cards.map((c) => `${escapeCsvField(c.term)},${escapeCsvField(c.definition)}`).join('\r\n')
}

// Versioned Fateqviz set JSON preserving description and starred flags.
export function exportSetToJson(
  set: Pick<SetRow, 'title' | 'description'>,
  cards: readonly Pick<Card, 'term' | 'definition' | 'starred'>[],
  exportedAt: string = new Date().toISOString()
): string {
  const payload: ExportedSetV1 = {
    format: 'fateqviz-set',
    version: 1,
    exportedAt,
    set: {
      title: set.title,
      description: set.description
    },
    cards: cards.map((c) => ({
      term: c.term,
      definition: c.definition,
      starred: c.starred === 1 ? 1 : 0
    }))
  }
  return JSON.stringify(payload, null, 2) + '\n'
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function parseSetJson(raw: string): Result<ParsedSetJson> {
  const clean = raw.startsWith('\uFEFF') ? raw.slice(1) : raw
  let parsed: unknown
  try {
    parsed = JSON.parse(clean)
  } catch {
    return { ok: false, error: 'Invalid JSON syntax' }
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'JSON root must be an object' }
  }
  if (parsed['format'] !== 'fateqviz-set') {
    return { ok: false, error: 'Unsupported JSON format (expected fateqviz-set)' }
  }
  if (parsed['version'] !== 1) {
    return { ok: false, error: 'Unsupported fateqviz-set version' }
  }

  const setObj = parsed['set']
  if (!isPlainObject(setObj)) {
    return { ok: false, error: 'Missing set metadata object' }
  }
  if (typeof setObj['title'] !== 'string') {
    return { ok: false, error: 'Set title must be a string' }
  }
  const title = setObj['title'].trim()
  if (!title) {
    return { ok: false, error: 'Set title must not be empty' }
  }
  if (title.length > LIMITS.title) {
    return { ok: false, error: `Set title exceeds ${LIMITS.title} characters` }
  }

  const rawDesc = setObj['description'] === undefined ? '' : setObj['description']
  if (typeof rawDesc !== 'string') {
    return { ok: false, error: 'Set description must be a string' }
  }
  const description = rawDesc.trim()
  if (description.length > LIMITS.description) {
    return { ok: false, error: `Set description exceeds ${LIMITS.description} characters` }
  }

  const rawCards = parsed['cards']
  if (!Array.isArray(rawCards)) {
    return { ok: false, error: 'Cards must be an array' }
  }
  if (rawCards.length === 0) {
    return { ok: false, error: 'Set JSON must contain at least one card' }
  }
  if (rawCards.length > MAX_IMPORT_CARDS) {
    return { ok: false, error: `Too many cards (maximum ${MAX_IMPORT_CARDS})` }
  }

  const cards: ExportedSetCard[] = []
  for (let i = 0; i < rawCards.length; i++) {
    const item = rawCards[i]
    if (!isPlainObject(item)) {
      return { ok: false, error: `Card ${i + 1} must be an object` }
    }
    if (typeof item['term'] !== 'string' || typeof item['definition'] !== 'string') {
      return { ok: false, error: `Card ${i + 1} term and definition must be strings` }
    }
    const term = item['term'].trim()
    const definition = item['definition'].trim()
    if (!term) {
      return { ok: false, error: `Card ${i + 1} term must not be empty` }
    }
    if (!definition) {
      return { ok: false, error: `Card ${i + 1} definition must not be empty` }
    }
    if (term.length > LIMITS.text || definition.length > LIMITS.text) {
      return { ok: false, error: `Card ${i + 1} text exceeds ${LIMITS.text} characters` }
    }

    let starred: 0 | 1 = 0
    if (item['starred'] !== undefined) {
      if (item['starred'] !== 0 && item['starred'] !== 1) {
        return { ok: false, error: `Card ${i + 1} starred must be 0 or 1` }
      }
      starred = item['starred']
    }

    cards.push({ term, definition, starred })
  }

  return { ok: true, data: { title, description, cards } }
}

export function safeExportFileName(title: string, ext: 'csv' | 'json' | 'zip'): string {
  const fallback = ext === 'zip' ? 'fateqviz-backup' : 'fateqviz-set'
  const cleaned = title
    .replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, MAX_EXPORT_STEM_LEN)
    .replace(/[.\s]+$/g, '')

  const stem = !cleaned || RESERVED_WIN_NAMES.test(cleaned) ? fallback : cleaned
  return `${stem}.${ext}`
}
