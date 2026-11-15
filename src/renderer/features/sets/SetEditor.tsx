import { useCallback, useEffect, useRef, useState } from 'react'
import type { Card, Result, SetWithCount } from '../../../shared/dbTypes'
import { cardCountLabel } from '../../../shared/plural'
import { lang, t } from '../../strings'
import { CardRow } from './CardRow'
import { ConfirmDialog } from './ConfirmDialog'
import { callApi, checkTitle, mapError } from './draft'
import { ErrorNote } from './Modal'
import './sets.css'

const api = () => window.fateqviz.db

export function SetEditor({ setId, onBack }: { setId: number; onBack: () => void }) {
  const [set, setSet] = useState<SetWithCount | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [titleError, setTitleError] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newTerm, setNewTerm] = useState('')
  const [newDef, setNewDef] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const termRef = useRef<HTMLInputElement>(null)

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
  }, [])

  useEffect(() => {
    void (async () => {
      const [s, c] = await Promise.all([callApi(api().getSet(setId)), callApi(api().listCards(setId))])
      if (!s.ok) return setError(mapError(s.error, t))
      if (!c.ok) return setError(mapError(c.error, t))
      setSet(s.data)
      setTitle(s.data.title)
      setDescription(s.data.description)
      setCards(c.data)
    })()
  }, [setId])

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
      setSet(s)
      setTitle(s.title)
      setDescription(s.description)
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
  const del = async (id: number) => {
    const r = await enqueue(() => api().deleteCard(id))
    if (r === null && cards.some((x) => x.id === id)) {
      // Failed or already gone: reload the truth instead of guessing.
      const list = await enqueue(() => api().listCards(setId))
      if (list) {
        setCards(list)
        setCount(list.length)
      }
      return
    }
    const next = cards.filter((x) => x.id !== id)
    setCards((cs) => cs.filter((x) => x.id !== id))
    setCount(next.length)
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
    setNewTerm('')
    setNewDef('')
    termRef.current?.focus()
  }
  const back = async () => {
    await queue.current
    onBack()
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
    <div className="page" data-testid="editor" data-loaded={set !== null}>
      <div className="page__head">
        <button type="button" className="btn" data-testid="btn-back" onClick={back}>← {t.back}</button>
        <h1 className="banner banner--editor" data-testid="editor-title">{set?.title}</h1>
        <button type="button" className="btn btn--danger" data-testid="btn-delete-set" disabled={!set} onClick={() => setConfirming(true)}>{t.deleteSet}</button>
      </div>
      {error && <ErrorNote text={error} />}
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
          </section>
          <h2 className="section-title">{t.cardsHeading} <span data-testid="editor-count">{cardCountLabel(cards.length, lang)}</span></h2>
          {cards.length === 0 && <p className="panel">{t.noCards}</p>}
          <ol className="cards">
            {cards.map((c, i) => (
              <CardRow key={c.id} card={c} n={i + 1} first={i === 0} last={i === cards.length - 1} onSave={saveCard} onMove={move} onDelete={del} />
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
