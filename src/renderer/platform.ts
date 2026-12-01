import { App } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import type { BackupApi, DbApi, MediaApi, Result } from '../shared/dbTypes'
import type { AppPlatform, FateqvizApi } from './global'

const ANDROID_STUB_ERROR = 'Android storage is not initialized yet'

function androidStubFail<T>(): Promise<Result<T>> {
  return Promise.resolve({ ok: false, error: ANDROID_STUB_ERROR })
}

function isCapacitorAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

function createAndroidBootstrapApi(): FateqvizApi {
  const db: DbApi = {
    createFolder: () => androidStubFail(),
    renameFolder: () => androidStubFail(),
    deleteFolder: () => androidStubFail(),
    listFolders: () => androidStubFail(),
    createSet: () => androidStubFail(),
    updateSet: () => androidStubFail(),
    deleteSet: () => androidStubFail(),
    getSet: () => androidStubFail(),
    listSets: () => androidStubFail(),
    moveSet: () => androidStubFail(),
    addCard: () => androidStubFail(),
    updateCard: () => androidStubFail(),
    deleteCard: () => androidStubFail(),
    listCards: () => androidStubFail(),
    reorderCards: () => androidStubFail(),
    moveCard: () => androidStubFail(),
    toggleStar: () => androidStubFail(),
    getDueSummary: () => androidStubFail(),
    listDueCards: () => androidStubFail(),
    reviewCard: () => androidStubFail(),
    getMatchBest: () => androidStubFail(),
    recordMatchSession: () => androidStubFail(),
    logStudyAnswers: () => androidStubFail(),
    getStatsOverview: () => androidStubFail(),
    getSetCardHistory: () => androidStubFail(),
    getSettings: () => androidStubFail(),
    updateSettings: () => androidStubFail()
  }

  const backup: BackupApi = {
    exportSet: () => androidStubFail(),
    createBackup: () => androidStubFail(),
    inspectBackup: () => androidStubFail(),
    restoreBackup: () => androidStubFail(),
    cancelRestore: () => androidStubFail()
  }

  const media: MediaApi = {
    pickCardImage: () => androidStubFail(),
    removeCardImage: () => androidStubFail()
  }

  return {
    platform: 'android',
    db,
    backup,
    media,
    copyText: () => androidStubFail(),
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
