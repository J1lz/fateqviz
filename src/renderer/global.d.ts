import type { BackupApi, DbApi, MediaApi, Result } from '../shared/dbTypes'

export type AppPlatform = 'desktop' | 'android'

export interface FateqvizApi {
  platform: AppPlatform
  db: DbApi
  backup: BackupApi
  media: MediaApi
  copyText(text: string): Promise<Result<true>>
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
