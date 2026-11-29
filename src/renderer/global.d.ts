import type { BackupApi, DbApi } from '../shared/dbTypes'

export interface FateqvizApi {
  db: DbApi
  backup: BackupApi
  minimize(): void
  toggleMaximize(): void
  close(): void
  isMaximized(): Promise<boolean>
  onMaximizeChange(cb: (maximized: boolean) => void): () => void
}
declare global {
  interface Window {
    fateqviz: FateqvizApi
  }
}
