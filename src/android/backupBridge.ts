import type {
  BackupApi,
  BackupRestoreSummary,
  BackupSummary,
  CreateBackupResult,
  DbApi,
  ExportSetFormat,
  ExportSetResult,
  InspectBackupResult,
  Result
} from '../shared/dbTypes'
import { exportSetToCsv, exportSetToJson, safeExportFileName } from '../shared/exportSet'
import { ValidationError, vId } from '../shared/validate'
import { getFateqvizNativePlugin, type SaveTextFileResult } from './nativePlugin'

export const MAX_COPY_TEXT_LEN = 20_000
export const RESTORE_TOKEN_RE = /^[a-f0-9]{48}$/

export interface AndroidBackupTransport {
  saveTextFile(options: {
    defaultName: string
    mimeType: 'text/csv' | 'application/json'
    content: string
  }): Promise<Result<SaveTextFileResult>>
  createBackup(): Promise<Result<CreateBackupResult>>
  inspectBackup(): Promise<Result<InspectBackupResult>>
  restoreBackup(token: string): Promise<Result<BackupRestoreSummary>>
  cancelRestore(token: string): Promise<Result<null>>
}

export interface AndroidClipboardTransport {
  copyText(text: string): Promise<Result<true>>
}

export function createCapacitorBackupTransport(): AndroidBackupTransport {
  return {
    async saveTextFile(options): Promise<Result<SaveTextFileResult>> {
      try {
        return await getFateqvizNativePlugin().backupSaveTextFile(options)
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    },

    async createBackup(): Promise<Result<CreateBackupResult>> {
      try {
        return await getFateqvizNativePlugin().backupCreateBackup()
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    },

    async inspectBackup(): Promise<Result<InspectBackupResult>> {
      try {
        return await getFateqvizNativePlugin().backupInspectBackup()
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    },

    async restoreBackup(token: string): Promise<Result<BackupRestoreSummary>> {
      try {
        return await getFateqvizNativePlugin().backupRestoreBackup({ token })
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    },

    async cancelRestore(token: string): Promise<Result<null>> {
      try {
        return await getFateqvizNativePlugin().backupCancelRestore({ token })
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    }
  }
}

export function createCapacitorClipboardTransport(): AndroidClipboardTransport {
  return {
    async copyText(text: string): Promise<Result<true>> {
      try {
        return await getFateqvizNativePlugin().copyText({ text })
      } catch {
        return { ok: false, error: 'Clipboard error' }
      }
    }
  }
}

function normalizeError(res: unknown, fallback: string): Result<never> {
  if (
    res &&
    typeof res === 'object' &&
    'ok' in res &&
    (res as { ok?: unknown }).ok === false &&
    'error' in res &&
    typeof (res as { error?: unknown }).error === 'string' &&
    (res as { error: string }).error.length > 0
  ) {
    return { ok: false, error: (res as { error: string }).error }
  }
  return { ok: false, error: fallback }
}

function toNonNegInt(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0
}

function normalizeSummary(raw: BackupSummary): BackupSummary {
  return {
    folders: toNonNegInt(raw.folders),
    sets: toNonNegInt(raw.sets),
    cards: toNonNegInt(raw.cards),
    mediaFiles: toNonNegInt(raw.mediaFiles),
    exportedAt: String(raw.exportedAt ?? ''),
    schemaVersion: toNonNegInt(raw.schemaVersion)
  }
}

function normalizeCounts(raw: BackupRestoreSummary): BackupRestoreSummary {
  return {
    folders: toNonNegInt(raw.folders),
    sets: toNonNegInt(raw.sets),
    cards: toNonNegInt(raw.cards),
    mediaFiles: toNonNegInt(raw.mediaFiles)
  }
}

export function createAndroidBackupApi(
  db: DbApi,
  transport: AndroidBackupTransport = createCapacitorBackupTransport()
): BackupApi {
  return {
    async exportSet(setId: number, format: ExportSetFormat): Promise<Result<ExportSetResult>> {
      let validSetId: number
      try {
        validSetId = vId(setId, 'setId')
      } catch (e) {
        if (e instanceof ValidationError) {
          return { ok: false, error: e.message }
        }
        return { ok: false, error: 'Backup error' }
      }

      if (format !== 'csv' && format !== 'json') {
        return { ok: false, error: 'format must be csv or json' }
      }

      try {
        const setRes = await db.getSet(validSetId)
        if (!setRes || setRes.ok !== true) {
          return normalizeError(setRes, 'Backup error')
        }
        const cardsRes = await db.listCards(validSetId)
        if (!cardsRes || cardsRes.ok !== true) {
          return normalizeError(cardsRes, 'Backup error')
        }
        const cards = cardsRes.data
        if (cards.length === 0) {
          return { ok: false, error: 'Set has no cards to export' }
        }

        const defaultName = safeExportFileName(setRes.data.title, format)
        const content = format === 'csv' ? exportSetToCsv(cards) : exportSetToJson(setRes.data, cards)
        const mimeType = format === 'csv' ? 'text/csv' : 'application/json'

        const saveRes = await transport.saveTextFile({ defaultName, mimeType, content })
        if (!saveRes || typeof saveRes !== 'object' || saveRes.ok !== true) {
          return normalizeError(saveRes, 'Backup error')
        }
        const data = saveRes.data
        if (!data || typeof data !== 'object') {
          return { ok: false, error: 'Backup error' }
        }
        if (data.canceled === true) {
          return { ok: true, data: { canceled: true } }
        }
        const fileName =
          typeof data.fileName === 'string' && data.fileName.length > 0 ? data.fileName : defaultName
        return {
          ok: true,
          data: {
            canceled: false,
            fileName,
            cardCount: cards.length
          }
        }
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    },

    async createBackup(): Promise<Result<CreateBackupResult>> {
      try {
        const res = await transport.createBackup()
        if (!res || typeof res !== 'object' || res.ok !== true) {
          return normalizeError(res, 'Backup error')
        }
        const data = res.data
        if (!data || typeof data !== 'object') {
          return { ok: false, error: 'Backup error' }
        }
        if (data.canceled === true) {
          return { ok: true, data: { canceled: true } }
        }
        return {
          ok: true,
          data: {
            canceled: false,
            fileName: typeof data.fileName === 'string' ? data.fileName : '',
            folders: toNonNegInt(data.folders),
            sets: toNonNegInt(data.sets),
            cards: toNonNegInt(data.cards),
            mediaFiles: toNonNegInt(data.mediaFiles)
          }
        }
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    },

    async inspectBackup(): Promise<Result<InspectBackupResult>> {
      try {
        const res = await transport.inspectBackup()
        if (!res || typeof res !== 'object' || res.ok !== true) {
          return normalizeError(res, 'Backup error')
        }
        const data = res.data
        if (!data || typeof data !== 'object') {
          return { ok: false, error: 'Backup error' }
        }
        if (data.canceled === true) {
          return { ok: true, data: { canceled: true } }
        }
        if (typeof data.token !== 'string' || !RESTORE_TOKEN_RE.test(data.token) || !data.summary || typeof data.summary !== 'object') {
          return { ok: false, error: 'Backup error' }
        }
        return {
          ok: true,
          data: {
            canceled: false,
            fileName: typeof data.fileName === 'string' ? data.fileName : '',
            token: data.token,
            summary: normalizeSummary(data.summary)
          }
        }
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    },

    async restoreBackup(token: string): Promise<Result<BackupRestoreSummary>> {
      if (typeof token !== 'string' || !RESTORE_TOKEN_RE.test(token)) {
        return { ok: false, error: 'Invalid restore token' }
      }
      try {
        const res = await transport.restoreBackup(token)
        if (!res || typeof res !== 'object' || res.ok !== true) {
          return normalizeError(res, 'Backup error')
        }
        if (!res.data || typeof res.data !== 'object') {
          return { ok: false, error: 'Backup error' }
        }
        return { ok: true, data: normalizeCounts(res.data) }
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    },

    async cancelRestore(token: string): Promise<Result<null>> {
      if (typeof token !== 'string' || token.length === 0 || token.length > 128) {
        return { ok: true, data: null }
      }
      try {
        const res = await transport.cancelRestore(token)
        if (!res || typeof res !== 'object' || res.ok !== true) {
          return normalizeError(res, 'Backup error')
        }
        return { ok: true, data: null }
      } catch {
        return { ok: false, error: 'Backup error' }
      }
    }
  }
}

export function createAndroidCopyText(
  transport: AndroidClipboardTransport = createCapacitorClipboardTransport()
): (text: string) => Promise<Result<true>> {
  return async (text: string): Promise<Result<true>> => {
    if (typeof text !== 'string' || text.length === 0 || text.length > MAX_COPY_TEXT_LEN) {
      return { ok: false, error: 'Invalid input' }
    }
    try {
      const res = await transport.copyText(text)
      if (!res || typeof res !== 'object' || res.ok !== true) {
        return normalizeError(res, 'Clipboard error')
      }
      if (res.data === true) {
        return { ok: true, data: true }
      }
      return { ok: false, error: 'Clipboard error' }
    } catch {
      return { ok: false, error: 'Clipboard error' }
    }
  }
}
