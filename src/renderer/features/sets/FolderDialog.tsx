import { useState, type FormEvent } from 'react'
import type { Folder } from '../../../shared/dbTypes'
import { useI18n } from '../../i18n'
import { callApi, mapError } from './draft'
import { checkFolderName } from './folders'
import { ErrorNote, Modal } from './Modal'

export function FolderDialog({
  folder,
  folders,
  onSaved,
  onCancel
}: {
  folder?: Folder
  folders: Folder[]
  onSaved: (f: Folder) => void
  onCancel: () => void
}) {
  const { t } = useI18n()
  const [name, setName] = useState(folder?.name ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const chk = checkFolderName(name, folders, folder?.id)
    if (chk === 'empty') {
      setError(t.errFolderEmpty)
      return
    }
    if (chk === 'too-long') {
      setError(t.errTooLong)
      return
    }
    if (chk === 'duplicate') {
      setError(t.errFolderDuplicate)
      return
    }
    setBusy(true)
    const r = await callApi(folder ? window.fateqviz.db.renameFolder(folder.id, name) : window.fateqviz.db.createFolder(name))
    setBusy(false)
    if (r.ok) onSaved(r.data)
    else setError(mapError(r.error, t))
  }

  return (
    <Modal title={folder ? t.renameFolder : t.newFolder} onCancel={onCancel}>
      <form onSubmit={submit} noValidate>
        <label className="field">
          <span>{t.folderName}</span>
          <input data-testid="folder-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </label>
        {error && <ErrorNote text={error} testid="folder-error" />}
        <div className="dialog__actions">
          <button type="button" className="btn" data-testid="folder-cancel" onClick={onCancel}>{t.cancel}</button>
          <button type="submit" className="btn btn--primary" data-testid="folder-save" disabled={busy}>
            {folder ? t.save : t.create}
          </button>
        </div>
      </form>
    </Modal>
  )
}
