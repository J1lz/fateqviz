import { registerPlugin } from '@capacitor/core'
import type { Card, PickCardImageResult, Result, TtsLang, TtsVoiceInfo } from '../shared/dbTypes'

export interface FateqvizNativePlugin {
  dbCall<T = unknown>(options: { op: string; args: Record<string, unknown> }): Promise<Result<T>>
  mediaPickCardImage(options: { cardId: number }): Promise<Result<PickCardImageResult>>
  mediaRemoveCardImage(options: { cardId: number }): Promise<Result<Card>>
  ttsGetVoices(): Promise<Result<TtsVoiceInfo[]>>
  ttsSpeak(options: { text: string; lang: TtsLang; voiceUri: string | null }): Promise<Result<true>>
  ttsStop(): Promise<Result<true>>
}

let cachedNativePlugin: FateqvizNativePlugin | null = null

export function getFateqvizNativePlugin(): FateqvizNativePlugin {
  if (!cachedNativePlugin) {
    cachedNativePlugin = registerPlugin<FateqvizNativePlugin>('Fateqviz')
  }
  return cachedNativePlugin
}
