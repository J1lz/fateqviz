import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')
const forbiddenBrand = 'quiz' + 'let'

describe('Stage A0: Capacitor scaffold and Android web build', () => {
  it('src/renderer/index.html has viewport-fit=cover meta tag and preserves strict offline CSP', () => {
    const html = read('src/renderer/index.html')
    expect(html).toContain(
      '<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />'
    )
    for (const directive of [
      "default-src 'none'",
      "script-src 'self'",
      "style-src 'self'",
      "font-src 'self'",
      "img-src 'self' data: fateqviz-media:",
      "connect-src 'none'",
      "base-uri 'none'",
      "form-action 'none'"
    ]) {
      expect(html, directive).toContain(directive)
    }
  })

  it('vite.android.config.ts builds src/renderer into out/android-web with assetsInlineLimit: 0', () => {
    const cfg = read('vite.android.config.ts')
    expect(cfg).toContain('@vitejs/plugin-react')
    expect(cfg).toContain('src/renderer')
    expect(cfg).toContain('out/android-web')
    expect(cfg).toContain('publicDir: false')
    expect(cfg).toContain("base: './'")
    expect(cfg).toContain('emptyOutDir: true')
    expect(cfg).toContain('assetsInlineLimit: 0')
  })

  it('capacitor.config.ts defines com.fateqviz.app, Fateqviz, out/android-web, and no external URLs', () => {
    const cfg = read('capacitor.config.ts')
    expect(cfg).toContain("appId: 'com.fateqviz.app'")
    expect(cfg).toContain("appName: 'Fateqviz'")
    expect(cfg).toContain("webDir: 'out/android-web'")
    expect(cfg).not.toMatch(/https?:\/\//i)
    expect(cfg).not.toMatch(/\burl\s*:/i)
  })

  it('package.json pins exact versions for all four @capacitor/* packages and defines android scripts', () => {
    const pkg = JSON.parse(read('package.json')) as {
      name: string
      productName: string
      version: string
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
      scripts?: Record<string, string>
    }
    expect(pkg.name).toBe('fateqviz')
    expect(pkg.productName).toBe('Fateqviz')
    expect(pkg.version).toBe('1.0.0')
    expect(pkg.dependencies?.['@capacitor/cli']).toBeUndefined()

    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies }
    const majors = new Set<string>()
    for (const name of ['@capacitor/core', '@capacitor/cli', '@capacitor/android', '@capacitor/app']) {
      const ver = allDeps[name]
      expect(ver, name).toMatch(/^\d+\.\d+\.\d+$/)
      majors.add(ver.split('.')[0])
    }
    expect(majors.size).toBe(1)

    expect(pkg.scripts?.['android:build']).toBe('vite build --config vite.android.config.ts')
    expect(pkg.scripts?.['android:sync']).toBe('npm run android:build && cap sync android')
  })

  it('electron-builder.yml excludes out/android-web/** and android/**', () => {
    const yml = read('electron-builder.yml')
    expect(yml).toContain('"!out/android-web/**"')
    expect(yml).toContain('"!android/**"')
  })

  it('Android Gradle scaffold sets minSdk 26, targetSdk 35, applicationId com.fateqviz.app, versionName 1.0.0, and includes capacitor-app', () => {
    expect(existsSync(resolve(root, 'android/variables.gradle'))).toBe(true)
    expect(existsSync(resolve(root, 'android/app/build.gradle'))).toBe(true)
    expect(existsSync(resolve(root, 'android/capacitor.settings.gradle'))).toBe(true)

    const vars = read('android/variables.gradle')
    expect(vars).toMatch(/minSdkVersion\s*=\s*26\b/)
    expect(vars).toMatch(/targetSdkVersion\s*=\s*35\b/)

    const appGradle = read('android/app/build.gradle')
    expect(appGradle).toContain('applicationId "com.fateqviz.app"')
    expect(appGradle).toMatch(/\bversionCode\s+1\b/)
    expect(appGradle).toContain('versionName "1.0.0"')

    const capSettings = read('android/capacitor.settings.gradle')
    expect(capSettings).toContain("include ':capacitor-android'")
    expect(capSettings).toContain("include ':capacitor-app'")
  })

  it('docs/LICENSES.md and THIRD-PARTY-NOTICES.md cover Capacitor packages, and authored A0 files are clean', () => {
    const licenses = read('docs/LICENSES.md')
    for (const pkg of ['@capacitor/core', '@capacitor/cli', '@capacitor/android', '@capacitor/app']) {
      expect(licenses, `LICENSES.md ${pkg}`).toContain(pkg)
    }

    const notices = read('THIRD-PARTY-NOTICES.md')
    for (const pkg of ['@capacitor/core', '@capacitor/android', '@capacitor/app']) {
      expect(notices, `THIRD-PARTY-NOTICES.md ${pkg}`).toContain(pkg)
    }
    expect(notices).not.toContain('## @capacitor/cli ')
    expect(notices).not.toContain('\r')

    const authoredFiles = [
      'vite.android.config.ts',
      'capacitor.config.ts',
      'src/renderer/index.html',
      'electron-builder.yml',
      'scripts/notices.mjs',
      'docs/LICENSES.md',
      'tests/androidScaffold.test.ts'
    ]
    for (const rel of authoredFiles) {
      const content = read(rel)
      expect(content, `${rel} em dash`).not.toContain('\u2014')
      expect(content.toLowerCase(), `${rel} forbidden brand`).not.toContain(forbiddenBrand)
    }
  })
})
