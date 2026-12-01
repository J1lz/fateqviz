import { LIMITS } from './dbTypes'
import type { ExportedSetCard } from './exportSet'
import { MAX_IMPORT_CARDS } from './parseCards'
import type { Lang } from './plural'

export type AiJsonErrorCode =
  | 'invalid_syntax'
  | 'unsupported_version'
  | 'missing_cards'
  | 'empty_cards'
  | 'too_many_cards'
  | 'invalid_title'
  | 'invalid_description'

export type AiBadCardReason =
  | 'not_object'
  | 'empty_term'
  | 'empty_definition'
  | 'too_long'
  | 'invalid_starred'

export interface AiBadCard {
  index: number
  reason: AiBadCardReason
  raw: string
}

export interface ParsedAiSetJson {
  title: string | null
  description: string | null
  cards: ExportedSetCard[]
  badCards: AiBadCard[]
}

export type AiJsonParseResult =
  | { ok: true; data: ParsedAiSetJson }
  | { ok: false; code: AiJsonErrorCode }

const TERM_KEYS = ['term', 'front', 'question', 'word'] as const
const DEF_KEYS = ['definition', 'back', 'answer', 'translation'] as const
const CARD_KEYS = [...TERM_KEYS, ...DEF_KEYS] as const
const MAX_BAD_RAW_LEN = 120

const RU_PROMPT_BODY = [
  'Сгенерируй набор учебных карточек для импорта в Fateqviz.',
  'Если ты умеешь создавать и прикреплять файлы для скачивания, сразу выдай готовый файл .json (UTF-8) по схеме ниже. Если такой возможности нет, верни ТОЛЬКО один блок кода в формате ```json ... ``` без пояснений до и после него.',
  '',
  'Схема JSON (fateqviz-set v1):',
  '```json',
  '{',
  '  "format": "fateqviz-set",',
  '  "version": 1,',
  '  "set": {',
  '    "title": "Краткое название набора",',
  '    "description": "Краткое описание (можно оставить пустым)"',
  '  },',
  '  "cards": [',
  '    {',
  '      "term": "Пример термина (не включай в ответ)",',
  '      "definition": "Пример определения (не включай в ответ)",',
  '      "starred": 0',
  '    }',
  '  ]',
  '}',
  '```',
  '',
  'Правила:',
  '1. Строго валидный JSON в двойных кавычках: без комментариев и лишних запятых в конце списков.',
  '2. Только обычный текст без HTML-тегов; для переноса строки внутри значений используй \\n.',
  '3. У каждой карточки должны быть непустые "term" и "definition" (максимум 1000 карточек), "starred": 0 или 1 (по умолчанию 0).',
  '4. Не включай пример карточки выше в итоговый ответ.',
  '5. Создай карточки строго по запросу пользователя ниже после разделителя.'
].join('\n')

const EN_PROMPT_BODY = [
  'Generate a flashcard set for import into Fateqviz.',
  'If you can create and attach downloadable files, provide a ready-to-download .json file (UTF-8) matching the schema below right away. Otherwise, return ONLY a single ```json ... ``` code block with no extra text before or after it.',
  '',
  'JSON schema (fateqviz-set v1):',
  '```json',
  '{',
  '  "format": "fateqviz-set",',
  '  "version": 1,',
  '  "set": {',
  '    "title": "Short set title",',
  '    "description": "Short description (optional)"',
  '  },',
  '  "cards": [',
  '    {',
  '      "term": "Example term (do not include in output)",',
  '      "definition": "Example definition (do not include in output)",',
  '      "starred": 0',
  '    }',
  '  ]',
  '}',
  '```',
  '',
  'Rules:',
  '1. Valid JSON using double quotes only: no comments and no trailing commas.',
  '2. Plain text only, no HTML tags; use \\n for line breaks inside strings.',
  '3. Every card must have non-empty "term" and "definition" (max 1000 cards), "starred": 0 or 1 (default 0).',
  '4. Do not include the example card above in the output.',
  '5. Generate cards strictly for the user request after the dot divider below.'
].join('\n')

export function buildAiImportPrompt(lang: Lang): string {
  if (lang === 'ru') {
    return `«${RU_PROMPT_BODY}»\n\n..........\n\n`
  }
  return `"""${EN_PROMPT_BODY}"""\n\n..........\n\n`
}

function stripBom(raw: string): string {
  return raw.startsWith('\uFEFF') ? raw.slice(1) : raw
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

// Removes harmless LLM trailing commas (`,]` and `,}`) outside JSON string literals.
function stripTrailingCommas(jsonText: string): string {
  let out = ''
  let inString = false
  let escaped = false
  const len = jsonText.length

  for (let i = 0; i < len; i++) {
    const ch = jsonText[i]
    if (inString) {
      out += ch
      if (escaped) {
        escaped = false
      } else if (ch === '\\') {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
      continue
    }

    if (ch === '"') {
      inString = true
      out += ch
      continue
    }

    if (ch === ',') {
      let j = i + 1
      while (j < len) {
        const next = jsonText[j]
        if (next === ' ' || next === '\t' || next === '\r' || next === '\n') {
          j++
          continue
        }
        break
      }
      if (j < len && (jsonText[j] === '}' || jsonText[j] === ']')) {
        continue
      }
    }

    out += ch
  }

  return out
}

function tryParseJson(candidate: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(candidate) }
  } catch {
    try {
      const repaired = stripTrailingCommas(candidate)
      return { ok: true, value: JSON.parse(repaired) }
    } catch {
      return { ok: false }
    }
  }
}

function extractFencedBlock(clean: string): string | null {
  const fenceRe = /```[ \t]*([a-zA-Z0-9_-]*)[ \t]*\r?\n?([\s\S]*?)```/g
  let jsonTaggedAny: string | null = null
  let genericJsonShape: string | null = null
  let m: RegExpExecArray | null

  while ((m = fenceRe.exec(clean)) !== null) {
    const tag = (m[1] ?? '').toLowerCase()
    const body = (m[2] ?? '').trim()
    if (!body) continue
    const startsLikeJson = body.startsWith('{') || body.startsWith('[')
    if (tag === 'json') {
      if (startsLikeJson) return body
      if (jsonTaggedAny === null) jsonTaggedAny = body
    } else if (startsLikeJson && genericJsonShape === null) {
      genericJsonShape = body
    }
  }

  return jsonTaggedAny ?? genericJsonShape
}

function findBalancedJsonEnd(text: string, start: number): number {
  const open = text[start]
  const close = open === '{' ? '}' : ']'
  const stack: string[] = [close]
  let inString = false
  let escaped = false

  for (let i = start + 1; i < text.length; i++) {
    const ch = text[i]
    if (inString) {
      if (escaped) {
        escaped = false
      } else if (ch === '\\') {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
      continue
    }

    if (ch === '"') {
      inString = true
    } else if (ch === '{') {
      stack.push('}')
    } else if (ch === '[') {
      stack.push(']')
    } else if (ch === '}' || ch === ']') {
      if (stack.length === 0 || stack[stack.length - 1] !== ch) {
        return -1
      }
      stack.pop()
      if (stack.length === 0) return i
    }
  }

  return -1
}

function parseBalancedFromProse(clean: string): { ok: true; value: unknown } | { ok: false } {
  let attempts = 0
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (ch !== '{' && ch !== '[') continue
    const end = findBalancedJsonEnd(clean, i)
    if (end < 0) {
      attempts++
      if (attempts >= 8) break
      continue
    }
    const slice = clean.slice(i, end + 1)
    const res = tryParseJson(slice)
    if (res.ok) return res
    i = end
  }
  return { ok: false }
}

function extractAndParseJson(clean: string): { ok: true; value: unknown } | { ok: false } {
  const trimmed = clean.trim()
  if (!trimmed) return { ok: false }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const direct = tryParseJson(trimmed)
    if (direct.ok) return direct
  }

  const fenced = extractFencedBlock(clean)
  if (fenced !== null) {
    const fencedRes = tryParseJson(fenced)
    if (fencedRes.ok) return fencedRes
  }

  return parseBalancedFromProse(clean)
}

function hasRecognizedCardFields(obj: Record<string, unknown>): boolean {
  return CARD_KEYS.some((k) => Object.prototype.hasOwnProperty.call(obj, k))
}

export function looksLikeJsonImport(raw: string, fileIsJson: boolean): boolean {
  if (fileIsJson) return true
  const clean = stripBom(raw)
  if (clean.trim().length === 0) return false
  if (/```[ \t]*json\b[\s\S]*?```/i.test(clean)) return true
  if (/"format"\s*:\s*"fateqviz-set"/.test(clean)) return true

  const parsed = extractAndParseJson(clean)
  if (!parsed.ok) return false

  const val = parsed.value
  if (isPlainObject(val)) {
    return (
      val['format'] === 'fateqviz-set' ||
      Array.isArray(val['cards']) ||
      Array.isArray(val['items']) ||
      Array.isArray(val['flashcards'])
    )
  }
  if (Array.isArray(val)) {
    return val.length > 0 && val.some((el) => isPlainObject(el) && hasRecognizedCardFields(el))
  }
  return false
}

function pickFirstStringOrUnknown(obj: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined) {
      return obj[key]
    }
  }
  return undefined
}

function cardRawSnippet(item: unknown): string {
  let text = ''
  try {
    const json = JSON.stringify(item)
    text = json === undefined ? String(item) : json
  } catch {
    text = String(item)
  }
  const singleLine = text.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= MAX_BAD_RAW_LEN) return singleLine
  return singleLine.slice(0, MAX_BAD_RAW_LEN - 3).trimEnd() + '...'
}

export function parseAiSetJson(raw: string): AiJsonParseResult {
  const clean = stripBom(raw)
  const extracted = extractAndParseJson(clean)
  if (!extracted.ok) {
    return { ok: false, code: 'invalid_syntax' }
  }

  const root = extracted.value
  let title: string | null = null
  let description: string | null = null
  let rawCards: unknown

  if (Array.isArray(root)) {
    rawCards = root
  } else if (isPlainObject(root)) {
    if (root['format'] === 'fateqviz-set' && root['version'] !== 1) {
      return { ok: false, code: 'unsupported_version' }
    }

    const setObj = isPlainObject(root['set']) ? root['set'] : null
    const rawTitle = setObj && setObj['title'] !== undefined ? setObj['title'] : root['title']
    if (rawTitle !== undefined && rawTitle !== null) {
      if (typeof rawTitle !== 'string') {
        return { ok: false, code: 'invalid_title' }
      }
      const trimmedTitle = rawTitle.trim()
      if (trimmedTitle.length > LIMITS.title) {
        return { ok: false, code: 'invalid_title' }
      }
      title = trimmedTitle || null
    }

    const rawDesc =
      setObj && setObj['description'] !== undefined ? setObj['description'] : root['description']
    if (rawDesc !== undefined && rawDesc !== null) {
      if (typeof rawDesc !== 'string') {
        return { ok: false, code: 'invalid_description' }
      }
      const trimmedDesc = rawDesc.trim()
      if (trimmedDesc.length > LIMITS.description) {
        return { ok: false, code: 'invalid_description' }
      }
      description = trimmedDesc
    }

    rawCards =
      root['cards'] !== undefined
        ? root['cards']
        : root['items'] !== undefined
          ? root['items']
          : root['flashcards']
  } else {
    return { ok: false, code: 'missing_cards' }
  }

  if (!Array.isArray(rawCards)) {
    return { ok: false, code: 'missing_cards' }
  }
  if (rawCards.length === 0) {
    return { ok: false, code: 'empty_cards' }
  }
  if (rawCards.length > MAX_IMPORT_CARDS) {
    return { ok: false, code: 'too_many_cards' }
  }

  const cards: ExportedSetCard[] = []
  const badCards: AiBadCard[] = []

  for (let i = 0; i < rawCards.length; i++) {
    const item = rawCards[i]
    const index = i + 1
    if (!isPlainObject(item)) {
      badCards.push({ index, reason: 'not_object', raw: cardRawSnippet(item) })
      continue
    }

    const rawTerm = pickFirstStringOrUnknown(item, TERM_KEYS)
    const rawDef = pickFirstStringOrUnknown(item, DEF_KEYS)

    if (typeof rawTerm !== 'string' || rawTerm.trim().length === 0) {
      badCards.push({ index, reason: 'empty_term', raw: cardRawSnippet(item) })
      continue
    }
    if (typeof rawDef !== 'string' || rawDef.trim().length === 0) {
      badCards.push({ index, reason: 'empty_definition', raw: cardRawSnippet(item) })
      continue
    }

    const term = rawTerm.trim()
    const definition = rawDef.trim()
    if (term.length > LIMITS.text || definition.length > LIMITS.text) {
      badCards.push({ index, reason: 'too_long', raw: cardRawSnippet(item) })
      continue
    }

    const rawStarred = item['starred']
    let starred: 0 | 1 = 0
    if (rawStarred === undefined || rawStarred === null || rawStarred === 0 || rawStarred === false) {
      starred = 0
    } else if (rawStarred === 1 || rawStarred === true) {
      starred = 1
    } else {
      badCards.push({ index, reason: 'invalid_starred', raw: cardRawSnippet(item) })
      continue
    }

    cards.push({ term, definition, starred })
  }

  return {
    ok: true,
    data: {
      title,
      description,
      cards,
      badCards
    }
  }
}
