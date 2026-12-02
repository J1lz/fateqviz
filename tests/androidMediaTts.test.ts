import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAndroidMediaApi, type AndroidMediaTransport } from '../src/android/mediaBridge'
import { createAndroidTtsApi, type AndroidTtsTransport } from '../src/android/ttsBridge'
import { createNativeTtsController, type TtsNoticeKind } from '../src/renderer/features/study/useTts'
import type { Card } from '../src/shared/dbTypes'
import { ANDROID_MEDIA_PREFIX, cardImageUrl } from '../src/shared/media'
import type { TtsApi, TtsVoiceInfo } from '../src/shared/tts'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')

describe('Stage A5: cardImageUrl platform resolution', () => {
  const origWindow = (globalThis as { window?: unknown }).window

  afterEach(() => {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window
    } else {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true })
    }
  })

  it('builds desktop and android URLs with explicit platform arg and encodes filename', () => {
    const file = 'img-0123456789abcdef01234567.png'
    expect(ANDROID_MEDIA_PREFIX).toBe('/__fateqviz_media__/')
    expect(cardImageUrl(file, 'desktop')).toBe(`fateqviz-media://card/${file}`)
    expect(cardImageUrl(file, 'android')).toBe(`/__fateqviz_media__/${file}`)
  })

  it('auto-detects android vs desktop from window.fateqviz.platform', () => {
    const file = 'img-abcdef0123456789abcdef01.webp'
    Object.defineProperty(globalThis, 'window', {
      value: { fateqviz: { platform: 'android' } },
      configurable: true,
      writable: true
    })
    expect(cardImageUrl(file)).toBe(`/__fateqviz_media__/${file}`)
    expect(cardImageUrl(file, 'desktop')).toBe(`fateqviz-media://card/${file}`)

    Object.defineProperty(globalThis, 'window', {
      value: { fateqviz: { platform: 'desktop' } },
      configurable: true,
      writable: true
    })
    expect(cardImageUrl(file)).toBe(`fateqviz-media://card/${file}`)
    expect(cardImageUrl(file, 'android')).toBe(`/__fateqviz_media__/${file}`)
  })

  it('returns null for null, invalid, or traversal filenames on both platforms', () => {
    const invalid = [
      null,
      '',
      '../secret.png',
      '..\\secret.png',
      'sub/img.png',
      '.hidden.png',
      'img..png',
      'img.svg',
      'img.html',
      'img.png.',
      'img with space.png'
    ]
    for (const candidate of invalid) {
      expect(cardImageUrl(candidate, 'desktop'), String(candidate)).toBeNull()
      expect(cardImageUrl(candidate, 'android'), String(candidate)).toBeNull()
    }
  })
})

describe('Stage A5: createAndroidMediaApi bridge', () => {
  const sampleCard: Card = {
    id: 42,
    set_id: 7,
    position: 0,
    term: 'Triangle',
    definition: 'Three-sided polygon',
    image_path: 'img-0123456789abcdef01234567.png',
    starred: 1
  }

  it('validates cardId in TypeScript before calling transport', async () => {
    const pickSpy = vi.fn()
    const removeSpy = vi.fn()
    const api = createAndroidMediaApi({ pickCardImage: pickSpy, removeCardImage: removeSpy })

    for (const bad of [0, -1, 1.5, NaN, '5' as unknown as number, null as unknown as number]) {
      const r1 = await api.pickCardImage(bad)
      expect(r1).toEqual({ ok: false, error: 'cardId must be a positive integer' })
      const r2 = await api.removeCardImage(bad)
      expect(r2).toEqual({ ok: false, error: 'cardId must be a positive integer' })
    }
    expect(pickSpy).not.toHaveBeenCalled()
    expect(removeSpy).not.toHaveBeenCalled()
  })

  it('handles pickCardImage canceled, attached card, and removeCardImage', async () => {
    const transport: AndroidMediaTransport = {
      pickCardImage: vi
        .fn()
        .mockResolvedValueOnce({ ok: true, data: { canceled: true } })
        .mockResolvedValueOnce({ ok: true, data: { canceled: false, card: sampleCard } }),
      removeCardImage: vi.fn().mockResolvedValue({
        ok: true,
        data: { ...sampleCard, image_path: null }
      })
    }
    const api = createAndroidMediaApi(transport)

    await expect(api.pickCardImage(42)).resolves.toEqual({ ok: true, data: { canceled: true } })
    await expect(api.pickCardImage(42)).resolves.toEqual({
      ok: true,
      data: { canceled: false, card: sampleCard }
    })
    await expect(api.removeCardImage(42)).resolves.toEqual({
      ok: true,
      data: { ...sampleCard, image_path: null }
    })
  })

  it('masks transport exceptions and preserves native validation errors', async () => {
    const throwingTransport: AndroidMediaTransport = {
      pickCardImage: vi.fn().mockRejectedValue(new Error('Binder crash')),
      removeCardImage: vi.fn().mockRejectedValue(new Error('Binder crash'))
    }
    const api = createAndroidMediaApi(throwingTransport)
    await expect(api.pickCardImage(1)).resolves.toEqual({ ok: false, error: 'Media error' })
    await expect(api.removeCardImage(1)).resolves.toEqual({ ok: false, error: 'Media error' })

    const errTransport: AndroidMediaTransport = {
      pickCardImage: vi.fn().mockResolvedValue({
        ok: false,
        error: 'Image file is too large (maximum 5 MB)'
      }),
      removeCardImage: vi.fn().mockResolvedValue({ ok: false, error: 'Card not found' })
    }
    const api2 = createAndroidMediaApi(errTransport)
    await expect(api2.pickCardImage(1)).resolves.toEqual({
      ok: false,
      error: 'Image file is too large (maximum 5 MB)'
    })
    await expect(api2.removeCardImage(999)).resolves.toEqual({ ok: false, error: 'Card not found' })
  })
})

describe('Stage A5: createAndroidTtsApi bridge', () => {
  it('normalizes and deduplicates getVoices and passes validated speak/stop payloads', async () => {
    const transport: AndroidTtsTransport = {
      getVoices: vi.fn().mockResolvedValue({
        ok: true,
        data: [
          { voiceURI: 'en-local', name: 'English US', lang: 'en-US', localService: true, default: true },
          { voiceURI: 'en-local', name: 'Duplicate', lang: 'en-US', localService: true, default: false },
          { voiceURI: 'ru-local', name: 'Russian RU', lang: 'ru-RU', localService: true, default: false }
        ]
      }),
      speak: vi.fn().mockResolvedValue({ ok: true, data: true }),
      stop: vi.fn().mockResolvedValue({ ok: true, data: true })
    }
    const api = createAndroidTtsApi(transport)

    const voices = await api.getVoices()
    expect(voices).toEqual({
      ok: true,
      data: [
        { voiceURI: 'en-local', name: 'English US', lang: 'en-US', localService: true, default: true },
        { voiceURI: 'ru-local', name: 'Russian RU', lang: 'ru-RU', localService: true, default: false }
      ]
    })

    await expect(api.speak({ text: '  Привет  ', lang: 'ru-RU', voiceUri: ' ru-local ' })).resolves.toEqual({
      ok: true,
      data: true
    })
    expect(transport.speak).toHaveBeenCalledWith({
      text: 'Привет',
      lang: 'ru-RU',
      voiceUri: 'ru-local'
    })

    await expect(api.stop()).resolves.toEqual({ ok: true, data: true })
    expect(transport.stop).toHaveBeenCalledTimes(1)
  })

  it('validates speak payload before calling transport and masks transport failures', async () => {
    const speakSpy = vi.fn()
    const api = createAndroidTtsApi({
      getVoices: vi.fn().mockRejectedValue(new Error('Native fail')),
      speak: speakSpy,
      stop: vi.fn().mockRejectedValue(new Error('Native fail'))
    })

    await expect(api.speak({ text: '   ', lang: 'en-US' })).resolves.toEqual({
      ok: false,
      error: 'text must not be empty'
    })
    await expect(api.speak({ text: 'a'.repeat(5001), lang: 'en-US' })).resolves.toEqual({
      ok: false,
      error: 'text is longer than 5000 characters'
    })
    await expect(api.speak({ text: 'Hello', lang: 'de-DE' as unknown as 'en-US' })).resolves.toEqual({
      ok: false,
      error: 'lang must be en-US or ru-RU'
    })
    expect(speakSpy).not.toHaveBeenCalled()

    await expect(api.getVoices()).resolves.toEqual({ ok: false, error: 'TTS error' })
    await expect(api.stop()).resolves.toEqual({ ok: false, error: 'TTS error' })
  })
})

describe('Stage A5: native TTS controller selection, notices, and cancellation parity', () => {
  it('selects offline EN/RU voices, respects preferredVoiceUri, and reports missing-ru/en/no-voices', async () => {
    let voices: TtsVoiceInfo[] = [
      { voiceURI: 'en-offline', name: 'English US', lang: 'en-US', localService: true, default: true },
      { voiceURI: 'ru-offline', name: 'Russian RU', lang: 'ru-RU', localService: true, default: false }
    ]
    const spoken: Array<{ text: string; lang: string; voiceUri?: string | null }> = []
    const nativeTts: TtsApi = {
      getVoices: vi.fn(async () => ({ ok: true as const, data: voices })),
      speak: vi.fn(async (input) => {
        spoken.push(input)
        return { ok: true as const, data: true as const }
      }),
      stop: vi.fn(async () => ({ ok: true as const, data: true as const }))
    }

    const speakingHistory: boolean[] = []
    let lastNotice: TtsNoticeKind | null = null
    const ctrl = createNativeTtsController(nativeTts, {
      onSpeakingChange: (s) => speakingHistory.push(s),
      onNoticeChange: (n) => {
        lastNotice = n
      }
    })

    await ctrl.loadVoices()
    await ctrl.speak('Привет, мир', { fallbackLang: 'en' })
    expect(lastNotice).toBeNull()
    expect(spoken[0]).toEqual({ text: 'Привет, мир', lang: 'ru-RU', voiceUri: 'ru-offline' })
    expect(speakingHistory).toEqual([true, false])

    await ctrl.speak('Hello world', { fallbackLang: 'ru', preferredVoiceUri: 'ru-offline' })
    expect(spoken[1]).toEqual({ text: 'Hello world', lang: 'en-US', voiceUri: 'ru-offline' })

    // Missing RU voice when only EN is installed
    voices = [{ voiceURI: 'en-offline', name: 'English US', lang: 'en-US', localService: true, default: true }]
    const ctrlEnOnly = createNativeTtsController(nativeTts, {
      onSpeakingChange: () => {},
      onNoticeChange: (n) => {
        lastNotice = n
      }
    })
    await ctrlEnOnly.speak('Русский текст', { fallbackLang: 'ru' })
    expect(lastNotice).toBe('missing-ru-voice')

    // Empty voices -> no-voices
    voices = []
    const ctrlEmpty = createNativeTtsController(nativeTts, {
      onSpeakingChange: () => {},
      onNoticeChange: (n) => {
        lastNotice = n
      }
    })
    await ctrlEmpty.speak('Hello', { fallbackLang: 'en' })
    expect(lastNotice).toBe('no-voices')
  })

  it('invalidates stale completions on stop and dispose without leaking speaking state', async () => {
    let resolveSpeak!: () => void
    const stopSpy = vi.fn(async () => ({ ok: true as const, data: true as const }))
    const nativeTts: TtsApi = {
      getVoices: vi.fn(async () => ({
        ok: true as const,
        data: [{ voiceURI: 'en-offline', name: 'English US', lang: 'en-US', localService: true }]
      })),
      speak: vi.fn(
        () =>
          new Promise<{ ok: true; data: true }>((res) => {
            resolveSpeak = () => res({ ok: true, data: true })
          })
      ),
      stop: stopSpy
    }

    const states: boolean[] = []
    const ctrl = createNativeTtsController(nativeTts, {
      onSpeakingChange: (s) => states.push(s),
      onNoticeChange: () => {}
    })

    const speakPromise = ctrl.speak('Hello world', { fallbackLang: 'en' })
    await Promise.resolve()
    await Promise.resolve()
    expect(states).toEqual([true])

    // Calling speak again while speaking toggles stop
    await ctrl.speak('Hello world', { fallbackLang: 'en' })
    expect(states).toEqual([true, false])
    expect(stopSpy).toHaveBeenCalledTimes(1)

    // Resolving the old speak promise must not fire an extra state update
    resolveSpeak()
    await speakPromise
    expect(states).toEqual([true, false])

    // Dispose stops active TTS and blocks future callbacks
    ctrl.dispose()
    expect(stopSpy).toHaveBeenCalledTimes(2)
  })
})

describe('Stage A5: Android native manifest, Java contracts, and cleanliness', () => {
  it('AndroidManifest.xml declares TTS_SERVICE query and zero network or storage permissions', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml')
    expect(manifest).toContain('<queries>')
    expect(manifest).toContain('android.intent.action.TTS_SERVICE')
    expect(manifest).not.toContain('android.permission.INTERNET')
    expect(manifest).not.toContain('READ_EXTERNAL_STORAGE')
    expect(manifest).not.toContain('READ_MEDIA_IMAGES')
    expect(manifest).not.toContain('<uses-permission')
  })

  it('FateqvizMedia.java enforces 5 MB limit, magic bytes, SecureRandom, filesDir/media, canonical guard, and headers', () => {
    const mediaJava = read('android/app/src/main/java/com/fateqviz/app/FateqvizMedia.java')
    expect(mediaJava).toContain('MAX_IMAGE_BYTES = 5 * 1024 * 1024')
    expect(mediaJava).toContain('0x89')
    expect(mediaJava).toContain('0xFF')
    expect(mediaJava).toContain('0xD8')
    expect(mediaJava).toContain('GIF87a')
    expect(mediaJava).toContain('GIF89a')
    expect(mediaJava).toContain('"RIFF"')
    expect(mediaJava).toContain('"WEBP"')
    expect(mediaJava).toContain('SecureRandom')
    expect(mediaJava).toContain('getFilesDir()')
    expect(mediaJava).toContain('"media"')
    expect(mediaJava).toContain('getCanonicalFile()')
    expect(mediaJava).toContain('isSymbolicLink')
    expect(mediaJava).toContain('X-Content-Type-Options')
    expect(mediaJava).toContain('nosniff')
    expect(mediaJava).toContain('Cache-Control')
    expect(mediaJava).toContain('no-store')
    expect(mediaJava).toContain('/__fateqviz_media__/')
  })

  it('FateqvizTts.java uses TextToSpeech, filters offline voices, tracks utterances, and shuts down cleanly', () => {
    const ttsJava = read('android/app/src/main/java/com/fateqviz/app/FateqvizTts.java')
    expect(ttsJava).toContain('android.speech.tts.TextToSpeech')
    expect(ttsJava).toContain('isNetworkConnectionRequired()')
    expect(ttsJava).toContain('UtteranceProgressListener')
    expect(ttsJava).toContain('onDone')
    expect(ttsJava).toContain('onError')
    expect(ttsJava).toContain('onStop')
    expect(ttsJava).toContain('public void shutdown()')
    expect(ttsJava).toContain('engine.shutdown()')
  })

  it('FateqvizPlugin.java wires PickVisualMedia, @ActivityCallback, separate TTS executor, orphan cleanup, and destroy', () => {
    const pluginJava = read('android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java')
    expect(pluginJava).toContain('@ActivityCallback')
    expect(pluginJava).toContain('PickVisualMedia')
    expect(pluginJava).toContain('ImageOnly.INSTANCE')
    expect(pluginJava).toContain('ttsExecutor')
    expect(pluginJava).toContain('cleanupOrphanMedia')
    expect(pluginJava).toContain('handleOnDestroy')
    expect(pluginJava).toContain('mediaPickCardImage')
    expect(pluginJava).toContain('mediaRemoveCardImage')
    expect(pluginJava).toContain('ttsGetVoices')
    expect(pluginJava).toContain('ttsSpeak')
    expect(pluginJava).toContain('ttsStop')
  })

  it('MainActivity.java installs BridgeWebViewClient intercepting /__fateqviz_media__/', () => {
    const mainActivity = read('android/app/src/main/java/com/fateqviz/app/MainActivity.java')
    expect(mainActivity).toContain('BridgeWebViewClient')
    expect(mainActivity).toContain('setWebViewClient')
    expect(mainActivity).toContain('shouldInterceptRequest')
    expect(mainActivity).toContain('ANDROID_MEDIA_PREFIX')
    expect(mainActivity).toContain('FateqvizMedia.serveMediaRequest')
  })

  it('Stage A5 files contain zero em dashes and zero forbidden brand names', () => {
    const files = [
      'src/shared/media.ts',
      'src/shared/tts.ts',
      'src/shared/dbTypes.ts',
      'src/renderer/global.d.ts',
      'src/renderer/platform.ts',
      'src/android/nativePlugin.ts',
      'src/android/dbBridge.ts',
      'src/android/mediaBridge.ts',
      'src/android/ttsBridge.ts',
      'src/renderer/features/study/useTts.ts',
      'src/renderer/features/settings/SettingsPage.tsx',
      'android/app/src/main/AndroidManifest.xml',
      'android/app/src/main/java/com/fateqviz/app/FateqvizTts.java',
      'android/app/src/main/java/com/fateqviz/app/FateqvizMedia.java',
      'android/app/src/main/java/com/fateqviz/app/FateqvizDb.java',
      'android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java',
      'android/app/src/main/java/com/fateqviz/app/MainActivity.java',
      'tests/androidMediaTts.test.ts',
      'tests/platform.test.tsx'
    ]
    const forbidden = /\b(quizlet|cuphead|studio\s*mdhr|disney|fleischer|rubberhose)\b/i
    for (const rel of files) {
      const content = read(rel)
      expect(content, `${rel} em dash`).not.toContain('\u2014')
      if (rel !== 'tests/androidMediaTts.test.ts') {
        expect(content, `${rel} forbidden brand`).not.toMatch(forbidden)
      }
    }
  })
})
