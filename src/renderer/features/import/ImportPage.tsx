import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { LIMITS, type Folder } from '../../../shared/dbTypes'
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
import { lang, t } from '../../strings'
import { callApi, checkTitle, mapError } from '../sets/draft'
import { ErrorNote } from '../sets/Modal'
import '../sets/sets.css'
import '../study/flashcards.css'
import './import.css'

const STAR_PATH = 'M12 1.5l3 6.9 7.4.7-5.6 4.9 1.7 7.3L12 17.5l-6.5 3.8 1.7-7.3-5.6-4.9 7.4-.7z'
const PREVIEW_ROW_CAP = 200

const SEP_OPTIONS: readonly { kind: SeparatorKind; testid: string }[] = [
  { kind: 'tab', testid: 'import-sep-tab' },
  { kind: 'comma', testid: 'import-sep-comma' },
  { kind: 'dash', testid: 'import-sep-dash' },
  { kind: 'custom', testid: 'import-sep-custom' }
]

function sepLabel(kind: SeparatorKind): string {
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

function badReasonLabel(reason: BadLineReason): string {
  switch (reason) {
    case 'missing_separator':
      return t.importReasonMissingSep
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
  }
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
  const [folders, setFolders] = useState<Folder[] | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [folderId, setFolderId] = useState<number | null>(initialFolderId)
  const [separator, setSeparator] = useState<SeparatorKind>('tab')
  const [customSep, setCustomSep] = useState(';')
  const [rawText, setRawText] = useState('')
  const [fileName, setFileName] = useState('')
  const [fileError, setFileError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const fileRef = useRef<HTMLInputElement>(null)
  const backRef = useRef(onBack)
  backRef.current = onBack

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
  }, [initialFolderId])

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

  const parsed = useMemo(
    () => parseCards(rawText, { separator, customSeparator: customSep }),
    [rawText, separator, customSep]
  )

  const loaded = folders !== null
  const previewRows = parsed.cards.slice(0, PREVIEW_ROW_CAP)

  const handleFileChange = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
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
      setFileError(null)
      setFileName(file.name)
      setRawText(content)
      setSeparator(detectSeparator(content, file.name))
      const suggested = titleFromFileName(file.name)
      if (suggested) {
        setTitle((cur) => (cur.trim() === '' ? suggested : cur))
      }
    } catch {
      setFileError(t.importErrFileRead)
    }
  }, [])

  const handleSubmit = useCallback(async () => {
    if (busy) return
    if (parsed.invalidSeparator) {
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
    if (parsed.cards.length === 0) {
      setSubmitError(t.importErrNoCards)
      return
    }
    if (parsed.cards.length > MAX_IMPORT_CARDS) {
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
        cards: parsed.cards.map(({ term, definition }) => ({ term, definition }))
      })
    )
    setBusy(false)
    if (res.ok) {
      onImported(res.data.id)
    } else {
      setSubmitError(mapError(res.error, t))
    }
  }, [busy, parsed, title, description, folderId, onImported])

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
              {cardCountLabel(parsed.cards.length, lang)}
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
            <section className="import-card import-source">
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
                    accept=".txt,.csv,.tsv,text/plain,text/csv,text/tab-separated-values"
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
                      const active = separator === opt.kind
                      return (
                        <button
                          key={opt.kind}
                          type="button"
                          className={`pill import-sep__pill${active ? ' pill--active' : ''}`}
                          aria-pressed={active}
                          data-testid={opt.testid}
                          onClick={() => {
                            setSubmitError(null)
                            setSeparator(opt.kind)
                          }}
                        >
                          {sepLabel(opt.kind)}
                        </button>
                      )
                    })}
                    {separator === 'custom' && (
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

                <label className="field import-field import-field--grow">
                  <span>{t.importPasteLabel}</span>
                  <textarea
                    className="import-textarea"
                    data-testid="import-text"
                    rows={3}
                    placeholder={t.importPastePlaceholder}
                    value={rawText}
                    onChange={(e) => {
                      setSubmitError(null)
                      setRawText(e.target.value)
                    }}
                  />
                </label>

                {submitError && <ErrorNote text={submitError} testid="import-error" />}

                <div className="import-actions">
                  <button
                    type="button"
                    className="btn btn--primary import-submit-btn"
                    data-testid="btn-import-submit"
                    disabled={busy}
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
                    <span
                      className="import-stat import-stat--valid"
                      data-testid="import-valid-count"
                      data-count={parsed.cards.length}
                    >
                      <CheckIcon className="import-stat__icon" />
                      <span>{t.importValidCount.replace('{count}', String(parsed.cards.length))}</span>
                    </span>
                    <span
                      className={`import-stat${parsed.badLines.length > 0 ? ' import-stat--bad' : ''}`}
                      data-testid="import-bad-count"
                      data-count={parsed.badLines.length}
                    >
                      {parsed.badLines.length > 0 && <WarnIcon className="import-stat__icon" />}
                      <span>{t.importBadCount.replace('{count}', String(parsed.badLines.length))}</span>
                    </span>
                  </div>
                </div>

                {parsed.badLines.length > 0 && (
                  <div className="import-bad" data-testid="import-bad-list">
                    <h3 className="import-bad__title">{t.importBadListTitle}</h3>
                    <ul className="import-bad__list">
                      {parsed.badLines.map((b, idx) => (
                        <li key={`${b.line}-${idx}`} className="import-bad-item" data-testid="import-bad-item">
                          <WarnIcon className="import-bad-item__icon" />
                          <div className="import-bad-item__body">
                            <div className="import-bad-item__meta">
                              <span className="import-bad-item__line">
                                {t.importLineNum.replace('{line}', String(b.line))}
                              </span>
                              <span className="import-bad-item__reason">{badReasonLabel(b.reason)}</span>
                            </div>
                            <div className="import-bad-item__raw">{b.raw}</div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="import-list-wrap" data-testid="import-preview-list">
                  {parsed.cards.length === 0 ? (
                    <p className="import-preview__empty">{t.importPreviewEmpty}</p>
                  ) : (
                    <>
                      <ol className="import-list">
                        {previewRows.map((c, idx) => (
                          <li key={`${c.line}-${idx}`} className="import-row" data-testid="import-preview-row">
                            <span className="import-row__n">{idx + 1}</span>
                            <span className="import-row__term" data-testid="import-preview-term">{c.term}</span>
                            <span className="import-row__def" data-testid="import-preview-def">{c.definition}</span>
                          </li>
                        ))}
                      </ol>
                      {parsed.cards.length > PREVIEW_ROW_CAP && (
                        <p className="import-preview__more">
                          {t.importPreviewMore
                            .replace('{shown}', String(PREVIEW_ROW_CAP))
                            .replace('{total}', String(parsed.cards.length))}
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
