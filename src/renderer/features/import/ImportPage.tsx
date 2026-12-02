import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  buildAiImportPrompt,
  looksLikeJsonImport,
  parseAiSetJson,
  type AiBadCardReason,
  type AiJsonErrorCode
} from '../../../shared/aiImport'
import { LIMITS, type Folder } from '../../../shared/dbTypes'
import {
  isAnkiPlainText,
  parseAnkiNotes,
  type AnkiBadLineReason,
  type AnkiColumnInfo,
  type AnkiSeparatorName
} from '../../../shared/parseAnki'
import {
  MAX_IMPORT_CARDS,
  MAX_IMPORT_FILE_BYTES,
  detectSeparator,
  parseCards,
  titleFromFileName,
  type BadLineReason,
  type SeparatorKind
} from '../../../shared/parseCards'
import { cardCountLabel } from '../../../shared/plural'
import { useI18n } from '../../i18n'
import { isAndroidPlatform } from '../../platform'
import type { Strings } from '../../strings'
import { callApi, checkTitle, mapError } from '../sets/draft'
import { ErrorNote } from '../sets/Modal'
import '../sets/sets.css'
import '../study/flashcards.css'
import './import.css'

const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'
const PREVIEW_ROW_CAP = 200
const DESKTOP_IMPORT_ACCEPT = '.txt,.csv,.tsv,.json,text/plain,text/csv,text/tab-separated-values,application/json'

export function getImportFileAccept(android: boolean = isAndroidPlatform()): string {
  return android ? '*/*' : DESKTOP_IMPORT_ACCEPT
}

const SEP_OPTIONS: readonly { kind: SeparatorKind; testid: string }[] = [
  { kind: 'tab', testid: 'import-sep-tab' },
  { kind: 'comma', testid: 'import-sep-comma' },
  { kind: 'dash', testid: 'import-sep-dash' },
  { kind: 'custom', testid: 'import-sep-custom' }
]

function sepLabel(kind: SeparatorKind, t: Strings): string {
  switch (kind) {
    case 'tab':
      return t.importSepTab
    case 'comma':
      return t.importSepComma
    case 'dash':
      return t.importSepDash
    case 'custom':
      return t.importSepCustom
  }
}

function badReasonLabel(reason: BadLineReason | AnkiBadLineReason, t: Strings): string {
  switch (reason) {
    case 'missing_separator':
      return t.importReasonMissingSep
    case 'missing_columns':
      return t.importReasonMissingCols
    case 'empty_term':
      return t.importReasonEmptyTerm
    case 'empty_definition':
      return t.importReasonEmptyDef
    case 'unclosed_quote':
      return t.importReasonUnclosedQuote
    case 'extra_columns':
      return t.importReasonExtraCols
    case 'too_long':
      return t.importReasonTooLong
    case 'same_column':
      return t.importAnkiErrSameCol
  }
}

function aiBadCardReasonLabel(reason: AiBadCardReason, t: Strings): string {
  switch (reason) {
    case 'not_object':
      return t.importJsonReasonNotObject
    case 'empty_term':
      return t.importReasonEmptyTerm
    case 'empty_definition':
      return t.importReasonEmptyDef
    case 'too_long':
      return t.importReasonTooLong
    case 'invalid_starred':
      return t.importJsonReasonBadStarred
  }
}

function aiJsonErrorLabel(code: AiJsonErrorCode, t: Strings): string {
  switch (code) {
    case 'invalid_syntax':
      return t.importJsonErrSyntax
    case 'unsupported_version':
      return t.importJsonErrVersion
    case 'missing_cards':
      return t.importJsonErrMissingCards
    case 'empty_cards':
      return t.importJsonErrEmptyCards
    case 'too_many_cards':
      return t.importErrTooMany
    case 'invalid_title':
      return t.importJsonErrTitle
    case 'invalid_description':
      return t.importJsonErrDesc
  }
}

function ankiSepLabel(name: AnkiSeparatorName, sep: string, t: Strings): string {
  switch (name) {
    case 'tab':
      return t.importAnkiSepTab
    case 'comma':
      return t.importAnkiSepComma
    case 'semicolon':
      return t.importAnkiSepSemicolon
    case 'colon':
      return t.importAnkiSepColon
    case 'space':
      return t.importAnkiSepSpace
    case 'pipe':
      return t.importAnkiSepPipe
    case 'custom':
      return t.importAnkiSepCustom.replace('{sep}', sep)
  }
}

function formatAnkiColumnOption(col: AnkiColumnInfo, t: Strings): string {
  const base = col.name ?? t.importAnkiColNum.replace('{num}', String(col.index + 1))
  if (!col.sample) return base
  const short = col.sample.length > 24 ? col.sample.slice(0, 21).trimEnd() + '...' : col.sample
  return `${base}: ${short}`
}

export function ImportPage({
  initialFolderId,
  onBack,
  onImported
}: {
  initialFolderId: number | null
  onBack: () => void
  onImported: (id: number) => void
}) {
  const { lang, t } = useI18n()
  const [folders, setFolders] = useState<Folder[] | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [folderId, setFolderId] = useState<number | null>(initialFolderId)
  const [separator, setSeparator] = useState<SeparatorKind>('tab')
  const [customSep, setCustomSep] = useState(';')
  const [rawText, setRawText] = useState('')
  const [fileName, setFileName] = useState('')
  const [fileIsJson, setFileIsJson] = useState(false)
  const [ankiTermCol, setAnkiTermCol] = useState<number | null>(null)
  const [ankiDefCol, setAnkiDefCol] = useState<number | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [promptCopied, setPromptCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const fileRef = useRef<HTMLInputElement>(null)
  const autoTitleRef = useRef('')
  const autoDescRef = useRef('')
  const copyTimerRef = useRef<number | null>(null)
  const backRef = useRef(onBack)
  backRef.current = onBack

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const handleCopyAiPrompt = useCallback(async () => {
    setCopyError(null)
    const res = await callApi(window.fateqviz.copyText(buildAiImportPrompt(lang)))
    if (!res.ok) {
      setPromptCopied(false)
      setCopyError(t.importAiPromptCopyErr)
      return
    }
    setPromptCopied(true)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = window.setTimeout(() => {
      setPromptCopied(false)
      copyTimerRef.current = null
    }, 2500)
  }, [lang, t])

  const applyAutoTitle = useCallback((next: string) => {
    setTitle((cur) => {
      if (cur.trim() === '' || cur === autoTitleRef.current) {
        autoTitleRef.current = next
        return next
      }
      return cur
    })
  }, [])

  const applyAutoDesc = useCallback((next: string) => {
    setDescription((cur) => {
      if (cur.trim() === '' || cur === autoDescRef.current) {
        autoDescRef.current = next
        return next
      }
      return cur
    })
  }, [])

  useEffect(() => {
    void (async () => {
      const fr = await callApi(window.fateqviz.db.listFolders())
      if (!fr.ok) {
        setFolders([])
        setSubmitError(mapError(fr.error, t))
        return
      }
      setFolders(fr.data)
      if (initialFolderId !== null && !fr.data.some((f) => f.id === initialFolderId)) {
        setFolderId(null)
      }
    })()
  }, [initialFolderId, t])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key !== 'Escape') return
      const target = e.target instanceof HTMLElement ? e.target : null
      if (target?.tagName === 'SELECT') return
      e.preventDefault()
      backRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const jsonState = useMemo(() => {
    if (!looksLikeJsonImport(rawText, fileIsJson)) return null
    return parseAiSetJson(rawText)
  }, [rawText, fileIsJson])

  const ankiParsed = useMemo(() => {
    if (jsonState || !isAnkiPlainText(rawText)) return null
    return parseAnkiNotes(rawText, {
      termColumn: ankiTermCol ?? undefined,
      definitionColumn: ankiDefCol ?? undefined
    })
  }, [jsonState, rawText, ankiTermCol, ankiDefCol])

  const isAnki = ankiParsed !== null

  const parsed = useMemo(
    () =>
      jsonState || isAnki
        ? { cards: [], badLines: [], skippedEmpty: 0, invalidSeparator: false }
        : parseCards(rawText, { separator, customSeparator: customSep }),
    [jsonState, isAnki, rawText, separator, customSep]
  )

  const isJsonValid = jsonState !== null && jsonState.ok
  const isJsonInvalid = jsonState !== null && !jsonState.ok
  const jsonErrorText = isJsonInvalid ? aiJsonErrorLabel(jsonState.code, t) : null

  const flaggedItems = useMemo(() => {
    if (jsonState) {
      if (!jsonState.ok) return []
      return jsonState.data.badCards.map((b, idx) => ({
        key: `json-bad-${b.index}-${idx}`,
        label: t.importCardNum.replace('{num}', String(b.index)),
        reason: aiBadCardReasonLabel(b.reason, t),
        raw: b.raw
      }))
    }
    const lines = isAnki ? ankiParsed.badLines : parsed.badLines
    return lines.map((b, idx) => ({
      key: `${b.line}-${idx}`,
      label: t.importLineNum.replace('{line}', String(b.line)),
      reason: badReasonLabel(b.reason, t),
      raw: b.raw
    }))
  }, [jsonState, isAnki, ankiParsed, parsed.badLines, t])

  const cardsToImport = useMemo(() => {
    if (jsonState) {
      if (!jsonState.ok) return []
      return jsonState.data.cards.map((c, idx) => ({
        term: c.term,
        definition: c.definition,
        starred: c.starred,
        key: `json-${idx}`
      }))
    }
    if (ankiParsed) {
      return ankiParsed.cards.map((c, idx) => ({
        term: c.term,
        definition: c.definition,
        starred: 0 as const,
        key: `anki-${c.line}-${idx}`
      }))
    }
    return parsed.cards.map((c, idx) => ({
      term: c.term,
      definition: c.definition,
      starred: 0 as const,
      key: `${c.line}-${idx}`
    }))
  }, [jsonState, ankiParsed, parsed.cards])

  const loaded = folders !== null
  const previewRows = cardsToImport.slice(0, PREVIEW_ROW_CAP)

  const handleFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const input = e.currentTarget
      const file = input.files?.[0]
      input.value = ''
      if (!file) return

      setSubmitError(null)
      if (file.size > MAX_IMPORT_FILE_BYTES) {
        setFileError(t.importErrFileTooLarge)
        return
      }

      try {
        const content = await file.text()
        const isJsonFile = file.name.trim().toLowerCase().endsWith('.json')
        const looksJson = looksLikeJsonImport(content, isJsonFile)
        const jsonRes = looksJson ? parseAiSetJson(content) : null

        setFileName(file.name)
        setRawText(content)
        setAnkiTermCol(null)
        setAnkiDefCol(null)

        if (jsonRes?.ok) {
          setFileIsJson(true)
          setFileError(null)
          const suggestedTitle = jsonRes.data.title || titleFromFileName(file.name)
          if (suggestedTitle) applyAutoTitle(suggestedTitle)
          if (jsonRes.data.description !== null) applyAutoDesc(jsonRes.data.description)
          return
        }

        if (isJsonFile || (looksJson && jsonRes && !jsonRes.ok)) {
          setFileIsJson(true)
          setFileError(jsonRes && !jsonRes.ok ? aiJsonErrorLabel(jsonRes.code, t) : t.importErrInvalidJson)
          return
        }

        setFileIsJson(false)
        setFileError(null)
        if (isAnkiPlainText(content)) {
          const suggested = titleFromFileName(file.name) || parseAnkiNotes(content).suggestedTitle || ''
          if (suggested) applyAutoTitle(suggested)
          return
        }
        setSeparator(detectSeparator(content, file.name))
        const suggested = titleFromFileName(file.name)
        if (suggested) applyAutoTitle(suggested)
      } catch {
        setFileError(t.importErrFileRead)
      }
    },
    [applyAutoTitle, applyAutoDesc, t]
  )

  const handleSubmit = useCallback(async () => {
    if (busy) return
    if (isJsonInvalid) {
      setSubmitError(jsonErrorText ?? t.importErrInvalidJson)
      return
    }
    if (ankiParsed?.sameColumnError) {
      setSubmitError(t.importAnkiErrSameCol)
      return
    }
    if (!isJsonValid && !isAnki && parsed.invalidSeparator) {
      setSubmitError(t.importErrCustomSep)
      return
    }
    const titleCheck = checkTitle(title)
    if (titleCheck === 'empty') {
      setSubmitError(t.errTitleEmpty)
      return
    }
    if (titleCheck === 'too-long' || description.trim().length > LIMITS.description) {
      setSubmitError(t.errTooLong)
      return
    }
    if (cardsToImport.length === 0) {
      setSubmitError(t.importErrNoCards)
      return
    }
    if (cardsToImport.length > MAX_IMPORT_CARDS) {
      setSubmitError(t.importErrTooMany)
      return
    }

    setSubmitError(null)
    setBusy(true)
    const res = await callApi(
      window.fateqviz.db.createSet({
        title,
        description,
        folderId,
        cards: cardsToImport.map(({ term, definition, starred }) => ({ term, definition, starred }))
      })
    )
    setBusy(false)
    if (res.ok) {
      onImported(res.data.id)
    } else {
      setSubmitError(mapError(res.error, t))
    }
  }, [busy, isJsonInvalid, jsonErrorText, isJsonValid, isAnki, ankiParsed, parsed.invalidSeparator, title, description, folderId, cardsToImport, onImported, t])

  return (
    <div className="stage study-stage import-stage page-enter" data-testid="import" data-loaded={loaded}>
      <ImportCorners />
      <div className="stage__body import__body">
        <header className="study__head import__head">
          <div className="study__head-left">
            <button type="button" className="btn" data-testid="btn-import-back" onClick={onBack}>
              ← {t.back}
            </button>
          </div>
          <div className="study__heading">
            <Star className="stage__star" />
            <h1 className="study__title" data-testid="import-heading">{t.importHeading}</h1>
            <Star className="stage__star" />
          </div>
          <div className="study__head-right">
            <span className="import__count" data-testid="import-count">
              {cardCountLabel(cardsToImport.length, lang)}
            </span>
          </div>
        </header>

        <div className="stage__rule" aria-hidden="true">
          <Star className="stage__rule-star" />
        </div>

        <div className="stage__scroll import__scroll">
          <div className="import-rights" data-testid="import-rights-notice">
            <ShieldIcon className="import-rights__icon" />
            <p className="import-rights__text">{t.importRightsNotice}</p>
          </div>

          <div className="import-layout">
            <section className={`import-card import-source${isAnki ? ' import-source--anki' : ''}`}>
              <div className="import-card__inner">
                <div className="import-meta">
                  <label className="field import-field">
                    <span>{t.fieldTitle}</span>
                    <input
                      type="text"
                      data-testid="import-title"
                      maxLength={LIMITS.title}
                      placeholder={t.importTitlePlaceholder}
                      value={title}
                      onChange={(e) => {
                        setSubmitError(null)
                        setTitle(e.target.value)
                      }}
                    />
                  </label>

                  <label className="field import-field">
                    <span>{t.folder}</span>
                    <select
                      data-testid="import-folder"
                      value={folderId === null ? '' : String(folderId)}
                      onChange={(e) => setFolderId(e.target.value === '' ? null : Number(e.target.value))}
                    >
                      <option value="">{t.noFolder}</option>
                      {folders?.map((f) => (
                        <option key={f.id} value={String(f.id)}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="field import-field">
                  <span>{t.fieldDescription}</span>
                  <input
                    type="text"
                    data-testid="import-description"
                    maxLength={LIMITS.description}
                    value={description}
                    onChange={(e) => {
                      setSubmitError(null)
                      setDescription(e.target.value)
                    }}
                  />
                </label>

                <div className="import-file-row">
                  <input
                    ref={fileRef}
                    type="file"
                    accept={getImportFileAccept()}
                    className="sr-only"
                    tabIndex={-1}
                    data-testid="import-file"
                    onChange={(e) => void handleFileChange(e)}
                  />
                  <button
                    type="button"
                    className="btn import-file-btn"
                    data-testid="btn-import-file"
                    onClick={() => fileRef.current?.click()}
                  >
                    {t.importChooseFile}
                  </button>
                  <span className="import-file-name" data-testid="import-file-name">
                    {fileName || t.importNoFile}
                  </span>
                </div>
                {fileError && <ErrorNote text={fileError} testid="import-file-error" />}

                <div className="import-sep">
                  <span className="import-sep__label">{t.importSepLabel}</span>
                  <div className="import-sep__bar" role="group" aria-label={t.importSepLabel}>
                    {SEP_OPTIONS.map((opt) => {
                      const active = !isJsonValid && !isAnki && separator === opt.kind
                      return (
                        <button
                          key={opt.kind}
                          type="button"
                          className={`pill import-sep__pill${active ? ' pill--active' : ''}`}
                          aria-pressed={active}
                          disabled={isJsonValid || isJsonInvalid || isAnki}
                          data-testid={opt.testid}
                          onClick={() => {
                            setSubmitError(null)
                            setSeparator(opt.kind)
                          }}
                        >
                          {sepLabel(opt.kind, t)}
                        </button>
                      )
                    })}
                    {!isJsonValid && !isJsonInvalid && !isAnki && separator === 'custom' && (
                      <input
                        type="text"
                        className="import-sep__custom"
                        data-testid="import-sep-custom-input"
                        aria-label={t.importSepCustomPlaceholder}
                        placeholder={t.importSepCustomPlaceholder}
                        value={customSep}
                        onChange={(e) => {
                          setSubmitError(null)
                          setCustomSep(e.target.value)
                        }}
                      />
                    )}
                  </div>
                </div>

                {isAnki && ankiParsed && (
                  <div className="import-anki" data-testid="import-anki-controls">
                    <div className="import-anki__summary" data-testid="import-anki-summary">
                      {t.importAnkiSummary
                        .replace('{sep}', ankiSepLabel(ankiParsed.separatorName, ankiParsed.separator, t))
                        .replace('{html}', ankiParsed.html ? t.importAnkiHtmlStripped : t.importAnkiHtmlPlain)}
                    </div>
                    <div className="import-anki__cols">
                      <label className="field import-field">
                        <span>{t.importAnkiTermCol}</span>
                        <select
                          data-testid="import-anki-term-col"
                          value={String(ankiParsed.termColumn)}
                          onChange={(e) => {
                            setSubmitError(null)
                            setAnkiTermCol(Number(e.target.value))
                          }}
                        >
                          {ankiParsed.columns.map((col) => (
                            <option key={col.index} value={String(col.index)}>
                              {formatAnkiColumnOption(col, t)}
                            </option>
                          ))}
                          {!ankiParsed.columns.some((col) => col.index === ankiParsed.termColumn) && (
                            <option value={String(ankiParsed.termColumn)}>
                              {t.importAnkiColNum.replace('{num}', String(ankiParsed.termColumn + 1))}
                            </option>
                          )}
                        </select>
                      </label>
                      <label className="field import-field">
                        <span>{t.importAnkiDefCol}</span>
                        <select
                          data-testid="import-anki-def-col"
                          value={String(ankiParsed.definitionColumn)}
                          onChange={(e) => {
                            setSubmitError(null)
                            setAnkiDefCol(Number(e.target.value))
                          }}
                        >
                          {ankiParsed.columns.map((col) => (
                            <option key={col.index} value={String(col.index)}>
                              {formatAnkiColumnOption(col, t)}
                            </option>
                          ))}
                          {!ankiParsed.columns.some((col) => col.index === ankiParsed.definitionColumn) && (
                            <option value={String(ankiParsed.definitionColumn)}>
                              {t.importAnkiColNum.replace('{num}', String(ankiParsed.definitionColumn + 1))}
                            </option>
                          )}
                        </select>
                      </label>
                    </div>
                    {ankiParsed.sameColumnError && (
                      <ErrorNote text={t.importAnkiErrSameCol} testid="import-anki-same-col-error" />
                    )}
                  </div>
                )}

                <div className="field import-field import-field--grow">
                  <div className="import-paste-head">
                    <label className="import-paste-head__label" htmlFor="import-paste-input">
                      {t.importPasteLabel}
                    </label>
                    <button
                      type="button"
                      className={`import-ai-btn${promptCopied ? ' import-ai-btn--copied' : ''}`}
                      data-testid="btn-copy-ai-prompt"
                      title={t.importAiPromptTooltip}
                      onClick={() => void handleCopyAiPrompt()}
                    >
                      {promptCopied ? (
                        <span
                          className="import-ai-btn__copied"
                          data-testid="import-ai-prompt-copied"
                          role="status"
                          aria-live="polite"
                        >
                          <CheckIcon className="import-ai-btn__icon" />
                          <span>{t.importAiPromptCopied}</span>
                        </span>
                      ) : (
                        <>
                          <CopyIcon className="import-ai-btn__icon" />
                          <span>{t.importAiPromptBtn}</span>
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    id="import-paste-input"
                    className="import-textarea"
                    data-testid="import-text"
                    rows={isAnki ? 1 : 3}
                    placeholder={t.importPastePlaceholder}
                    value={rawText}
                    onChange={(e) => {
                      const next = e.target.value
                      setSubmitError(null)
                      setRawText(next)
                      const trimmed = next.replace(/^\uFEFF/, '').trimStart()
                      if (trimmed.length === 0) {
                        setFileIsJson(false)
                        setFileError(null)
                        setFileName('')
                        setAnkiTermCol(null)
                        setAnkiDefCol(null)
                      } else if (isAnkiPlainText(next)) {
                        if (!isAnki) {
                          setAnkiTermCol(null)
                          setAnkiDefCol(null)
                        }
                        if (fileIsJson) {
                          setFileIsJson(false)
                          setFileError(null)
                        }
                        if (!fileName) {
                          const ankiRes = parseAnkiNotes(next)
                          if (ankiRes.suggestedTitle) applyAutoTitle(ankiRes.suggestedTitle)
                        }
                      } else {
                        if (isAnki) {
                          setAnkiTermCol(null)
                          setAnkiDefCol(null)
                        }
                        if (looksLikeJsonImport(next, false)) {
                          const jr = parseAiSetJson(next)
                          if (jr.ok) {
                            setFileError(null)
                            if (jr.data.title) applyAutoTitle(jr.data.title)
                            if (jr.data.description !== null) applyAutoDesc(jr.data.description)
                          }
                        } else if (fileIsJson && !trimmed.startsWith('{') && !trimmed.startsWith('[')) {
                          setFileIsJson(false)
                          setFileError(null)
                        }
                      }
                    }}
                  />
                  {copyError && <ErrorNote text={copyError} testid="import-ai-copy-error" />}
                </div>

                {submitError && <ErrorNote text={submitError} testid="import-error" />}

                <div className="import-actions">
                  <button
                    type="button"
                    className="btn btn--primary import-submit-btn"
                    data-testid="btn-import-submit"
                    disabled={busy || Boolean(ankiParsed?.sameColumnError)}
                    onClick={() => void handleSubmit()}
                  >
                    {t.importSubmit}
                  </button>
                  <span className="study__hint">{t.importKeysHint}</span>
                </div>
              </div>
            </section>

            <section className="import-card import-preview" data-testid="import-preview">
              <div className="import-card__inner">
                <div className="import-preview__head">
                  <h2 className="import-preview__title">{t.importPreviewTitle}</h2>
                  <div className="import-preview__stats">
                    {isJsonValid && (
                      <span className="import-stat import-stat--json" data-testid="import-json-badge">
                        <CheckIcon className="import-stat__icon" />
                        <span>{t.importJsonBadge}</span>
                      </span>
                    )}
                    {isAnki && (
                      <span className="import-stat import-stat--json" data-testid="import-anki-badge">
                        <CheckIcon className="import-stat__icon" />
                        <span>{t.importAnkiBadge}</span>
                      </span>
                    )}
                    <span
                      className="import-stat import-stat--valid"
                      data-testid="import-valid-count"
                      data-count={cardsToImport.length}
                    >
                      <CheckIcon className="import-stat__icon" />
                      <span>{t.importValidCount.replace('{count}', String(cardsToImport.length))}</span>
                    </span>
                    <span
                      className={`import-stat${flaggedItems.length > 0 ? ' import-stat--bad' : ''}`}
                      data-testid="import-bad-count"
                      data-count={flaggedItems.length}
                    >
                      {flaggedItems.length > 0 && <WarnIcon className="import-stat__icon" />}
                      <span>
                        {(isJsonValid ? t.importJsonBadCount : t.importBadCount).replace(
                          '{count}',
                          String(flaggedItems.length)
                        )}
                      </span>
                    </span>
                  </div>
                </div>

                {isJsonInvalid && jsonErrorText && <ErrorNote text={jsonErrorText} testid="import-json-error" />}

                {flaggedItems.length > 0 && (
                  <div className="import-bad" data-testid="import-bad-list">
                    <h3 className="import-bad__title">
                      {isJsonValid ? t.importJsonBadListTitle : t.importBadListTitle}
                    </h3>
                    <ul className="import-bad__list">
                      {flaggedItems.map((b) => (
                        <li key={b.key} className="import-bad-item" data-testid="import-bad-item">
                          <WarnIcon className="import-bad-item__icon" />
                          <div className="import-bad-item__body">
                            <div className="import-bad-item__meta">
                              <span className="import-bad-item__line">{b.label}</span>
                              <span className="import-bad-item__reason">{b.reason}</span>
                            </div>
                            <div className="import-bad-item__raw">{b.raw}</div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="import-list-wrap" data-testid="import-preview-list">
                  {cardsToImport.length === 0 ? (
                    <p className="import-preview__empty">{t.importPreviewEmpty}</p>
                  ) : (
                    <>
                      <ol className="import-list">
                        {previewRows.map((c, idx) => (
                          <li key={c.key} className="import-row" data-testid="import-preview-row">
                            <span className="import-row__n">
                              <span>{idx + 1}</span>
                              {c.starred === 1 && (
                                <span
                                  className="import-row__star"
                                  data-testid="import-preview-star"
                                  role="img"
                                  aria-label={t.importJsonStarred}
                                  title={t.importJsonStarred}
                                >
                                  <Star className="import-row__star-icon" />
                                </span>
                              )}
                            </span>
                            <span className="import-row__term" data-testid="import-preview-term">{c.term}</span>
                            <span className="import-row__def" data-testid="import-preview-def">{c.definition}</span>
                          </li>
                        ))}
                      </ol>
                      {cardsToImport.length > PREVIEW_ROW_CAP && (
                        <p className="import-preview__more">
                          {t.importPreviewMore
                            .replace('{shown}', String(PREVIEW_ROW_CAP))
                            .replace('{total}', String(cardsToImport.length))}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}

function ShieldIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 2.5l8 3.2v6.1c0 5-3.4 8.7-8 9.9-4.6-1.2-8-4.9-8-9.9V5.7l8-3.2z" />
      <path d="M12 8.2v4.5M12 15.6v.4" />
    </svg>
  )
}

function CheckIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M4 10.5l4 4 8-8.5" />
    </svg>
  )
}

function CopyIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <rect x="7" y="7" width="9.5" height="10.5" rx="1.8" />
      <path d="M13 7V4.5A1.5 1.5 0 0 0 11.5 3H5A1.5 1.5 0 0 0 3.5 4.5v8A1.5 1.5 0 0 0 5 14h2" />
    </svg>
  )
}

function WarnIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M10 2.5L18 17H2L10 2.5z" />
      <path d="M10 8v4M10 14.3v.4" />
    </svg>
  )
}

function Star({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={STAR_PATH} />
    </svg>
  )
}

function Ticket({ className }: { className: string }) {
  return (
    <svg className={`orn ${className}`} viewBox="0 0 96 64" aria-hidden="true" focusable="false">
      <g transform="rotate(-16 54 34)">
        <path className="orn__fill" d="M24 18h60v9a5 5 0 0 0 0 10v9H24v-9a5 5 0 0 0 0-10z" />
        <path className="orn__dash" d="M32 24h44v16H32z" />
      </g>
      <g transform="translate(2 34) scale(.66)">
        <path className="orn__star" d={STAR_PATH} />
      </g>
    </svg>
  )
}

function ImportCorners() {
  return (
    <>
      <Ticket className="orn--tl orn--gold" />
      <Ticket className="orn--tr orn--rose" />
      <Ticket className="orn--br orn--gold" />
    </>
  )
}
