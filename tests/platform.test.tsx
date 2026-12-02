import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'

const { addListenerMock, minimizeAppMock } = vi.hoisted(() => ({
  addListenerMock: vi.fn(),
  minimizeAppMock: vi.fn()
}))

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: addListenerMock,
    minimizeApp: minimizeAppMock
  }
}))

import { backViewOf, type View } from '../src/renderer/App'
import { TitleBar } from '../src/renderer/components/TitleBar'
import type { FateqvizApi } from '../src/renderer/global'
import { I18nProvider } from '../src/renderer/i18n'
import {
  clearBackHandlers,
  dispatchBack,
  getPlatform,
  initPlatform,
  isAndroidPlatform,
  minimizeAndroidApp,
  pushBackHandler,
  registerAndroidBackButton
} from '../src/renderer/platform'
import { STRINGS } from '../src/renderer/strings'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')

describe('Stage A1: Android offline manifest and preload contract', () => {
  it('AndroidManifest.xml never grants android.permission.INTERNET', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml')
    const internetTags = [...manifest.matchAll(/<uses-permission\b[^>]*android\.permission\.INTERNET[^>]*>/g)].map((m) => m[0])
    for (const tag of internetTags) {
      expect(tag).toContain('tools:node="remove"')
    }
    if (internetTags.length === 0) {
      expect(manifest).not.toContain('android.permission.INTERNET')
    }
  })

  it('src/preload/index.ts exposes platform: desktop', () => {
    const preload = read('src/preload/index.ts')
    expect(preload).toMatch(/platform\s*:\s*['"]desktop['"]/)
  })
})

describe('Stage A1: TitleBar platform rendering', () => {
  it('renders desktop window controls when platform="desktop"', () => {
    const html = renderToStaticMarkup(
      <I18nProvider lang="en">
        <TitleBar platform="desktop" />
      </I18nProvider>
    )
    expect(html).toContain('data-testid="titlebar"')
    expect(html).toContain('data-testid="logo"')
    expect(html).toContain(STRINGS.en.appTitle)
    expect(html).toContain('titlebar__buttons')
    expect(html).toContain('data-testid="btn-minimize"')
    expect(html).toContain('data-testid="btn-maximize"')
    expect(html).toContain('data-testid="btn-close"')
    expect(html).not.toContain('titlebar--android')
  })

  it('renders compact Android header without desktop window controls when platform="android"', () => {
    const html = renderToStaticMarkup(
      <I18nProvider lang="ru">
        <TitleBar platform="android" />
      </I18nProvider>
    )
    expect(html).toContain('class="titlebar titlebar--android"')
    expect(html).toContain('data-testid="titlebar"')
    expect(html).toContain('data-platform="android"')
    expect(html).toContain('data-testid="logo"')
    expect(html).toContain(STRINGS.ru.appTitle)
    expect(html).not.toContain('titlebar__buttons')
    expect(html).not.toContain('btn-minimize')
    expect(html).not.toContain('btn-maximize')
    expect(html).not.toContain('btn-close')
  })
})

describe('Stage A1: initPlatform and Android bootstrap shim', () => {
  const origWindow = (globalThis as { window?: unknown }).window
  const origDocument = (globalThis as { document?: unknown }).document

  function installDomStub(initialApi?: FateqvizApi) {
    const fakeWindow: { fateqviz?: FateqvizApi } = initialApi ? { fateqviz: initialApi } : {}
    const fakeDocument = { documentElement: { dataset: {} as Record<string, string> } }
    Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true, writable: true })
    Object.defineProperty(globalThis, 'document', { value: fakeDocument, configurable: true, writable: true })
    return { fakeWindow, fakeDocument }
  }

  afterEach(() => {
    vi.restoreAllMocks()
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window
    } else {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true })
    }
    if (origDocument === undefined) {
      delete (globalThis as { document?: unknown }).document
    } else {
      Object.defineProperty(globalThis, 'document', { value: origDocument, configurable: true, writable: true })
    }
  })

  it('preserves existing desktop window.fateqviz and marks dataset.platform="desktop"', () => {
    const existing = { platform: 'desktop' } as FateqvizApi
    const { fakeWindow, fakeDocument } = installDomStub(existing)
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false)
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web')

    expect(initPlatform()).toBe('desktop')
    expect(fakeWindow.fateqviz).toBe(existing)
    expect(fakeDocument.documentElement.dataset.platform).toBe('desktop')
    expect(getPlatform()).toBe('desktop')
    expect(isAndroidPlatform()).toBe(false)
  })

  it('leaves missing desktop preload undefined so TitleBar safeguard stays intact', () => {
    const { fakeWindow, fakeDocument } = installDomStub()
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false)
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web')

    expect(initPlatform()).toBe('desktop')
    expect(fakeWindow.fateqviz).toBeUndefined()
    expect(fakeDocument.documentElement.dataset.platform).toBe('desktop')
    expect(getPlatform()).toBe('desktop')
  })

  it('installs non-throwing Android bootstrap shim on simulated native Android', async () => {
    const { fakeWindow, fakeDocument } = installDomStub()
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')

    expect(initPlatform()).toBe('android')
    expect(fakeDocument.documentElement.dataset.platform).toBe('android')
    expect(getPlatform()).toBe('android')
    expect(isAndroidPlatform()).toBe(true)

    const api = fakeWindow.fateqviz!
    expect(api).toBeDefined()
    expect(api.platform).toBe('android')
    expect(() => api.minimize()).not.toThrow()
    expect(() => api.toggleMaximize()).not.toThrow()
    expect(() => api.close()).not.toThrow()
    await expect(api.isMaximized()).resolves.toBe(false)
    const unsub = api.onMaximizeChange(() => {})
    expect(() => unsub()).not.toThrow()

    // Stage A2 wires api.db to the Android SQLite bridge (never throws even when native plugin is absent).
    const listSetsRes = await api.db.listSets()
    expect(listSetsRes.ok).toBe(false)
    expect(listSetsRes).toEqual({ ok: false, error: expect.any(String) })
    const getSettingsRes = await api.db.getSettings()
    expect(getSettingsRes.ok).toBe(false)
    expect(getSettingsRes).toEqual({ ok: false, error: expect.any(String) })
    // Validation runs in TypeScript before calling the native plugin.
    await expect(api.db.getSet(0)).resolves.toEqual({ ok: false, error: 'id must be a positive integer' })

    // Stage A5 wires api.media and api.tts to native Android bridges (validating in TS, never throwing).
    await expect(api.media.pickCardImage(0)).resolves.toEqual({
      ok: false,
      error: 'cardId must be a positive integer'
    })
    const pickRes = await api.media.pickCardImage(1)
    expect(pickRes).toEqual({ ok: false, error: expect.any(String) })

    expect(api.tts).toBeDefined()
    await expect(api.tts!.speak({ text: '   ', lang: 'en-US' })).resolves.toEqual({
      ok: false,
      error: 'text must not be empty'
    })
    const voicesRes = await api.tts!.getVoices()
    expect(voicesRes).toEqual({ ok: false, error: expect.any(String) })

    // Stage A6 wires api.backup and api.copyText to native Android bridges (validating in TS, never throwing).
    await expect(api.backup.exportSet(0, 'csv')).resolves.toEqual({
      ok: false,
      error: 'setId must be a positive integer'
    })
    await expect(api.backup.restoreBackup('bad-token')).resolves.toEqual({
      ok: false,
      error: 'Invalid restore token'
    })
    const backupRes = await api.backup.createBackup()
    expect(backupRes).toEqual({ ok: false, error: expect.any(String) })

    await expect(api.copyText('')).resolves.toEqual({ ok: false, error: 'Invalid input' })
    const copyRes = await api.copyText('hello')
    expect(copyRes).toEqual({ ok: false, error: expect.any(String) })
  })

  it('registerAndroidBackButton and minimizeAndroidApp are no-op on desktop and handle async cleanup on Android', async () => {
    addListenerMock.mockReset()
    minimizeAppMock.mockReset()
    installDomStub()
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false)
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web')

    const desktopCleanup = registerAndroidBackButton(() => {})
    minimizeAndroidApp()
    expect(addListenerMock).not.toHaveBeenCalled()
    expect(minimizeAppMock).not.toHaveBeenCalled()
    desktopCleanup()

    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')

    let resolveHandle!: (h: PluginListenerHandle) => void
    let capturedListener: (() => void) | undefined
    const remove = vi.fn().mockResolvedValue(undefined)
    addListenerMock.mockImplementation((_event: string, listener: () => void) => {
      capturedListener = listener
      return new Promise<PluginListenerHandle>((res) => {
        resolveHandle = res
      })
    })
    minimizeAppMock.mockResolvedValue(undefined)

    const onBack = vi.fn()
    const androidCleanup = registerAndroidBackButton(onBack)
    expect(addListenerMock).toHaveBeenCalledWith('backButton', expect.any(Function))

    capturedListener?.()
    expect(onBack).toHaveBeenCalledTimes(1)

    // Unmount before the listener promise resolves: handle.remove() must still run once resolved.
    androidCleanup()
    capturedListener?.()
    expect(onBack).toHaveBeenCalledTimes(1)
    resolveHandle({ remove })
    await Promise.resolve()
    await Promise.resolve()
    expect(remove).toHaveBeenCalledTimes(1)

    minimizeAndroidApp()
    expect(minimizeAppMock).toHaveBeenCalledTimes(1)
  })
})

describe('Stage A1: LIFO back-handler stack', () => {
  beforeEach(() => {
    clearBackHandlers()
  })

  it('invokes nested handlers in LIFO order before fallback and skips unsubscribed handlers', () => {
    const order: string[] = []
    const fallback = () => order.push('fallback')

    pushBackHandler(() => order.push('modal-1'))
    const unsubMiddle = pushBackHandler(() => order.push('removed'))
    pushBackHandler(() => order.push('modal-2'))
    unsubMiddle()

    expect(dispatchBack(fallback)).toBe(true)
    expect(dispatchBack(fallback)).toBe(true)
    expect(dispatchBack(fallback)).toBe(false)
    expect(order).toEqual(['modal-2', 'modal-1', 'fallback'])
  })
})

describe('Stage A1: backViewOf navigation mapping', () => {
  const cases: [string, View, View | null][] = [
    ['home -> null', { kind: 'home' }, null],
    ['settings -> home', { kind: 'settings' }, { kind: 'home' }],
    ['import -> home', { kind: 'import', folderId: 3 }, { kind: 'home' }],
    ['editor -> home', { kind: 'editor', id: 7 }, { kind: 'home' }],
    ['flashcards -> editor', { kind: 'flashcards', id: 7 }, { kind: 'editor', id: 7 }],
    ['learn -> editor', { kind: 'learn', id: 7 }, { kind: 'editor', id: 7 }],
    ['test -> editor', { kind: 'test', id: 7 }, { kind: 'editor', id: 7 }],
    ['match -> editor', { kind: 'match', id: 7 }, { kind: 'editor', id: 7 }],
    ['review (returnTo home) -> home', { kind: 'review', setId: null, returnTo: 'home' }, { kind: 'home' }],
    ['review (returnTo editor) -> editor', { kind: 'review', setId: 9, returnTo: 'editor' }, { kind: 'editor', id: 9 }],
    ['review (returnTo editor, null setId) -> home', { kind: 'review', setId: null, returnTo: 'editor' }, { kind: 'home' }],
    ['stats (returnTo home) -> home', { kind: 'stats', setId: null, returnTo: 'home' }, { kind: 'home' }],
    ['stats (returnTo editor) -> editor', { kind: 'stats', setId: 12, returnTo: 'editor' }, { kind: 'editor', id: 12 }],
    ['stats (returnTo editor, null setId) -> home', { kind: 'stats', setId: null, returnTo: 'editor' }, { kind: 'home' }]
  ]

  it.each(cases)('%s', (_label, input, expected) => {
    expect(backViewOf(input)).toEqual(expected)
  })
})
