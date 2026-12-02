import type { BackupApi, DbApi, MediaApi, Result, TtsApi } from '../shared/dbTypes'

export type AppPlatform = 'desktop' | 'android'

export interface FateqvizApi {
  platform: AppPlatform
  db: DbApi
  backup: BackupApi
  media: MediaApi
  tts?: TtsApi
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
