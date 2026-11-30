import { LIMITS } from './dbTypes'
import type { ParsedCard } from './parseCards'

export type AnkiSeparatorName = 'tab' | 'comma' | 'semicolon' | 'colon' | 'space' | 'pipe' | 'custom'
export type AnkiMetaRole = 'guid' | 'notetype' | 'deck' | 'tags'
export type AnkiBadLineReason =
  | 'missing_columns'
  | 'empty_term'
  | 'empty_definition'
  | 'unclosed_quote'
  | 'too_long'
  | 'same_column'

export interface AnkiBadLine {
  line: number
  raw: string
  reason: AnkiBadLineReason
}

export interface AnkiColumnInfo {
  index: number
  name: string | null
  isMeta: boolean
  metaRole?: AnkiMetaRole
  sample: string
}

export interface AnkiParseOptions {
  termColumn?: number
  definitionColumn?: number
}

export interface AnkiParseResult {
  cards: ParsedCard[]
  badLines: AnkiBadLine[]
  skippedEmpty: number
  separator: string
  separatorName: AnkiSeparatorName
  html: boolean
  columns: AnkiColumnInfo[]
  defaultTermColumn: number
  defaultDefinitionColumn: number
  termColumn: number
  definitionColumn: number
  sameColumnError: boolean
  suggestedTitle: string | null
  headerLines: number
}

const ANKI_HEADER_PREFIXES = [
  '#separator:',
  '#html:',
  '#columns:',
  '#notetype column:',
  '#deck column:',
  '#tags column:',
  '#guid column:',
  '#tags:'
] as const

const SAMPLE_MAX_LEN = 36

function normalizeInput(input: string): string {
  const withoutBom = input.startsWith('\uFEFF') ? input.slice(1) : input
  return withoutBom.replace(/\r\n?/g, '\n')
}

function lineEndIndex(text: string, from: number): number {
  const nl = text.indexOf('\n', from)
  return nl < 0 ? text.length : nl
}

function isRecognizedDirective(trimmedLine: string): boolean {
  const lower = trimmedLine.toLowerCase()
  return ANKI_HEADER_PREFIXES.some((prefix) => lower.startsWith(prefix))
}

export function isAnkiPlainText(input: string): boolean {
  const text = normalizeInput(input)
  const len = text.length
  let i = 0
  while (i < len) {
    const end = lineEndIndex(text, i)
    const trimmed = text.slice(i, end).trimStart()
    i = end < len ? end + 1 : len
    if (trimmed.length === 0) continue
    if (!trimmed.startsWith('#')) return false
    if (isRecognizedDirective(trimmed)) return true
  }
  return false
}

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|([a-zA-Z]+));/g, (match, hex, dec, named) => {
    if (named !== undefined) {
      switch (named.toLowerCase()) {
        case 'nbsp':
          return ' '
        case 'amp':
          return '&'
        case 'lt':
          return '<'
        case 'gt':
          return '>'
        case 'quot':
          return '"'
        case 'apos':
          return "'"
        default:
          return match
      }
    }
    const cp = hex !== undefined ? parseInt(hex, 16) : parseInt(dec, 10)
    if (!Number.isFinite(cp)) return ''
    if (cp === 0xa0 || cp === 9) return ' '
    if (cp === 10) return '\n'
    if (cp >= 0x20 && cp <= 0x10ffff && cp !== 0x7f && !(cp >= 0xd800 && cp <= 0xdfff)) {
      return String.fromCodePoint(cp)
    }
    return ''
  })
}

export function stripAnkiHtml(raw: string): string {
  let out = raw.replace(/\r\n?/g, '\n')
  out = out.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
  out = out.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  out = out.replace(/<!--[\s\S]*?-->/g, '')
  out = out.replace(/\[sound:[^\]]*\]/gi, '')
  out = out.replace(/<br\s*\/?>/gi, '\n')
  out = out.replace(/<\/td\s*>\s*<td\b[^>]*>/gi, ' ')
  out = out.replace(/<\/(?:div|p|li|tr)\s*>/gi, '\n')
  out = out.replace(/<(?!\/?(?:div|p|li|tr)\b)[^>]+>/gi, '')
  out = out.replace(/\n[ \t]*<(?:div|p|li|tr)\b[^>]*>/gi, '\n')
  out = out.replace(/<(?:div|p|li|tr)\b[^>]*>/gi, '\n')
  out = decodeHtmlEntities(out)

  const lines = out.split('\n').map((line) => line.replace(/[ \t]+/g, ' ').trim())
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

function parseSeparatorDirective(rawVal: string): { sep: string; name: AnkiSeparatorName } | null {
  if (rawVal === ' ') return { sep: ' ', name: 'space' }
  if (rawVal === '\t') return { sep: '\t', name: 'tab' }
  const lower = rawVal.trim().toLowerCase()
  switch (lower) {
    case 'tab':
      return { sep: '\t', name: 'tab' }
    case 'comma':
      return { sep: ',', name: 'comma' }
    case 'semicolon':
      return { sep: ';', name: 'semicolon' }
    case 'colon':
      return { sep: ':', name: 'colon' }
    case 'space':
      return { sep: ' ', name: 'space' }
    case 'pipe':
      return { sep: '|', name: 'pipe' }
  }
  const trimmed = rawVal.trim()
  switch (trimmed) {
    case ',':
      return { sep: ',', name: 'comma' }
    case ';':
      return { sep: ';', name: 'semicolon' }
    case ':':
      return { sep: ':', name: 'colon' }
    case '|':
      return { sep: '|', name: 'pipe' }
  }
  if (trimmed.length === 1 && trimmed !== '\n') {
    return { sep: trimmed, name: 'custom' }
  }
  return null
}

function splitSingleRecord(line: string, sep: string): string[] {
  const fields: string[] = []
  const len = line.length
  const sepLen = sep.length
  const sepStartsWithSpace = sep[0] === ' '
  let i = 0

  while (true) {
    let fieldPos = i
    if (!sepStartsWithSpace) {
      while (fieldPos < len && line[fieldPos] === ' ') fieldPos++
    }
    if (fieldPos < len && line[fieldPos] === '"') {
      let val = ''
      let pos = fieldPos + 1
      let closed = false
      while (pos < len) {
        if (line[pos] === '"') {
          if (pos + 1 < len && line[pos + 1] === '"') {
            val += '"'
            pos += 2
            continue
          }
          pos++
          if (!sepStartsWithSpace) {
            while (pos < len && line[pos] === ' ') pos++
          }
          if (pos === len || line.startsWith(sep, pos)) {
            closed = true
            break
          }
          break
        }
        val += line[pos]
        pos++
      }
      if (closed) {
        fields.push(val)
        i = pos
        if (i < len && line.startsWith(sep, i)) {
          i += sepLen
          continue
        }
        break
      }
    }

    let pos = i
    while (pos < len && !line.startsWith(sep, pos)) pos++
    fields.push(line.slice(i, pos))
    i = pos
    if (i < len && line.startsWith(sep, i)) {
      i += sepLen
      continue
    }
    break
  }

  return fields
}

type ParsedEntry =
  | { kind: 'bad'; line: number; raw: string; reason: 'unclosed_quote' }
  | { kind: 'row'; line: number; raw: string; fields: string[] }

function parseDataRows(text: string, startPos: number, startLine: number, sep: string): { entries: ParsedEntry[]; skippedEmpty: number } {
  const entries: ParsedEntry[] = []
  let skippedEmpty = 0
  const len = text.length
  const sepLen = sep.length
  const sepStartsWithSpace = sep[0] === ' '
  let i = startPos
  let line = startLine

  while (i < len) {
    const lineEnd = lineEndIndex(text, i)
    const firstLineText = text.slice(i, lineEnd)
    if (firstLineText.trim().length === 0) {
      skippedEmpty++
      i = lineEnd < len ? lineEnd + 1 : len
      line++
      continue
    }

    const recordStart = i
    const recordStartLine = line
    const fields: string[] = []
    let unclosedQuote = false
    let quoteStartLine = recordStartLine
    let quoteStartLineIdx = recordStart

    while (true) {
      let fieldPos = i
      if (!sepStartsWithSpace) {
        while (fieldPos < len && text[fieldPos] === ' ') fieldPos++
      }

      if (fieldPos < len && text[fieldPos] === '"') {
        quoteStartLine = line
        const prevNl = text.lastIndexOf('\n', fieldPos)
        quoteStartLineIdx = prevNl < 0 ? 0 : prevNl + 1

        let val = ''
        let pos = fieldPos + 1
        let closed = false

        while (pos < len) {
          const ch = text[pos]
          if (ch === '"') {
            if (pos + 1 < len && text[pos + 1] === '"') {
              val += '"'
              pos += 2
              continue
            }
            pos++
            if (!sepStartsWithSpace) {
              while (pos < len && text[pos] === ' ') pos++
            }
            if (pos === len || text[pos] === '\n' || text.startsWith(sep, pos)) {
              closed = true
              break
            }
            break
          }
          if (ch === '\n') {
            val += '\n'
            pos++
            line++
            continue
          }
          val += ch
          pos++
        }

        if (!closed) {
          unclosedQuote = true
          break
        }

        fields.push(val)
        i = pos
        if (i < len && text.startsWith(sep, i)) {
          i += sepLen
          continue
        }
        break
      }

      let pos = i
      while (pos < len && text[pos] !== '\n' && !text.startsWith(sep, pos)) {
        pos++
      }
      fields.push(text.slice(i, pos))
      i = pos
      if (i < len && text.startsWith(sep, i)) {
        i += sepLen
        continue
      }
      break
    }

    if (unclosedQuote) {
      const recoveryEnd = lineEndIndex(text, quoteStartLineIdx)
      const raw = text.slice(recordStart, recoveryEnd)
      entries.push({ kind: 'bad', line: recordStartLine, raw, reason: 'unclosed_quote' })
      i = recoveryEnd < len ? recoveryEnd + 1 : len
      line = quoteStartLine + 1
      continue
    }

    const raw = text.slice(recordStart, i)
    if (i < len && text[i] === '\n') {
      i++
      line++
    }
    entries.push({ kind: 'row', line: recordStartLine, raw, fields })
  }

  return { entries, skippedEmpty }
}

function formatSample(raw: string, cleanHtml: boolean): string {
  const cleaned = cleanHtml ? stripAnkiHtml(raw) : raw.trim()
  const singleLine = cleaned.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= SAMPLE_MAX_LEN) return singleLine
  return singleLine.slice(0, SAMPLE_MAX_LEN - 3).trimEnd() + '...'
}

function parsePositiveColumn(rawVal: string): number | null {
  const trimmed = rawVal.trim()
  if (!/^[1-9]\d*$/.test(trimmed)) return null
  return Number(trimmed) - 1
}

export function parseAnkiNotes(input: string, options?: AnkiParseOptions): AnkiParseResult {
  const text = normalizeInput(input)
  const len = text.length

  let separator = '\t'
  let separatorName: AnkiSeparatorName = 'tab'
  let html = false
  let columnsRaw: string | null = null
  const metaRoles = new Map<number, AnkiMetaRole>()
  let deckColIndex: number | null = null
  let headerLines = 0
  let skippedEmpty = 0

  let i = 0
  let line = 1

  while (i < len) {
    const end = lineEndIndex(text, i)
    const rawLine = text.slice(i, end)
    const trimmed = rawLine.trimStart()

    if (trimmed.length === 0) {
      skippedEmpty++
      i = end < len ? end + 1 : len
      line++
      continue
    }

    if (!trimmed.startsWith('#')) {
      break
    }

    headerLines++
    i = end < len ? end + 1 : len
    line++

    const lower = trimmed.toLowerCase()
    const colonPos = trimmed.indexOf(':')
    if (colonPos < 0) continue
    const val = trimmed.slice(colonPos + 1)

    if (lower.startsWith('#separator:')) {
      const parsedSep = parseSeparatorDirective(val)
      if (parsedSep) {
        separator = parsedSep.sep
        separatorName = parsedSep.name
      }
    } else if (lower.startsWith('#html:')) {
      const h = val.trim().toLowerCase()
      if (h === 'true') html = true
      else if (h === 'false') html = false
    } else if (lower.startsWith('#columns:')) {
      columnsRaw = val
    } else if (lower.startsWith('#guid column:')) {
      const col = parsePositiveColumn(val)
      if (col !== null) metaRoles.set(col, 'guid')
    } else if (lower.startsWith('#notetype column:')) {
      const col = parsePositiveColumn(val)
      if (col !== null) metaRoles.set(col, 'notetype')
    } else if (lower.startsWith('#deck column:')) {
      const col = parsePositiveColumn(val)
      if (col !== null) {
        metaRoles.set(col, 'deck')
        deckColIndex = col
      }
    } else if (lower.startsWith('#tags column:')) {
      const col = parsePositiveColumn(val)
      if (col !== null) metaRoles.set(col, 'tags')
    }
  }

  let headerNames: (string | null)[] = []
  if (columnsRaw !== null) {
    const headerSep =
      separator !== '\t' && !columnsRaw.includes(separator) && columnsRaw.includes('\t') ? '\t' : separator
    headerNames = splitSingleRecord(columnsRaw, headerSep).map((name) => {
      const t = name.trim()
      return t.length > 0 ? t : null
    })
  }

  const parsedData = parseDataRows(text, i, line, separator)
  skippedEmpty += parsedData.skippedEmpty

  const dataRows = parsedData.entries.filter((e): e is Extract<ParsedEntry, { kind: 'row' }> => e.kind === 'row')
  const maxRowFields = dataRows.reduce((max, row) => Math.max(max, row.fields.length), 0)
  const maxMetaIdx = metaRoles.size > 0 ? Math.max(...metaRoles.keys()) : -1
  const colCount =
    maxRowFields > 0 ? Math.max(headerNames.length, maxRowFields, maxMetaIdx + 1) : headerNames.length

  const columns: AnkiColumnInfo[] = []
  for (let idx = 0; idx < colCount; idx++) {
    const metaRole = metaRoles.get(idx)
    const isMeta = metaRole !== undefined
    let sample = ''
    for (const row of dataRows) {
      if (idx >= row.fields.length) continue
      const formatted = formatSample(row.fields[idx], html && !isMeta)
      if (formatted.length > 0) {
        sample = formatted
        break
      }
    }
    columns.push({
      index: idx,
      name: headerNames[idx] ?? null,
      isMeta,
      ...(metaRole ? { metaRole } : {}),
      sample
    })
  }

  const nonMetaIndices = columns.filter((c) => !c.isMeta).map((c) => c.index)
  const defaultTermColumn = nonMetaIndices.length >= 2 ? nonMetaIndices[0] : 0
  const defaultDefinitionColumn = nonMetaIndices.length >= 2 ? nonMetaIndices[1] : 1

  const isValidColumn = (n: number | undefined): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < colCount

  const termColumn = isValidColumn(options?.termColumn) ? options.termColumn : defaultTermColumn
  const definitionColumn = isValidColumn(options?.definitionColumn)
    ? options.definitionColumn
    : defaultDefinitionColumn
  const sameColumnError = termColumn === definitionColumn

  const cards: ParsedCard[] = []
  const badLines: AnkiBadLine[] = []

  for (const entry of parsedData.entries) {
    if (entry.kind === 'bad') {
      badLines.push({ line: entry.line, raw: entry.raw, reason: entry.reason })
      continue
    }
    if (sameColumnError) {
      badLines.push({ line: entry.line, raw: entry.raw, reason: 'same_column' })
      continue
    }
    if (entry.fields.length <= Math.max(termColumn, definitionColumn)) {
      badLines.push({ line: entry.line, raw: entry.raw, reason: 'missing_columns' })
      continue
    }
    const rawTerm = entry.fields[termColumn]
    const rawDef = entry.fields[definitionColumn]
    const term = html ? stripAnkiHtml(rawTerm) : rawTerm.trim()
    const definition = html ? stripAnkiHtml(rawDef) : rawDef.trim()

    if (!term) {
      badLines.push({ line: entry.line, raw: entry.raw, reason: 'empty_term' })
      continue
    }
    if (!definition) {
      badLines.push({ line: entry.line, raw: entry.raw, reason: 'empty_definition' })
      continue
    }
    if (term.length > LIMITS.text || definition.length > LIMITS.text) {
      badLines.push({ line: entry.line, raw: entry.raw, reason: 'too_long' })
      continue
    }
    cards.push({ term, definition, line: entry.line })
  }

  let suggestedTitle: string | null = null
  if (deckColIndex !== null && dataRows.length > 0) {
    const deckNames = dataRows.map((row) => (row.fields[deckColIndex] ?? '').trim())
    if (deckNames.every((name) => name.length > 0)) {
      const unique = new Set(deckNames)
      if (unique.size === 1) {
        suggestedTitle = deckNames[0].slice(0, LIMITS.title)
      }
    }
  }

  return {
    cards,
    badLines,
    skippedEmpty,
    separator,
    separatorName,
    html,
    columns,
    defaultTermColumn,
    defaultDefinitionColumn,
    termColumn,
    definitionColumn,
    sameColumnError,
    suggestedTitle,
    headerLines
  }
}
