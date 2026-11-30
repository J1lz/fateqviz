import { ipcMain } from 'electron'
import { cleanupOrphanMedia } from '../media'
import { getDb } from './connection'
import { callDb, DB_METHODS } from './handlers'
import { getCardImagePath, listSetImagePaths } from './repo'

function isPosInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0
}

// Call once at startup (not per window). Channel names are fixed: 'db:<method>'.
export function registerDbIpc(getDataDir?: () => string): void {
  for (const m of DB_METHODS) {
    ipcMain.handle(`db:${m}`, (_e, ...args: unknown[]) => {
      if (getDataDir && (m === 'deleteCard' || m === 'deleteSet') && isPosInt(args[0])) {
        let candidates: (string | null)[] = []
        try {
          const db = getDb()
          candidates = m === 'deleteCard' ? [getCardImagePath(db, args[0])] : listSetImagePaths(db, args[0])
        } catch {
          candidates = []
        }
        const res = callDb(getDb, m, args)
        if (res.ok && candidates.length > 0) {
          cleanupOrphanMedia(getDb(), getDataDir(), candidates)
        }
        return res
      }
      return callDb(getDb, m, args)
    })
  }
}
