import { LIMITS } from './dbTypes'

export type SeparatorKind = 'tab' | 'comma' | 'dash' | 'custom'

export interface ParseOptions {
  separator: SeparatorKind
  customSeparator?: string
}

export interface ParsedCard {
  term: string
  definition: string
  line: number
}

export type BadLineReason =
  | 'missing_separator'
  | 'empty_term'
  | 'empty_definition'
  | 'unclosed_quote'
  | 'extra_columns'
  | 'too_long'

export interface BadLine {
  line: number
  raw: string
  reason: BadLineReason
}

export interface ParseResult {
  cards: ParsedCard[]
  badLines: BadLine[]
  skippedEmpty: number
  invalidSeparator: boolean
}

export const MAX_IMPORT_CARDS = 1000
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024

function normalizeInput(input: string): string {
  const withoutBom = input.startsWith('\uFEFF') ? input.slice(1) : input
  return withoutBom.replace(/\r\n?/g, '\n')
}

function lineEndIndex(text: string, from: number): number {
  const nl = text.indexOf('\n', from)
  return nl < 0 ? text.length : nl
}

function pushValidatedRecord(
  fields: string[],
  line: number,
  raw: string,
  cards: ParsedCard[],
  badLines: BadLine[],
  checkExtraColumns: boolean
): void {
  if (fields.length < 2) {
    badLines.push({ line, raw, reason: 'missing_separator' })
    return
  }
  if (checkExtraColumns && fields.slice(2).some((f) => f.trim().length > 0)) {
    badLines.push({ line, raw, reason: 'extra_columns' })
    return
  }
  const term = fields[0].trim()
  const definition = fields[1].trim()
  if (!term) {
    badLines.push({ line, raw, reason: 'empty_term' })
    return
  }
  if (!definition) {
    badLines.push({ line, raw, reason: 'empty_definition' })
    return
  }
  if (term.length > LIMITS.text || definition.length > LIMITS.text) {
    badLines.push({ line, raw, reason: 'too_long' })
    return
  }
  cards.push({ term, definition, line })
}

// Parse RFC 4180 delimited records (tab, comma, custom) with accurate 1-based line numbers.
function parseDelimited(text: string, sep: string): ParseResult {
  const cards: ParsedCard[] = []
  const badLines: BadLine[] = []
  let skippedEmpty = 0

  const len = text.length
  const sepLen = sep.length
  const sepStartsWithSpace = sep[0] === ' '

  let i = 0
  let line = 1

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
      // Allow optional leading spaces before an opening quote when separator does not start with space.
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
            // Unexpected characters after closing quote: treat as malformed/unclosed quote.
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

      // Unquoted field: read up to sep, \n, or EOF.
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
      badLines.push({ line: recordStartLine, raw, reason: 'unclosed_quote' })
      i = recoveryEnd < len ? recoveryEnd + 1 : len
      line = quoteStartLine + 1
      continue
    }

    const raw = text.slice(recordStart, i)
    if (i < len && text[i] === '\n') {
      i++
      line++
    }
    pushValidatedRecord(fields, recordStartLine, raw, cards, badLines, true)
  }

  return { cards, badLines, skippedEmpty, invalidSeparator: false }
}

interface QuotedReadResult {
  closed: boolean
  value: string
  endPos: number
  endLine: number
}

function readQuotedSegment(text: string, openQuotePos: number, startLine: number): QuotedReadResult {
  const len = text.length
  let pos = openQuotePos + 1
  let line = startLine
  let val = ''

  while (pos < len) {
    const ch = text[pos]
    if (ch === '"') {
      if (pos + 1 < len && text[pos + 1] === '"') {
        val += '"'
        pos += 2
        continue
      }
      return { closed: true, value: val, endPos: pos + 1, endLine: line }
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

  return { closed: false, value: val, endPos: pos, endLine: line }
}

function findDashSplitIndex(lineText: string): number {
  let firstUnquotedDash = -1
  let inQuotes = false

  for (let idx = 0; idx < lineText.length; idx++) {
    const ch = lineText[idx]
    if (ch === '"') {
      if (inQuotes) {
        if (idx + 1 < lineText.length && lineText[idx + 1] === '"') {
          idx++
        } else {
          inQuotes = false
        }
      } else if (idx === 0 || lineText[idx - 1] === ' ' || lineText[idx - 1] === '\t' || lineText[idx - 1] === '-') {
        inQuotes = true
      }
      continue
    }
    if (inQuotes) continue
    if (ch === '-') {
      if (firstUnquotedDash < 0) firstUnquotedDash = idx
      const prev = idx > 0 ? lineText[idx - 1] : ''
      const next = idx + 1 < lineText.length ? lineText[idx + 1] : ''
      const leftPad = idx === 0 || prev === ' ' || prev === '\t'
      const rightPad = idx === lineText.length - 1 || next === ' ' || next === '\t'
      if (leftPad && rightPad) return idx
    }
  }

  return firstUnquotedDash
}

// Parse dash-separated records: prefer whitespace-padded hyphen outside quotes so hyphenated words stay intact.
function parseDash(text: string): ParseResult {
  const cards: ParsedCard[] = []
  const badLines: BadLine[] = []
  let skippedEmpty = 0

  const len = text.length
  let i = 0
  let line = 1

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

    let pos = i
    while (pos < lineEnd && (text[pos] === ' ' || text[pos] === '\t')) pos++

    if (pos < len && text[pos] === '"') {
      const termQuote = readQuotedSegment(text, pos, line)
      if (!termQuote.closed) {
        badLines.push({ line: recordStartLine, raw: firstLineText, reason: 'unclosed_quote' })
        i = lineEnd < len ? lineEnd + 1 : len
        line = recordStartLine + 1
        continue
      }

      let afterTerm = termQuote.endPos
      const curLine = termQuote.endLine
      const curLineEnd = lineEndIndex(text, afterTerm)
      while (afterTerm < curLineEnd && (text[afterTerm] === ' ' || text[afterTerm] === '\t')) afterTerm++

      if (afterTerm === curLineEnd) {
        const raw = text.slice(recordStart, curLineEnd)
        badLines.push({ line: recordStartLine, raw, reason: 'missing_separator' })
        i = curLineEnd < len ? curLineEnd + 1 : len
        line = curLine + 1
        continue
      }

      if (text[afterTerm] !== '-') {
        const raw = text.slice(recordStart, curLineEnd)
        badLines.push({ line: recordStartLine, raw, reason: 'unclosed_quote' })
        i = curLineEnd < len ? curLineEnd + 1 : len
        line = curLine + 1
        continue
      }

      let defStart = afterTerm + 1
      while (defStart < curLineEnd && (text[defStart] === ' ' || text[defStart] === '\t')) defStart++

      let defValue: string
      let endPos = curLineEnd
      let endLine = curLine

      if (defStart < curLineEnd && text[defStart] === '"') {
        const defQuote = readQuotedSegment(text, defStart, curLine)
        if (!defQuote.closed) {
          const raw = text.slice(recordStart, curLineEnd)
          badLines.push({ line: recordStartLine, raw, reason: 'unclosed_quote' })
          i = curLineEnd < len ? curLineEnd + 1 : len
          line = curLine + 1
          continue
        }
        let afterDef = defQuote.endPos
        const defEndLineEnd = lineEndIndex(text, afterDef)
        while (afterDef < defEndLineEnd && (text[afterDef] === ' ' || text[afterDef] === '\t')) afterDef++
        if (afterDef !== defEndLineEnd) {
          const raw = text.slice(recordStart, defEndLineEnd)
          badLines.push({ line: recordStartLine, raw, reason: 'unclosed_quote' })
          i = defEndLineEnd < len ? defEndLineEnd + 1 : len
          line = defQuote.endLine + 1
          continue
        }
        defValue = defQuote.value
        endPos = defEndLineEnd
        endLine = defQuote.endLine
      } else {
        defValue = text.slice(defStart, curLineEnd)
      }

      const raw = text.slice(recordStart, endPos)
      i = endPos < len ? endPos + 1 : len
      line = endLine + 1
      pushValidatedRecord([termQuote.value, defValue], recordStartLine, raw, cards, badLines, false)
      continue
    }

    const splitIdx = findDashSplitIndex(firstLineText)
    if (splitIdx < 0) {
      badLines.push({ line: recordStartLine, raw: firstLineText, reason: 'missing_separator' })
      i = lineEnd < len ? lineEnd + 1 : len
      line++
      continue
    }

    const termPart = firstLineText.slice(0, splitIdx)
    let defStart = recordStart + splitIdx + 1
    while (defStart < lineEnd && (text[defStart] === ' ' || text[defStart] === '\t')) defStart++

    if (defStart < lineEnd && text[defStart] === '"') {
      const defQuote = readQuotedSegment(text, defStart, recordStartLine)
      if (!defQuote.closed) {
        badLines.push({ line: recordStartLine, raw: firstLineText, reason: 'unclosed_quote' })
        i = lineEnd < len ? lineEnd + 1 : len
        line++
        continue
      }
      let afterDef = defQuote.endPos
      const defEndLineEnd = lineEndIndex(text, afterDef)
      while (afterDef < defEndLineEnd && (text[afterDef] === ' ' || text[afterDef] === '\t')) afterDef++
      if (afterDef !== defEndLineEnd) {
        const raw = text.slice(recordStart, defEndLineEnd)
        badLines.push({ line: recordStartLine, raw, reason: 'unclosed_quote' })
        i = defEndLineEnd < len ? defEndLineEnd + 1 : len
        line = defQuote.endLine + 1
        continue
      }
      const raw = text.slice(recordStart, defEndLineEnd)
      i = defEndLineEnd < len ? defEndLineEnd + 1 : len
      line = defQuote.endLine + 1
      pushValidatedRecord([termPart, defQuote.value], recordStartLine, raw, cards, badLines, false)
      continue
    }

    const defPart = text.slice(defStart, lineEnd)
    i = lineEnd < len ? lineEnd + 1 : len
    line++
    pushValidatedRecord([termPart, defPart], recordStartLine, firstLineText, cards, badLines, false)
  }

  return { cards, badLines, skippedEmpty, invalidSeparator: false }
}

export function parseCards(input: string, options: ParseOptions): ParseResult {
  if (options.separator === 'custom') {
    const customSep = options.customSeparator ?? ''
    if (customSep.length === 0 || /[\r\n]/.test(customSep)) {
      return { cards: [], badLines: [], skippedEmpty: 0, invalidSeparator: true }
    }
    const normalized = normalizeInput(input)
    if (!normalized) return { cards: [], badLines: [], skippedEmpty: 0, invalidSeparator: false }
    return parseDelimited(normalized, customSep)
  }

  const normalized = normalizeInput(input)
  if (!normalized) return { cards: [], badLines: [], skippedEmpty: 0, invalidSeparator: false }

  if (options.separator === 'tab') return parseDelimited(normalized, '\t')
  if (options.separator === 'comma') return parseDelimited(normalized, ',')
  return parseDash(normalized)
}

function hasPaddedDashOutsideQuotes(line: string): boolean {
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes) {
        if (i + 1 < line.length && line[i + 1] === '"') i++
        else inQuotes = false
      } else if (i === 0 || line[i - 1] === ' ' || line[i - 1] === '\t') {
        inQuotes = true
      }
      continue
    }
    if (inQuotes) continue
    if (ch === '-' && i > 0 && (line[i - 1] === ' ' || line[i - 1] === '\t') && i + 1 < line.length && (line[i + 1] === ' ' || line[i + 1] === '\t')) {
      return true
    }
  }
  return false
}

export function detectSeparator(text: string, fileName?: string): SeparatorKind {
  if (fileName) {
    const lower = fileName.trim().toLowerCase()
    if (lower.endsWith('.tsv')) return 'tab'
    if (lower.endsWith('.csv')) return 'comma'
  }

  const normalized = normalizeInput(text)
  const nonEmptyLines = normalized
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .slice(0, 30)

  if (nonEmptyLines.length === 0) return 'tab'

  const sample = nonEmptyLines.join('\n')
  const hasTab = sample.includes('\t')
  const paddedDashLines = nonEmptyLines.filter(hasPaddedDashOutsideQuotes).length
  const hasComma = sample.includes(',')

  const tabScore = hasTab ? parseCards(sample, { separator: 'tab' }).cards.length : 0
  const dashScore = paddedDashLines > 0 ? Math.min(parseCards(sample, { separator: 'dash' }).cards.length, paddedDashLines) : 0
  const commaScore = hasComma ? parseCards(sample, { separator: 'comma' }).cards.length : 0

  const best = Math.max(tabScore, dashScore, commaScore)
  if (best > 0) {
    if (tabScore === best) return 'tab'
    if (dashScore === best) return 'dash'
    return 'comma'
  }

  if (hasTab) return 'tab'
  if (paddedDashLines > 0) return 'dash'
  if (hasComma) return 'comma'
  return 'tab'
}

export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').trim()
  if (!base) return ''
  const lastDot = base.lastIndexOf('.')
  const stem = lastDot > 0 ? base.slice(0, lastDot) : lastDot === 0 ? '' : base
  return stem.trim().slice(0, LIMITS.title).trim()
}
