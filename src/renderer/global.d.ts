import type { BackupApi, DbApi, MediaApi } from '../shared/dbTypes'

export interface FateqvizApi {
  db: DbApi
  backup: BackupApi
  media: MediaApi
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
