import { BrowserWindow, dialog, ipcMain } from 'electron'
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path'
import type {
  BackupRestoreSummary,
  CreateBackupResult,
  ExportSetFormat,
  ExportSetResult,
  InspectBackupResult,
  Result
} from '../shared/dbTypes'
import { exportSetToCsv, exportSetToJson, safeExportFileName } from '../shared/exportSet'
import { BackupValidationError, createBackupPackage, inspectBackupZip, restoreBackupZip } from './backup'
import { getDb } from './db/connection'
import { NotFoundError, getSet, listCards } from './db/repo'
import { ValidationError, vId } from './db/validate'

const MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024
const MAX_PENDING_RESTORES = 8
const TOKEN_RE = /^[a-f0-9]{48}$/

export type SmokeDialogRequest =
  | { kind: 'save'; defaultName: string; ext: 'csv' | 'json' | 'zip' }
  | { kind: 'open'; ext: 'zip' }

export type SmokeDialogResolver = (req: SmokeDialogRequest) => string | null

interface PendingRestore {
  buffer: Buffer
  createdAt: number
}

let smokeDialogResolver: SmokeDialogResolver | null = null
const pendingRestores = new Map<string, PendingRestore>()

// Main-process-only hook active strictly under FATEQVIZ_SMOKE=1. Never exposed via IPC.
export function setSmokeDialogResolver(resolver: SmokeDialogResolver | null): void {
  if (resolver !== null && process.env['FATEQVIZ_SMOKE'] !== '1') {
    throw new Error('Smoke dialog resolver is only allowed when FATEQVIZ_SMOKE=1')
  }
  smokeDialogResolver = resolver
}

function isInsideDir(baseDir: string, targetPath: string): boolean {
  const rel = relative(resolve(baseDir), resolve(targetPath))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function resolveSmokePath(dataDir: string, rawPath: string | null): string | null {
  if (rawPath === null) return null
  const resolved = resolve(rawPath)
  if (!isInsideDir(dataDir, resolved)) {
    throw new ValidationError('Smoke dialog path must stay inside FATEQVIZ_DATA_DIR')
  }
  return resolved
}

function filtersFor(ext: 'csv' | 'json' | 'zip') {
  if (ext === 'csv') return [{ name: 'CSV', extensions: ['csv'] }]
  if (ext === 'json') return [{ name: 'JSON', extensions: ['json'] }]
  return [{ name: 'ZIP', extensions: ['zip'] }]
}

function activeWindow(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
}

async function pickSavePath(dataDir: string, defaultName: string, ext: 'csv' | 'json' | 'zip'): Promise<string | null> {
  if (process.env['FATEQVIZ_SMOKE'] === '1' && smokeDialogResolver) {
    const p = resolveSmokePath(dataDir, smokeDialogResolver({ kind: 'save', defaultName, ext }))
    if (p) mkdirSync(dirname(p), { recursive: true })
    return p
  }
  const win = activeWindow()
  const opts = { defaultPath: defaultName, filters: filtersFor(ext) }
  const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
  if (res.canceled || !res.filePath) return null
  return res.filePath
}

async function pickOpenBackupPath(dataDir: string): Promise<string | null> {
  if (process.env['FATEQVIZ_SMOKE'] === '1' && smokeDialogResolver) {
    return resolveSmokePath(dataDir, smokeDialogResolver({ kind: 'open', ext: 'zip' }))
  }
  const win = activeWindow()
  const opts = { properties: ['openFile' as const], filters: filtersFor('zip') }
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  if (res.canceled || !res.filePaths[0]) return null
  return res.filePaths[0]
}

function vFormat(v: unknown): ExportSetFormat {
  if (v === 'csv' || v === 'json') return v
  throw new ValidationError('format must be csv or json')
}

function vToken(v: unknown): string {
  if (typeof v !== 'string' || !TOKEN_RE.test(v)) {
    throw new ValidationError('Invalid restore token')
  }
  return v
}

function storePendingRestore(buffer: Buffer): string {
  while (pendingRestores.size >= MAX_PENDING_RESTORES) {
    const oldest = pendingRestores.keys().next().value
    if (oldest !== undefined) pendingRestores.delete(oldest)
  }
  const token = randomBytes(24).toString('hex')
  pendingRestores.set(token, { buffer, createdAt: Date.now() })
  return token
}

function toSafeError(method: string, e: unknown): Result<never> {
  if (e instanceof ValidationError || e instanceof NotFoundError || e instanceof BackupValidationError) {
    return { ok: false, error: e.message }
  }
  if (e instanceof Error && e.message.startsWith('Invalid ZIP archive:')) {
    return { ok: false, error: e.message }
  }
  console.error('[backup]', method, e)
  return { ok: false, error: 'Backup error' }
}

// Call once at startup (not per window). All file picking happens in main; renderer never passes paths.
export function registerBackupIpc(getDataDir: () => string, getAppVersion: () => string): void {
  ipcMain.handle('backup:exportSet', async (_e, rawSetId: unknown, rawFormat: unknown): Promise<Result<ExportSetResult>> => {
    try {
      const setId = vId(rawSetId, 'setId')
      const format = vFormat(rawFormat)
      const db = getDb()
      const set = getSet(db, setId)
      const cards = listCards(db, setId)
      if (cards.length === 0) {
        throw new ValidationError('Set has no cards to export')
      }
      const defaultName = safeExportFileName(set.title, format)
      const filePath = await pickSavePath(getDataDir(), defaultName, format)
      if (!filePath) return { ok: true, data: { canceled: true } }

      const content = format === 'csv' ? exportSetToCsv(cards) : exportSetToJson(set, cards)
      writeFileSync(filePath, content, 'utf8')
      return { ok: true, data: { canceled: false, fileName: basename(filePath), cardCount: cards.length } }
    } catch (e) {
      return toSafeError('exportSet', e)
    }
  })

  ipcMain.handle('backup:createBackup', async (): Promise<Result<CreateBackupResult>> => {
    try {
      const dataDir = getDataDir()
      const dateStamp = new Date().toISOString().slice(0, 10)
      const defaultName = safeExportFileName(`fateqviz-backup-${dateStamp}`, 'zip')
      const filePath = await pickSavePath(dataDir, defaultName, 'zip')
      if (!filePath) return { ok: true, data: { canceled: true } }

      const { buffer, summary } = createBackupPackage(getDb(), dataDir, getAppVersion())
      writeFileSync(filePath, buffer)
      return {
        ok: true,
        data: {
          canceled: false,
          fileName: basename(filePath),
          folders: summary.folders,
          sets: summary.sets,
          cards: summary.cards,
          mediaFiles: summary.mediaFiles
        }
      }
    } catch (e) {
      return toSafeError('createBackup', e)
    }
  })

  ipcMain.handle('backup:inspectBackup', async (): Promise<Result<InspectBackupResult>> => {
    try {
      const filePath = await pickOpenBackupPath(getDataDir())
      if (!filePath) return { ok: true, data: { canceled: true } }

      const st = statSync(filePath)
      if (!st.isFile()) {
        throw new BackupValidationError('Selected backup path is not a file')
      }
      if (st.size > MAX_BACKUP_FILE_BYTES) {
        throw new BackupValidationError('Backup file is too large (maximum 50 MB)')
      }

      const buffer = readFileSync(filePath)
      const inspected = inspectBackupZip(buffer)
      const token = storePendingRestore(buffer)
      return {
        ok: true,
        data: {
          canceled: false,
          fileName: basename(filePath),
          token,
          summary: inspected.summary
        }
      }
    } catch (e) {
      return toSafeError('inspectBackup', e)
    }
  })

  ipcMain.handle('backup:restoreBackup', async (_e, rawToken: unknown): Promise<Result<BackupRestoreSummary>> => {
    try {
      const token = vToken(rawToken)
      const pending = pendingRestores.get(token)
      if (!pending) {
        throw new ValidationError('Restore session expired or invalid')
      }
      pendingRestores.delete(token)
      const summary = restoreBackupZip(getDb(), getDataDir(), pending.buffer)
      return { ok: true, data: summary }
    } catch (e) {
      return toSafeError('restoreBackup', e)
    }
  })

  ipcMain.handle('backup:cancelRestore', async (_e, rawToken: unknown): Promise<Result<null>> => {
    try {
      if (typeof rawToken === 'string' && rawToken.length > 0 && rawToken.length <= 128) {
        pendingRestores.delete(rawToken)
      }
      return { ok: true, data: null }
    } catch (e) {
      return toSafeError('cancelRestore', e)
    }
  })
}
