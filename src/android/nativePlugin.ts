import { registerPlugin } from '@capacitor/core'
import type {
  BackupRestoreSummary,
  Card,
  CreateBackupResult,
  InspectBackupResult,
  PickCardImageResult,
  Result,
  TtsLang,
  TtsVoiceInfo
} from '../shared/dbTypes'

export interface SaveTextFileResult {
  canceled: boolean
  fileName?: string
}

export interface FateqvizNativePlugin {
  dbCall<T = unknown>(options: { op: string; args: Record<string, unknown> }): Promise<Result<T>>
  mediaPickCardImage(options: { cardId: number }): Promise<Result<PickCardImageResult>>
  mediaRemoveCardImage(options: { cardId: number }): Promise<Result<Card>>
  ttsGetVoices(): Promise<Result<TtsVoiceInfo[]>>
  ttsSpeak(options: { text: string; lang: TtsLang; voiceUri: string | null }): Promise<Result<true>>
  ttsStop(): Promise<Result<true>>
  backupSaveTextFile(options: {
    defaultName: string
    mimeType: 'text/csv' | 'application/json'
    content: string
  }): Promise<Result<SaveTextFileResult>>
  backupCreateBackup(): Promise<Result<CreateBackupResult>>
  backupInspectBackup(): Promise<Result<InspectBackupResult>>
  backupRestoreBackup(options: { token: string }): Promise<Result<BackupRestoreSummary>>
  backupCancelRestore(options: { token: string }): Promise<Result<null>>
  copyText(options: { text: string }): Promise<Result<true>>
  setSystemTheme(options: { theme: 'light' | 'dark' }): Promise<Result<true>>
}

let cachedNativePlugin: FateqvizNativePlugin | null = null

export function getFateqvizNativePlugin(): FateqvizNativePlugin {
  if (!cachedNativePlugin) {
    cachedNativePlugin = registerPlugin<FateqvizNativePlugin>('Fateqviz')
  }
  return cachedNativePlugin
}
