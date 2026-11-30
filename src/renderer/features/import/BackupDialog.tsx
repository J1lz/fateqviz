import { useEffect, useRef, useState } from 'react'
import type { BackupRestoreSummary, BackupSummary } from '../../../shared/dbTypes'
import { cardCountLabel, folderCountLabel, mediaCountLabel, setCountLabel, type Lang } from '../../../shared/plural'
import { useI18n } from '../../i18n'
import type { Strings } from '../../strings'
import { ConfirmDialog } from '../sets/ConfirmDialog'
import { callApi } from '../sets/draft'
import { ErrorNote, Modal } from '../sets/Modal'
import '../sets/sets.css'
import './exportBackup.css'

interface PendingBackup {
  fileName: string
  token: string
  summary: BackupSummary
}

type SuccessInfo =
  | { kind: 'created'; fileName: string; counts: BackupRestoreSummary }
  | { kind: 'restored'; counts: BackupRestoreSummary }

function formatSummaryCounts(
  counts: { folders: number; sets: number; cards: number; mediaFiles: number },
  lang: Lang
): string {
  return [
    folderCountLabel(counts.folders, lang),
    setCountLabel(counts.sets, lang),
    cardCountLabel(counts.cards, lang),
    mediaCountLabel(counts.mediaFiles, lang)
  ].join(', ')
}

function formatExportedDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
}

function mapBackupError(raw: string, t: Strings): string {
  if (/newer than this app supports/i.test(raw)) return t.backupErrNewerSchema
  if (/too large/i.test(raw)) return t.backupErrTooLarge
  if (
    /Invalid ZIP|Invalid backup|Unsupported backup|missing data\.json|invalid JSON|Unexpected entry|references missing|Duplicate |must be|must not be empty|exceeds|not a file/i.test(
      raw
    )
  ) {
    return t.backupErrInvalid
  }
  return t.backupError
}

export function BackupDialog({
  onClose,
  onRestored
}: {
  onClose: () => void
  onRestored: () => Promise<void>
}) {
  const { lang, t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState<SuccessInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingBackup | null>(null)

  const openerRef = useRef<HTMLElement | null>(null)
  const pendingTokenRef = useRef<string | null>(null)
  pendingTokenRef.current = pending?.token ?? null

  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement | null
    return () => {
      if (pendingTokenRef.current) {
        void callApi(window.fateqviz.backup.cancelRestore(pendingTokenRef.current))
      }
      if (openerRef.current?.isConnected) openerRef.current.focus()
    }
  }, [])

  const handleCreate = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const res = await callApi(window.fateqviz.backup.createBackup())
    setBusy(false)

    if (!res.ok) {
      setSuccess(null)
      setError(mapBackupError(res.error, t))
      return
    }
    if (res.data.canceled) return

    setSuccess({
      kind: 'created',
      fileName: res.data.fileName ?? '',
      counts: {
        folders: res.data.folders ?? 0,
        sets: res.data.sets ?? 0,
        cards: res.data.cards ?? 0,
        mediaFiles: res.data.mediaFiles ?? 0
      }
    })
  }

  const handlePickRestore = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const res = await callApi(window.fateqviz.backup.inspectBackup())
    setBusy(false)

    if (!res.ok) {
      setSuccess(null)
      setError(mapBackupError(res.error, t))
      return
    }
    if (res.data.canceled || !res.data.token || !res.data.summary) return

    setSuccess(null)
    setPending({
      fileName: res.data.fileName ?? '',
      token: res.data.token,
      summary: res.data.summary
    })
  }

  const handleCancelRestore = async () => {
    if (!pending || busy) return
    const tok = pending.token
    setPending(null)
    await callApi(window.fateqviz.backup.cancelRestore(tok))
  }

  const handleConfirmRestore = async () => {
    if (!pending || busy) return
    setBusy(true)
    setError(null)
    const tok = pending.token
    const res = await callApi(window.fateqviz.backup.restoreBackup(tok))
    setPending(null)

    if (!res.ok) {
      setBusy(false)
      setSuccess(null)
      setError(mapBackupError(res.error, t))
      return
    }

    await onRestored()
    setBusy(false)
    setSuccess({ kind: 'restored', counts: res.data })
  }

  if (pending) {
    const body = t.backupConfirmBody
      .replace('{file}', pending.fileName)
      .replace('{date}', formatExportedDate(pending.summary.exportedAt))
      .replace('{summary}', formatSummaryCounts(pending.summary, lang))
    return (
      <ConfirmDialog
        title={t.backupConfirmTitle}
        body={body}
        confirmLabel={t.backupConfirmBtn}
        disabled={busy}
        onCancel={() => void handleCancelRestore()}
        onConfirm={() => void handleConfirmRestore()}
      />
    )
  }

  const successText =
    success === null
      ? null
      : success.kind === 'created'
        ? t.backupCreateSuccess
            .replace('{file}', success.fileName)
            .replace('{summary}', formatSummaryCounts(success.counts, lang))
        : t.backupRestoreSuccess.replace('{summary}', formatSummaryCounts(success.counts, lang))

  return (
    <Modal title={t.backupDialogTitle} onCancel={onClose}>
      <p className="eb-subtitle">{t.backupDialogDesc}</p>

      <div className="eb-options">
        <div className="eb-option">
          <button
            type="button"
            className="btn btn--primary eb-option__btn"
            data-testid="btn-backup-create"
            disabled={busy}
            onClick={() => void handleCreate()}
          >
            {t.backupCreateBtn}
          </button>
          <p className="eb-option__hint">{t.backupCreateHint}</p>
        </div>

        <div className="eb-option">
          <button
            type="button"
            className="btn eb-option__btn"
            data-testid="btn-backup-restore"
            disabled={busy}
            onClick={() => void handlePickRestore()}
          >
            {t.backupRestoreBtn}
          </button>
          <p className="eb-option__hint">{t.backupRestoreHint}</p>
        </div>
      </div>

      {successText && (
        <p className="note note--success" role="status" data-testid="backup-success">
          <svg viewBox="0 0 20 20" aria-label={t.successIcon} role="img">
            <path d="M4 10.5l4 4 8-8.5" />
          </svg>
          <span>{successText}</span>
        </p>
      )}
      {error && <ErrorNote text={error} testid="backup-error" />}

      <div className="dialog__actions">
        <button type="button" className="btn" data-testid="btn-backup-close" onClick={onClose}>
          {t.close}
        </button>
      </div>
    </Modal>
  )
}
