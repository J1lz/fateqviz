import { useState } from 'react'
import type { ExportSetFormat, SetWithCount } from '../../../shared/dbTypes'
import { cardCountLabel } from '../../../shared/plural'
import { useI18n } from '../../i18n'
import { callApi } from '../sets/draft'
import { ErrorNote, Modal } from '../sets/Modal'
import '../sets/sets.css'
import './exportBackup.css'

export function ExportDialog({
  set,
  cardCount,
  onClose
}: {
  set: SetWithCount
  cardCount: number
  onClose: () => void
}) {
  const { lang, t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleExport = async (format: ExportSetFormat) => {
    if (busy) return
    setBusy(true)
    setError(null)
    const res = await callApi(window.fateqviz.backup.exportSet(set.id, format))
    setBusy(false)

    if (!res.ok) {
      setSuccess(null)
      setError(t.exportError)
      return
    }
    if (res.data.canceled) return

    const fileName = res.data.fileName ?? ''
    const exportedCount = res.data.cardCount ?? cardCount
    setSuccess(
      t.exportSuccess
        .replace('{file}', fileName)
        .replace('{count}', cardCountLabel(exportedCount, lang))
    )
  }

  return (
    <Modal title={t.exportDialogTitle} onCancel={onClose}>
      <p className="eb-subtitle" data-testid="export-set-info">
        {t.exportDialogInfo
          .replace('{title}', set.title)
          .replace('{count}', cardCountLabel(cardCount, lang))}
      </p>

      <div className="eb-options">
        <div className="eb-option">
          <button
            type="button"
            className="btn btn--primary eb-option__btn"
            data-testid="btn-export-csv"
            disabled={busy}
            onClick={() => void handleExport('csv')}
          >
            {t.exportCsvBtn}
          </button>
          <p className="eb-option__hint">{t.exportCsvHint}</p>
        </div>

        <div className="eb-option">
          <button
            type="button"
            className="btn eb-option__btn"
            data-testid="btn-export-json"
            disabled={busy}
            onClick={() => void handleExport('json')}
          >
            {t.exportJsonBtn}
          </button>
          <p className="eb-option__hint">{t.exportJsonHint}</p>
        </div>
      </div>

      {success && (
        <p className="note note--success" role="status" data-testid="export-success">
          <svg viewBox="0 0 20 20" aria-label={t.successIcon} role="img">
            <path d="M4 10.5l4 4 8-8.5" />
          </svg>
          <span>{success}</span>
        </p>
      )}
      {error && <ErrorNote text={error} testid="export-error" />}

      <div className="dialog__actions">
        <button type="button" className="btn" data-testid="btn-export-close" onClick={onClose}>
          {t.close}
        </button>
      </div>
    </Modal>
  )
}
