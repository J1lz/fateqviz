import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')
const forbiddenBrand = 'quiz' + 'let'

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'out', '.gradle', 'build', '.idea'])

function findRepoFiles(dir: string, predicate: (rel: string) => boolean, relBase = ''): string[] {
  const hits: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const rel = relBase ? `${relBase}/${entry}` : entry
    const st = statSync(full)
    if (st.isDirectory()) {
      if (SKIP_DIRS.has(entry)) continue
      hits.push(...findRepoFiles(full, predicate, rel))
    } else if (predicate(rel)) {
      hits.push(rel)
    }
  }
  return hits
}

describe('Stage A8: Android release signing, ProGuard, notices, and docs', () => {
  it('gitignore rules exclude keystores and keystore.properties, example exists, and no secrets exist in repo', () => {
    const rootIgnore = read('.gitignore')
    for (const pattern of ['android/keystore.properties', 'keystore.properties', '*.keystore', '*.jks']) {
      expect(rootIgnore, `.gitignore ${pattern}`).toMatch(new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm'))
    }

    const androidIgnore = read('android/.gitignore')
    for (const pattern of ['keystore.properties', '*.keystore', '*.jks']) {
      expect(androidIgnore, `android/.gitignore ${pattern}`).toMatch(
        new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm')
      )
    }

    const examplePath = resolve(root, 'android/keystore.properties.example')
    expect(existsSync(examplePath)).toBe(true)
    const example = read('android/keystore.properties.example')
    for (const key of ['storeFile=', 'storePassword=', 'keyAlias=', 'keyPassword=']) {
      expect(example, key).toContain(key)
    }
    expect(example.toLowerCase()).toContain('outside')
    expect(example).toContain('CHANGE_ME')

    expect(existsSync(resolve(root, 'android/keystore.properties'))).toBe(false)
    expect(existsSync(resolve(root, 'keystore.properties'))).toBe(false)

    const forbiddenSecrets = findRepoFiles(
      root,
      (rel) => /\.(keystore|jks)$/i.test(rel) || /(^|\/)keystore\.properties$/i.test(rel)
    )
    expect(forbiddenSecrets).toEqual([])
  })

  it('android/app/build.gradle configures release signing via env vars and keystore.properties, minifyEnabled true, and version parity', () => {
    const pkg = JSON.parse(read('package.json')) as { version: string }
    const gradle = read('android/app/build.gradle')

    for (const token of [
      'FATEQVIZ_KEYSTORE_FILE',
      'FATEQVIZ_KEYSTORE_PASSWORD',
      'FATEQVIZ_KEY_ALIAS',
      'FATEQVIZ_KEY_PASSWORD',
      "rootProject.file('keystore.properties')",
      'signingConfigs',
      'signingConfig signingConfigs.release',
      'minifyEnabled true',
      `versionName "${pkg.version}"`
    ]) {
      expect(gradle, token).toContain(token)
    }
  })

  it('android/app/proguard-rules.pro preserves annotations, MainActivity, FateqvizPlugin, @PluginMethod, and private @ActivityCallback methods', () => {
    const rules = read('android/app/proguard-rules.pro')
    for (const token of [
      '-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod',
      '-keep @interface com.getcapacitor.annotation.**',
      '-keep @interface com.getcapacitor.PluginMethod',
      '@com.getcapacitor.annotation.CapacitorPlugin',
      '-keep class com.fateqviz.app.MainActivity',
      '-keep class com.fateqviz.app.FateqvizPlugin',
      '@com.getcapacitor.PluginMethod',
      '@com.getcapacitor.annotation.ActivityCallback private <methods>;'
    ]) {
      expect(rules, token).toContain(token)
    }
  })

  it('package.json defines android:release and build script fails fast without leaking secrets when signing config is missing', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts?: Record<string, string> }
    expect(pkg.scripts?.['android:release']).toBe('node scripts/build-android-release.mjs')
    expect(existsSync(resolve(root, 'scripts/build-android-release.mjs'))).toBe(true)

    const cleanEnv: NodeJS.ProcessEnv = { ...process.env }
    delete cleanEnv.FATEQVIZ_KEYSTORE_FILE
    delete cleanEnv.FATEQVIZ_KEYSTORE_PASSWORD
    delete cleanEnv.FATEQVIZ_KEY_ALIAS
    delete cleanEnv.FATEQVIZ_KEY_PASSWORD

    const missingRun = spawnSync(process.execPath, [resolve(root, 'scripts/build-android-release.mjs')], {
      cwd: root,
      env: cleanEnv,
      encoding: 'utf8',
      timeout: 10000
    })
    expect(missingRun.status).not.toBe(0)
    const missingOutput = `${missingRun.stdout ?? ''}\n${missingRun.stderr ?? ''}`
    expect(missingOutput).toContain('FATEQVIZ_KEYSTORE_FILE')
    expect(missingOutput).toContain('keystore.properties')

    const dummySecret = 'SECRET_SHOULD_NEVER_PRINT_847291'
    const partialEnv: NodeJS.ProcessEnv = {
      ...cleanEnv,
      FATEQVIZ_KEYSTORE_PASSWORD: dummySecret
    }
    const partialRun = spawnSync(process.execPath, [resolve(root, 'scripts/build-android-release.mjs')], {
      cwd: root,
      env: partialEnv,
      encoding: 'utf8',
      timeout: 10000
    })
    expect(partialRun.status).not.toBe(0)
    const partialOutput = `${partialRun.stdout ?? ''}\n${partialRun.stderr ?? ''}`
    expect(partialOutput).toContain('Incomplete signing environment variables')
    expect(partialOutput).not.toContain(dummySecret)
  })

  it('docs/LICENSES.md and THIRD-PARTY-NOTICES.md document AndroidX Apache-2.0 and Capacitor runtime packages', () => {
    const licenses = read('docs/LICENSES.md')
    const notices = read('THIRD-PARTY-NOTICES.md')

    for (const token of [
      'Apache-2.0',
      'androidx.appcompat',
      'androidx.coordinatorlayout',
      'androidx.core:core-splashscreen',
      'androidx.activity',
      'androidx.fragment',
      'androidx.webkit',
      '@capacitor/core',
      '@capacitor/android',
      '@capacitor/app'
    ]) {
      expect(licenses, `LICENSES.md ${token}`).toContain(token)
      expect(notices, `THIRD-PARTY-NOTICES.md ${token}`).toContain(token)
    }
    expect(notices).toContain('## AndroidX and Android SDK (manual section)')
    expect(notices).not.toContain('\r')
  })

  it('README.md and CHANGELOG.md document Fateqviz-1.0.0-android.apk, Android 8.0+, offline guarantee without INTERNET, and android:release', () => {
    const readme = read('README.md')
    const changelog = read('CHANGELOG.md')

    for (const token of [
      'Fateqviz-1.0.0-android.apk',
      'Android 8.0+',
      'android.permission.INTERNET',
      'android:release',
      'android:build',
      'android:sync',
      'android:icons'
    ]) {
      expect(readme, `README.md ${token}`).toContain(token)
    }

    for (const token of [
      'Fateqviz-1.0.0-android.apk',
      'Android 8.0+',
      'android.permission.INTERNET',
      'android:release'
    ]) {
      expect(changelog, `CHANGELOG.md ${token}`).toContain(token)
    }
  })

  it('Stage A8 authored and modified files contain zero em dashes and zero forbidden brand names', () => {
    const files = [
      '.gitignore',
      'android/.gitignore',
      'android/keystore.properties.example',
      'android/app/build.gradle',
      'android/app/proguard-rules.pro',
      'scripts/build-android-release.mjs',
      'scripts/notices.mjs',
      'docs/LICENSES.md',
      'THIRD-PARTY-NOTICES.md',
      'README.md',
      'CHANGELOG.md',
      'tests/androidRelease.test.ts'
    ]
    for (const rel of files) {
      const content = read(rel)
      expect(content, `${rel} em dash`).not.toContain('\u2014')
      expect(content.toLowerCase(), `${rel} forbidden brand`).not.toContain(forbiddenBrand)
    }
  })
})
