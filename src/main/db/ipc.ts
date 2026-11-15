import { ipcMain } from 'electron'
import { getDb } from './connection'
import { callDb, DB_METHODS } from './handlers'

// Call once at startup (not per window). Channel names are fixed: 'db:<method>'.
export function registerDbIpc(): void {
  for (const m of DB_METHODS) ipcMain.handle(`db:${m}`, (_e, ...args: unknown[]) => callDb(getDb, m, args))
}
