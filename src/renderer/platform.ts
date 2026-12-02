import { App } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { createAndroidBackupApi, createAndroidCopyText } from '../android/backupBridge'
import { createAndroidDbApi } from '../android/dbBridge'
import { createAndroidMediaApi } from '../android/mediaBridge'
import { getFateqvizNativePlugin, type FateqvizNativePlugin } from '../android/nativePlugin'
import { createAndroidTtsApi } from '../android/ttsBridge'
import type { BackupApi, DbApi, MediaApi, TtsApi } from '../shared/dbTypes'
import type { ThemeMode } from '../shared/settings'
import type { AppPlatform, FateqvizApi } from './global'

const THEME_CACHE_KEY = 'fateqviz:theme'

function isCapacitorAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

function createAndroidBootstrapApi(): FateqvizApi {
  const db: DbApi = createAndroidDbApi()
  const backup: BackupApi = createAndroidBackupApi(db)
  const media: MediaApi = createAndroidMediaApi()
  const tts: TtsApi = createAndroidTtsApi()
  const copyText = createAndroidCopyText()

  return {
    platform: 'android',
    db,
    backup,
    media,
    tts,
    copyText,
    minimize: () => {},
    toggleMaximize: () => {},
    close: () => {},
    isMaximized: async () => false,
    onMaximizeChange: () => () => {}
  }
}

export function getPlatform(): AppPlatform {
  if (typeof window !== 'undefined') {
    const api = (window as { fateqviz?: Partial<FateqvizApi> }).fateqviz
    if (api?.platform === 'android' || api?.platform === 'desktop') {
      return api.platform
    }
  }
  return isCapacitorAndroid() ? 'android' : 'desktop'
}

export function isAndroidPlatform(): boolean {
  return getPlatform() === 'android'
}

export function getInitialTheme(): ThemeMode {
  if (!isAndroidPlatform()) return 'light'
  try {
    const cached = typeof window !== 'undefined' ? window.localStorage?.getItem(THEME_CACHE_KEY) : null
    if (cached === 'dark' || cached === 'light') {
      return cached
    }
  } catch {
    // Ignore storage read errors.
  }
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-color-scheme: dark)')?.matches) {
        return 'dark'
      }
    }
  } catch {
    // Ignore matchMedia errors.
  }
  return 'light'
}

export async function syncSystemTheme(
  theme: ThemeMode,
  transport?: Pick<FateqvizNativePlugin, 'setSystemTheme'>
): Promise<void> {
  if (!isAndroidPlatform()) return
  if (theme !== 'light' && theme !== 'dark') return
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(THEME_CACHE_KEY, theme)
    }
  } catch {
    // Ignore storage write errors.
  }
  try {
    const plugin = transport ?? getFateqvizNativePlugin()
    await plugin.setSystemTheme({ theme })
  } catch {
    // Swallow native errors so theme changes never crash the UI.
  }
}

export function initPlatform(): AppPlatform {
  const nativeAndroid = isCapacitorAndroid()
  if (typeof window !== 'undefined') {
    const win = window as { fateqviz?: FateqvizApi }
    if (!win.fateqviz && nativeAndroid) {
      win.fateqviz = createAndroidBootstrapApi()
    }
  }
  const platform = getPlatform()
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.platform = platform
    if (platform === 'android') {
      document.documentElement.dataset.theme = getInitialTheme()
    }
  }
  return platform
}

const backStack: { handler: () => void }[] = []

export function pushBackHandler(handler: () => void): () => void {
  const entry = { handler }
  backStack.push(entry)
  return () => {
    const idx = backStack.lastIndexOf(entry)
    if (idx >= 0) backStack.splice(idx, 1)
  }
}

export function dispatchBack(fallback: () => void): boolean {
  const top = backStack.pop()
  if (top) {
    top.handler()
    return true
  }
  fallback()
  return false
}

export function clearBackHandlers(): void {
  backStack.length = 0
}

export function registerAndroidBackButton(onBack: () => void): () => void {
  if (!isAndroidPlatform()) return () => {}
  let active = true
  let handle: PluginListenerHandle | null = null
  try {
    void App.addListener('backButton', () => {
      if (active) onBack()
    })
      .then((h) => {
        if (!active) {
          void h.remove().catch(() => {})
        } else {
          handle = h
        }
      })
      .catch(() => {})
  } catch {
    // Ignore if native listener registration is unavailable.
  }
  return () => {
    active = false
    if (handle) {
      const h = handle
      handle = null
      void h.remove().catch(() => {})
    }
  }
}

export function minimizeAndroidApp(): void {
  if (!isAndroidPlatform()) return
  try {
    void App.minimizeApp().catch(() => {})
  } catch {
    // Ignore if native bridge is unavailable.
  }
}
