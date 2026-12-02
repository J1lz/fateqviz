import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Capacitor } from '@capacitor/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FateqvizApi } from '../src/renderer/global'
import { getInitialTheme, initPlatform, syncSystemTheme } from '../src/renderer/platform'

const root = resolve(__dirname, '..')
const resRoot = resolve(root, 'android/app/src/main/res')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const forbiddenBrand = 'quiz' + 'let'

function walkFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    return statSync(full).isDirectory() ? walkFiles(full) : [full]
  })
}

function assertValidSquarePng(relFromRes: string, expectedSize: number): void {
  const fullPath = resolve(resRoot, relFromRes)
  expect(existsSync(fullPath), `${relFromRes} exists`).toBe(true)
  const buf = readFileSync(fullPath)
  expect(buf.length, `${relFromRes} non-trivial size`).toBeGreaterThan(500)
  expect(buf.subarray(0, 8).equals(PNG_SIG), `${relFromRes} PNG signature`).toBe(true)
  const width = buf.readUInt32BE(16)
  const height = buf.readUInt32BE(20)
  expect(width, `${relFromRes} width`).toBe(expectedSize)
  expect(height, `${relFromRes} height`).toBe(expectedSize)
}

describe('Stage A7: Generated Android icons and splash assets', () => {
  const legacyDensities: [string, number][] = [
    ['mdpi', 48],
    ['hdpi', 72],
    ['xhdpi', 96],
    ['xxhdpi', 144],
    ['xxxhdpi', 192]
  ]

  const adaptiveDensities: [string, number][] = [
    ['mdpi', 108],
    ['hdpi', 162],
    ['xhdpi', 216],
    ['xxhdpi', 324],
    ['xxxhdpi', 432]
  ]

  it('generates valid legacy, round, and adaptive foreground PNGs across all five densities', () => {
    for (const [density, size] of legacyDensities) {
      assertValidSquarePng(`mipmap-${density}/ic_launcher.png`, size)
      assertValidSquarePng(`mipmap-${density}/ic_launcher_round.png`, size)
    }
    for (const [density, size] of adaptiveDensities) {
      assertValidSquarePng(`mipmap-${density}/ic_launcher_foreground.png`, size)
    }
  })

  it('generates a valid 576x576 splash logo PNG', () => {
    assertValidSquarePng('drawable-xxxhdpi/ic_splash_logo.png', 576)
  })

  it('removes all legacy Capacitor splash.png assets and unused default launcher vectors', () => {
    const allResFiles = walkFiles(resRoot).map((f) => f.slice(resRoot.length + 1).replace(/\\/g, '/'))
    const legacySplashes = allResFiles.filter((rel) => /(^|\/)splash\.png$/i.test(rel))
    expect(legacySplashes).toEqual([])
    expect(allResFiles).not.toContain('drawable/ic_launcher_background.xml')
    expect(allResFiles).not.toContain('drawable-v24/ic_launcher_foreground.xml')
  })

  it('configures Android colors, adaptive icons, splash layer-list, and Theme.SplashScreen matching tokens.css', () => {
    const tokens = read('src/renderer/styles/tokens.css')
    expect(tokens).toContain('--color-bg: #D8C29A;')
    expect(tokens).toContain('--color-paper: #F5EAD0;')
    expect(tokens).toContain('--color-bg: #17120E;')
    expect(tokens).toContain('--color-paper: #241C16;')

    const lightColors = read('android/app/src/main/res/values/colors.xml')
    expect(lightColors).toContain('<color name="fateqviz_bg">#D8C29A</color>')
    expect(lightColors).toContain('<color name="fateqviz_paper">#F5EAD0</color>')
    expect(lightColors).toContain('<color name="fateqviz_ink">#2B1F17</color>')
    expect(lightColors).toContain('<color name="fateqviz_accent">#1E6B73</color>')

    const darkColors = read('android/app/src/main/res/values-night/colors.xml')
    expect(darkColors).toContain('<color name="fateqviz_bg">#17120E</color>')
    expect(darkColors).toContain('<color name="fateqviz_paper">#241C16</color>')
    expect(darkColors).toContain('<color name="fateqviz_ink">#F2E6CE</color>')
    expect(darkColors).toContain('<color name="fateqviz_accent">#53B8C2</color>')

    const bgXml = read('android/app/src/main/res/values/ic_launcher_background.xml')
    const bgMatch = bgXml.match(/<color name="ic_launcher_background">(#[0-9A-Fa-f]{6})<\/color>/)
    expect(bgMatch).not.toBeNull()
    expect(bgMatch![1].toUpperCase()).not.toBe('#FFFFFF')

    for (const rel of [
      'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml'
    ]) {
      const xml = read(rel)
      expect(xml, rel).toContain('@color/ic_launcher_background')
      expect(xml, rel).toContain('@mipmap/ic_launcher_foreground')
    }

    const splashXml = read('android/app/src/main/res/drawable/splash.xml')
    expect(splashXml).toContain('<layer-list')
    expect(splashXml).toContain('@color/fateqviz_bg')
    expect(splashXml).toContain('@drawable/ic_splash_logo')

    const stylesXml = read('android/app/src/main/res/values/styles.xml')
    expect(stylesXml).toContain('parent="Theme.AppCompat.DayNight.NoActionBar"')
    expect(stylesXml).toContain('<item name="android:windowBackground">@color/fateqviz_bg</item>')
    expect(stylesXml).toContain('<item name="android:statusBarColor">@android:color/transparent</item>')
    expect(stylesXml).toContain('<item name="android:navigationBarColor">@android:color/transparent</item>')
    expect(stylesXml).toContain('name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen"')
    expect(stylesXml).toContain('<item name="windowSplashScreenBackground">@color/fateqviz_bg</item>')
    expect(stylesXml).toContain('<item name="windowSplashScreenAnimatedIcon">@drawable/ic_splash_logo</item>')
    expect(stylesXml).toContain('<item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>')
    expect(stylesXml).toContain('<item name="android:windowBackground">@drawable/splash</item>')
  })
})

describe('Stage A7: getInitialTheme and syncSystemTheme', () => {
  const origWindow = (globalThis as { window?: unknown }).window
  const origDocument = (globalThis as { document?: unknown }).document

  function installEnv(opts?: {
    platform?: 'desktop' | 'android'
    storage?: Record<string, string>
    throwStorage?: boolean
    prefersDark?: boolean
    throwMatchMedia?: boolean
  }) {
    const store = new Map<string, string>(Object.entries(opts?.storage ?? {}))
    const localStorage = {
      getItem: vi.fn((k: string) => {
        if (opts?.throwStorage) throw new Error('storage blocked')
        return store.has(k) ? store.get(k)! : null
      }),
      setItem: vi.fn((k: string, v: string) => {
        if (opts?.throwStorage) throw new Error('storage blocked')
        store.set(k, v)
      })
    }
    const matchMedia = vi.fn((query: string) => {
      if (opts?.throwMatchMedia) throw new Error('matchMedia unavailable')
      return { matches: query.includes('dark') && Boolean(opts?.prefersDark) }
    })
    const fakeWindow: {
      fateqviz?: Partial<FateqvizApi>
      localStorage: typeof localStorage
      matchMedia: typeof matchMedia
    } = {
      localStorage,
      matchMedia
    }
    if (opts?.platform) {
      fakeWindow.fateqviz = { platform: opts.platform }
    }
    const fakeDocument = { documentElement: { dataset: {} as Record<string, string> } }
    Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true, writable: true })
    Object.defineProperty(globalThis, 'document', { value: fakeDocument, configurable: true, writable: true })
    return { fakeWindow, fakeDocument, store, localStorage, matchMedia }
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

  it('always returns light on desktop and syncSystemTheme is a no-op on desktop', async () => {
    const { fakeDocument, localStorage } = installEnv({
      platform: 'desktop',
      storage: { 'fateqviz:theme': 'dark' },
      prefersDark: true
    })
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false)
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web')

    expect(getInitialTheme()).toBe('light')
    expect(initPlatform()).toBe('desktop')
    expect(fakeDocument.documentElement.dataset.theme).toBeUndefined()

    const setSystemTheme = vi.fn().mockResolvedValue({ ok: true, data: true })
    await syncSystemTheme('dark', { setSystemTheme })
    expect(setSystemTheme).not.toHaveBeenCalled()
    expect(localStorage.setItem).not.toHaveBeenCalled()
  })

  it('reads cached theme on Android, falls back to matchMedia, and applies theme during initPlatform', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')

    // Cached dark wins even when system prefers light
    const env1 = installEnv({ storage: { 'fateqviz:theme': 'dark' }, prefersDark: false })
    expect(getInitialTheme()).toBe('dark')
    expect(initPlatform()).toBe('android')
    expect(env1.fakeDocument.documentElement.dataset.theme).toBe('dark')

    // Cached light wins even when system prefers dark
    const env2 = installEnv({ storage: { 'fateqviz:theme': 'light' }, prefersDark: true })
    expect(getInitialTheme()).toBe('light')
    expect(initPlatform()).toBe('android')
    expect(env2.fakeDocument.documentElement.dataset.theme).toBe('light')

    // Invalid cache falls back to matchMedia dark
    const env3 = installEnv({ storage: { 'fateqviz:theme': 'sepia' }, prefersDark: true })
    expect(getInitialTheme()).toBe('dark')
    expect(initPlatform()).toBe('android')
    expect(env3.fakeDocument.documentElement.dataset.theme).toBe('dark')

    // Throwing localStorage still falls back cleanly to matchMedia
    installEnv({ throwStorage: true, prefersDark: true })
    expect(getInitialTheme()).toBe('dark')

    // Throwing both falls back cleanly to light
    installEnv({ throwStorage: true, throwMatchMedia: true })
    expect(getInitialTheme()).toBe('light')
  })

  it('syncSystemTheme validates input, caches in localStorage, calls native transport, and swallows errors on Android', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')

    const { store } = installEnv({ platform: 'android' })
    const setSystemTheme = vi.fn().mockResolvedValue({ ok: true, data: true })

    await syncSystemTheme('dark', { setSystemTheme })
    expect(store.get('fateqviz:theme')).toBe('dark')
    expect(setSystemTheme).toHaveBeenCalledWith({ theme: 'dark' })

    await syncSystemTheme('light', { setSystemTheme })
    expect(store.get('fateqviz:theme')).toBe('light')
    expect(setSystemTheme).toHaveBeenCalledWith({ theme: 'light' })

    // Invalid theme is ignored
    setSystemTheme.mockClear()
    await syncSystemTheme('invalid' as 'light', { setSystemTheme })
    expect(setSystemTheme).not.toHaveBeenCalled()
    expect(store.get('fateqviz:theme')).toBe('light')

    // Rejected native call never throws
    const rejectingTransport = { setSystemTheme: vi.fn().mockRejectedValue(new Error('bridge down')) }
    await expect(syncSystemTheme('dark', rejectingTransport)).resolves.toBeUndefined()
    expect(store.get('fateqviz:theme')).toBe('dark')

    // Throwing localStorage still calls native transport without throwing
    installEnv({ platform: 'android', throwStorage: true })
    const throwingTransport = {
      setSystemTheme: vi.fn(() => {
        throw new Error('sync boom')
      })
    }
    await expect(syncSystemTheme('dark', throwingTransport)).resolves.toBeUndefined()
    expect(throwingTransport.setSystemTheme).toHaveBeenCalledWith({ theme: 'dark' })
  })
})

describe('Stage A7: Native contracts, manifest permissions, and hygiene', () => {
  it('MainActivity.java installs splash screen, configures EdgeToEdge, syncs system bars and WebView background, and preserves media serving', () => {
    const java = read('android/app/src/main/java/com/fateqviz/app/MainActivity.java')
    for (const token of [
      'SplashScreen.installSplashScreen(this)',
      'registerPlugin(FateqvizPlugin.class)',
      'EdgeToEdge.enable(',
      'SystemBarStyle',
      'WindowCompat.getInsetsController(',
      'WindowInsetsControllerCompat',
      'setAppearanceLightStatusBars(',
      'setAppearanceLightNavigationBars(',
      'setBackgroundColor(',
      'fateqviz_ui',
      '0xFFD8C29A',
      '0xFF17120E',
      'FateqvizMedia.ANDROID_MEDIA_PREFIX',
      'FateqvizMedia.serveMediaRequest('
    ]) {
      expect(java, token).toContain(token)
    }
    // SplashScreen.installSplashScreen must run before super.onCreate
    expect(java.indexOf('SplashScreen.installSplashScreen(this)')).toBeLessThan(
      java.indexOf('super.onCreate(savedInstanceState)')
    )
  })

  it('FateqvizPlugin.java exposes validated setSystemTheme syncing SharedPreferences and MainActivity.applySystemTheme', () => {
    const java = read('android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java')
    expect(java).toContain('public void setSystemTheme(PluginCall call)')
    expect(java).toContain('Invalid theme')
    expect(java).toContain('MainActivity.UI_PREFS_NAME')
    expect(java).toContain('MainActivity.applySystemTheme(')
  })

  it('package.json defines android:icons script and AndroidManifest.xml stays strictly offline with zero storage permissions', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts?: Record<string, string> }
    expect(pkg.scripts?.['android:icons']).toBe('node scripts/make-android-icons.mjs')

    const manifest = read('android/app/src/main/AndroidManifest.xml')
    for (const forbiddenPerm of [
      'android.permission.INTERNET',
      'READ_EXTERNAL_STORAGE',
      'WRITE_EXTERNAL_STORAGE',
      'READ_MEDIA_IMAGES'
    ]) {
      expect(manifest, forbiddenPerm).not.toContain(forbiddenPerm)
    }
  })

  it('Stage A7 files contain zero em dashes and zero forbidden brand names', () => {
    const files = [
      'scripts/make-android-icons.mjs',
      'android/app/src/main/res/values/colors.xml',
      'android/app/src/main/res/values-night/colors.xml',
      'android/app/src/main/res/values/ic_launcher_background.xml',
      'android/app/src/main/res/values/styles.xml',
      'android/app/src/main/res/drawable/splash.xml',
      'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
      'android/app/src/main/java/com/fateqviz/app/MainActivity.java',
      'android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java',
      'src/android/nativePlugin.ts',
      'src/renderer/platform.ts',
      'src/renderer/App.tsx',
      'tests/androidIconsSplash.test.ts'
    ]
    for (const rel of files) {
      const text = read(rel)
      expect(text, `${rel} em dash`).not.toContain('\u2014')
      expect(text.toLowerCase(), `${rel} forbidden brand`).not.toContain(forbiddenBrand)
    }
  })
})
