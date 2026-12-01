import { useCallback, useEffect, useRef, useState } from 'react'
import type { Card, Folder, Result, SetWithCount } from '../../../shared/dbTypes'
import { cardCountLabel } from '../../../shared/plural'
import { useI18n } from '../../i18n'
import { CardRow } from './CardRow'
import { ConfirmDialog } from './ConfirmDialog'
import { callApi, checkTitle, mapError } from './draft'
import { ErrorNote } from './Modal'
import { ExportDialog } from '../import/ExportDialog'
import './sets.css'

const api = () => window.fateqviz.db

export function SetEditor({
  setId,
  onStudy,
  onLearn,
  onTest,
  onReview,
  onMatch,
  onStats,
  onBack
}: {
  setId: number
  onStudy: () => void
  onLearn: () => void
  onTest: () => void
  onReview: () => void
  onMatch: () => void
  onStats: () => void
  onBack: (folderId?: number | null) => void
}) {
  const { lang, t } = useI18n()
  const [set, setSet] = useState<SetWithCount | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [setDueCount, setSetDueCount] = useState(0)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [titleError, setTitleError] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newTerm, setNewTerm] = useState('')
  const [newDef, setNewDef] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [busyImageId, setBusyImageId] = useState<number | null>(null)
  const termRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<number | null | undefined>(undefined)

  // Every write goes through one queue, so a blur-save always finishes before the next move or delete starts.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const enqueue = useCallback(<T,>(job: () => Promise<Result<T>>): Promise<T | null> => {
    const run = queue.current.then(async () => {
      const r = await callApi(job())
      if (r.ok) setError(null)
      else setError(mapError(r.error, t))
      return r.ok ? r.data : null
    })
    queue.current = run
    return run
  }, [t])

  useEffect(() => {
    void (async () => {
      const [s, c, f, d] = await Promise.all([
        callApi(api().getSet(setId)),
        callApi(api().listCards(setId)),
        callApi(api().listFolders()),
        callApi(api().getDueSummary())
      ])
      if (!s.ok) return setError(mapError(s.error, t))
      if (!c.ok) return setError(mapError(c.error, t))
      if (!f.ok) return setError(mapError(f.error, t))
      if (!d.ok) return setError(mapError(d.error, t))
      folderRef.current = s.data.folder_id
      setSet(s.data)
      setTitle(s.data.title)
      setDescription(s.data.description)
      setCards(c.data)
      setFolders(f.data)
      setSetDueCount(d.data.bySet[setId] ?? 0)
    })()
  }, [setId, t])

  const setCount = (n: number) => setSet((s) => (s ? { ...s, card_count: n } : s))

  const saveSet = async () => {
    if (!set) return
    if (checkTitle(title) === 'empty') {
      setTitleError(true)
      setTitle(set.title)
      return
    }
    setTitleError(false)
    if (title.trim() === set.title && description.trim() === set.description) {
      setTitle(set.title)
      setDescription(set.description)
      return
    }
    const s = await enqueue(() => api().updateSet(setId, { title, description }))
    if (s) {
      folderRef.current = s.folder_id
      setSet(s)
      setTitle(s.title)
      setDescription(s.description)
    }
  }

  const moveFolder = async (raw: string) => {
    const folderId = raw === '' ? null : Number(raw)
    const s = await enqueue(() => api().moveSet(setId, folderId))
    if (s) {
      folderRef.current = s.folder_id
      setSet(s)
    }
  }

  const saveCard = async (id: number, term: string, definition: string) => {
    const c = await enqueue(() => api().updateCard(id, { term, definition }))
    if (c) setCards((cs) => cs.map((x) => (x.id === id ? c : x)))
  }
  const move = async (id: number, dir: 'up' | 'down') => {
    const list = await enqueue(() => api().moveCard(id, dir))
    if (list) setCards(list)
  }
  const pickImage = async (id: number) => {
    if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) {
      document.activeElement.blur()
    }
    setBusyImageId(id)
    try {
      const res = await enqueue(() => window.fateqviz.media.pickCardImage(id))
      if (res && !res.canceled) {
        setCards((cs) => cs.map((x) => (x.id === id ? res.card : x)))
      }
    } finally {
      setBusyImageId((cur) => (cur === id ? null : cur))
    }
  }
  const removeImage = async (id: number) => {
    if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) {
      document.activeElement.blur()
    }
    setBusyImageId(id)
    try {
      const updated = await enqueue(() => window.fateqviz.media.removeCardImage(id))
      if (updated) {
        setCards((cs) => cs.map((x) => (x.id === id ? updated : x)))
      }
    } finally {
      setBusyImageId((cur) => (cur === id ? null : cur))
    }
  }
  const refreshDue = useCallback(async () => {
    const d = await callApi(api().getDueSummary())
    if (d.ok) setSetDueCount(d.data.bySet[setId] ?? 0)
  }, [setId])

  const del = async (id: number) => {
    const r = await enqueue(() => api().deleteCard(id))
    if (r === null && cards.some((x) => x.id === id)) {
      // Failed or already gone: reload the truth instead of guessing.
      const list = await enqueue(() => api().listCards(setId))
      if (list) {
        setCards(list)
        setCount(list.length)
      }
      void refreshDue()
      return
    }
    const next = cards.filter((x) => x.id !== id)
    setCards((cs) => cs.filter((x) => x.id !== id))
    setCount(next.length)
    void refreshDue()
  }
  const add = async () => {
    if (!newTerm.trim() || !newDef.trim()) {
      setAddError(t.errBothRequired)
      return
    }
    setAddError(null)
    const c = await enqueue(() => api().addCard(setId, { term: newTerm, definition: newDef }))
    if (!c) return
    setCards((cs) => {
      setCount(cs.length + 1)
      return [...cs, c]
    })
    setSetDueCount((n) => n + 1)
    setNewTerm('')
    setNewDef('')
    termRef.current?.focus()
  }
  const back = async () => {
    await queue.current
    onBack(folderRef.current)
  }
  const study = async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    await queue.current
    onStudy()
  }
  const learn = async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    await queue.current
    onLearn()
  }
  const test = async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    await queue.current
    onTest()
  }
  const review = async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    await queue.current
    onReview()
  }
  const match = async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    await queue.current
    onMatch()
  }
  const openStats = async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    await queue.current
    onStats()
  }
  const openExport = async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    await queue.current
    setExporting(true)
  }
  const remove = async () => {
    await queue.current
    const r = await callApi(api().deleteSet(setId))
    if (r.ok) onBack()
    else {
      setConfirming(false)
      setError(mapError(r.error, t))
    }
  }

  return (
    <div className="page page-enter" data-testid="editor" data-loaded={set !== null}>
      <div className="page__head">
        <button type="button" className="btn" data-testid="btn-back" onClick={back}>← {t.back}</button>
        <h1 className="banner banner--editor" data-testid="editor-title">{set?.title}</h1>
        <div className="page__actions">
          <button
            type="button"
            className="btn btn--primary"
            data-testid="btn-study"
            disabled={!set || cards.length === 0}
            onClick={() => void study()}
          >
            {t.study}
          </button>
          <button
            type="button"
            className="btn"
            data-testid="btn-learn"
            disabled={!set || cards.length === 0}
            onClick={() => void learn()}
          >
            {t.learn}
          </button>
          <button
            type="button"
            className="btn"
            data-testid="btn-test"
            disabled={!set || cards.length === 0}
            onClick={() => void test()}
          >
            {t.test}
          </button>
          <button
            type="button"
            className="btn btn--with-badge"
            data-testid="btn-review-set"
            disabled={!set || cards.length === 0}
            onClick={() => void review()}
          >
            <span>{t.reviewSetBtn}</span>
            <span className="btn__badge" data-testid="set-due-count" data-count={setDueCount}>
              {setDueCount}
            </span>
          </button>
          <button
            type="button"
            className="btn"
            data-testid="btn-match"
            disabled={!set || cards.length < 2}
            onClick={() => void match()}
          >
            {t.match}
          </button>
          <button
            type="button"
            className="btn"
            data-testid="btn-set-stats"
            disabled={!set}
            onClick={() => void openStats()}
          >
            {t.statsBtn}
          </button>
          <button
            type="button"
            className="btn"
            data-testid="btn-export-set"
            disabled={!set || cards.length === 0}
            onClick={() => void openExport()}
          >
            {t.exportBtn}
          </button>
          <button type="button" className="btn btn--danger" data-testid="btn-delete-set" disabled={!set} onClick={() => setConfirming(true)}>{t.deleteSet}</button>
        </div>
      </div>
      {error && <ErrorNote text={error} />}
      {!set && error && (
        <div className="empty" data-testid="editor-load-error">
          <p className="empty__title">{t.loadErrorTitle}</p>
          <p>{t.loadErrorHint}</p>
          <button type="button" className="btn btn--primary" onClick={back}>
            ← {t.back}
          </button>
        </div>
      )}
      {set && (
        <>
          <section className="panel">
            <label className="field">
              <span>{t.fieldTitle}</span>
              <input data-testid="set-title-input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} onBlur={saveSet} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
            </label>
            {titleError && <ErrorNote text={t.errTitleEmpty} testid="title-error" />}
            <label className="field">
              <span>{t.fieldDescription}</span>
              <textarea data-testid="set-desc-input" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} onBlur={saveSet} />
            </label>
            <label className="field">
              <span>{t.folder}</span>
              <select
                data-testid="set-folder-select"
                aria-label={t.folder}
                value={set.folder_id ?? ''}
                onChange={(e) => void moveFolder(e.target.value)}
              >
                <option value="">{t.noFolder}</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </label>
          </section>
          <h2 className="section-title">{t.cardsHeading} <span data-testid="editor-count">{cardCountLabel(cards.length, lang)}</span></h2>
          {cards.length === 0 && (
            <div className="panel editor-empty" data-testid="editor-empty">
              <p className="editor-empty__text">{t.noCards}</p>
            </div>
          )}
          <ol className="cards">
            {cards.map((c, i) => (
              <CardRow
                key={c.id}
                card={c}
                n={i + 1}
                first={i === 0}
                last={i === cards.length - 1}
                imageBusy={busyImageId === c.id}
                onSave={saveCard}
                onMove={move}
                onDelete={del}
                onPickImage={pickImage}
                onRemoveImage={removeImage}
              />
            ))}
          </ol>
          <form className="panel addform" onSubmit={(e) => { e.preventDefault(); void add() }}>
            <h3 className="addform__title">{t.addCard}</h3>
            <div className="addform__row">
              <input ref={termRef} data-testid="add-term" aria-label={t.term} placeholder={t.term} value={newTerm} maxLength={5000} onChange={(e) => setNewTerm(e.target.value)} />
              <input data-testid="add-def" aria-label={t.definition} placeholder={t.definition} value={newDef} maxLength={5000} onChange={(e) => setNewDef(e.target.value)} />
              <button type="submit" className="btn btn--primary" data-testid="add-submit">{t.add}</button>
            </div>
            {addError && <ErrorNote text={addError} testid="add-error" />}
          </form>
        </>
      )}
      {exporting && set && (
        <ExportDialog set={set} cardCount={cards.length} onClose={() => setExporting(false)} />
      )}
      {confirming && set && (
        <ConfirmDialog
          title={t.confirmDeleteTitle}
          body={t.confirmDeleteBody.replace('{title}', set.title).replace('{count}', cardCountLabel(cards.length, lang))}
          onCancel={() => setConfirming(false)}
          onConfirm={remove}
        />
      )}
    </div>
  )
}
