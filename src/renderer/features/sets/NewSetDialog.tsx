import { useState, type FormEvent } from 'react'
import { useI18n } from '../../i18n'
import { callApi, checkTitle, mapError } from './draft'
import { ErrorNote, Modal } from './Modal'

export function NewSetDialog({ folderId = null, onCreated, onCancel }: { folderId?: number | null; onCreated: (id: number) => void; onCancel: () => void }) {
  const { t } = useI18n()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (checkTitle(title) === 'empty') {
      setError(t.errTitleEmpty)
      return
    }
    setBusy(true)
    const r = await callApi(window.fateqviz.db.createSet({ title, description, folderId }))
    setBusy(false)
    if (r.ok) onCreated(r.data.id)
    else setError(mapError(r.error, t))
  }

  return (
    <Modal title={t.newSet} onCancel={onCancel}>
      <form onSubmit={submit} noValidate>
        <label className="field">
          <span>{t.fieldTitle}</span>
          <input data-testid="new-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>{t.fieldDescription}</span>
          <textarea data-testid="new-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        {error && <ErrorNote text={error} testid="new-error" />}
        <div className="dialog__actions">
          <button type="button" className="btn" onClick={onCancel}>{t.cancel}</button>
          <button type="submit" className="btn btn--primary" data-testid="new-create" disabled={busy}>{t.create}</button>
        </div>
      </form>
    </Modal>
  )
}
