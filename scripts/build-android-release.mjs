// Builds and verifies a signed minified Android release APK at dist/Fateqviz-<version>-android.apk.
// Uses Node built-ins only. Never prints keystore passwords or secret values.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const androidDir = join(root, 'android')
const distDir = join(root, 'dist')
const isWin = process.platform === 'win32'

const SIGNING_ENV_KEYS = [
  'FATEQVIZ_KEYSTORE_FILE',
  'FATEQVIZ_KEYSTORE_PASSWORD',
  'FATEQVIZ_KEY_ALIAS',
  'FATEQVIZ_KEY_PASSWORD'
]

const FORBIDDEN_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.READ_MEDIA_IMAGES'
]

function fail(message) {
  console.error(`[android:release] ${message}`)
  process.exit(1)
}

function unescapeJavaProperty(raw) {
  let out = ''
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1]
      if (next === 'n') out += '\n'
      else if (next === 'r') out += '\r'
      else if (next === 't') out += '\t'
      else out += next
      i += 1
    } else {
      out += ch
    }
  }
  return out
}

function parsePropertiesFile(filePath) {
  const props = {}
  const content = readFileSync(filePath, 'utf8')
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('!')) continue
    const sepIdx = trimmed.search(/[=:]/)
    if (sepIdx <= 0) continue
    const key = trimmed.slice(0, sepIdx).trim()
    const value = unescapeJavaProperty(trimmed.slice(sepIdx + 1).trim())
    if (key) props[key] = value
  }
  return props
}

function printSigningSetupHelp() {
  console.error('')
  console.error('Configure release signing using either method (store the real keystore OUTSIDE this repo):')
  console.error('  1) Environment variables (take precedence):')
  console.error('     FATEQVIZ_KEYSTORE_FILE, FATEQVIZ_KEYSTORE_PASSWORD, FATEQVIZ_KEY_ALIAS, FATEQVIZ_KEY_PASSWORD')
  console.error('  2) Local gitignored file android/keystore.properties (copy android/keystore.properties.example):')
  console.error('     storeFile, storePassword, keyAlias, keyPassword')
  console.error('')
  console.error('Example keystore generation (store outside the repository):')
  console.error(
    '  keytool -genkeypair -v -storetype PKCS12 -keystore C:\\keys\\fateqviz-release.keystore -alias fateqviz -keyalg RSA -keysize 2048 -validity 10000'
  )
}

function resolveKeystorePropertiesPath() {
  const raw = process.env.FATEQVIZ_KEYSTORE_PROPERTIES_FILE?.trim() ?? ''
  if (!raw) {
    return {
      propsPath: join(androidDir, 'keystore.properties'),
      propsLabel: 'android/keystore.properties'
    }
  }
  const propsPath = isAbsolute(raw) ? raw : resolve(root, raw)
  return { propsPath, propsLabel: propsPath }
}

function validateSigningConfig() {
  const envValues = Object.fromEntries(SIGNING_ENV_KEYS.map((k) => [k, process.env[k] ?? '']))
  const anyEnvSet = SIGNING_ENV_KEYS.some((k) => envValues[k].length > 0)

  if (anyEnvSet) {
    const missing = SIGNING_ENV_KEYS.filter((k) => envValues[k].trim().length === 0)
    if (missing.length > 0) {
      console.error(`[android:release] Incomplete signing environment variables. Missing: ${missing.join(', ')}`)
      printSigningSetupHelp()
      process.exit(1)
    }
    const storeFileRaw = envValues.FATEQVIZ_KEYSTORE_FILE.trim()
    const storePath = isAbsolute(storeFileRaw) ? storeFileRaw : resolve(root, storeFileRaw)
    if (!existsSync(storePath) || !statSync(storePath).isFile()) {
      fail(`Keystore file from FATEQVIZ_KEYSTORE_FILE does not exist: ${storePath}`)
    }
    return {
      source: 'env',
      storePath,
      extraEnv: {
        FATEQVIZ_KEYSTORE_FILE: storePath
      }
    }
  }

  const { propsPath, propsLabel } = resolveKeystorePropertiesPath()
  if (!existsSync(propsPath) || !statSync(propsPath).isFile()) {
    console.error('[android:release] Missing Android release signing configuration.')
    printSigningSetupHelp()
    process.exit(1)
  }

  const props = parsePropertiesFile(propsPath)
  const requiredProps = ['storeFile', 'storePassword', 'keyAlias', 'keyPassword']
  const missingProps = requiredProps.filter((k) => !props[k] || props[k].trim().length === 0)
  if (missingProps.length > 0) {
    console.error(`[android:release] Incomplete ${propsLabel}. Missing keys: ${missingProps.join(', ')}`)
    printSigningSetupHelp()
    process.exit(1)
  }

  const storeFileRaw = props.storeFile.trim()
  const storePath = isAbsolute(storeFileRaw) ? storeFileRaw : resolve(androidDir, storeFileRaw)
  if (!existsSync(storePath) || !statSync(storePath).isFile()) {
    fail(`Keystore file from ${propsLabel} does not exist: ${storePath}`)
  }

  return {
    source: 'keystore.properties',
    storePath,
    extraEnv: {}
  }
}

function detectJavaHome() {
  const candidates = []
  if (process.env.JAVA_HOME && process.env.JAVA_HOME.trim()) {
    candidates.push(process.env.JAVA_HOME.trim())
  }
  if (isWin) {
    candidates.push('C:\\Program Files\\Android\\Android Studio\\jbr')
  }
  for (const dir of candidates) {
    if (existsSync(dir) && statSync(dir).isDirectory()) {
      return dir
    }
  }
  fail('Could not locate JAVA_HOME. Set JAVA_HOME or install Android Studio (JBR).')
}

function detectAndroidHome() {
  const candidates = []
  if (process.env.ANDROID_HOME && process.env.ANDROID_HOME.trim()) {
    candidates.push(process.env.ANDROID_HOME.trim())
  }
  if (process.env.ANDROID_SDK_ROOT && process.env.ANDROID_SDK_ROOT.trim()) {
    candidates.push(process.env.ANDROID_SDK_ROOT.trim())
  }
  if (isWin && process.env.LOCALAPPDATA) {
    candidates.push(join(process.env.LOCALAPPDATA, 'Android', 'Sdk'))
  }
  for (const dir of candidates) {
    if (existsSync(dir) && statSync(dir).isDirectory()) {
      return dir
    }
  }
  fail('Could not locate ANDROID_HOME. Set ANDROID_HOME / ANDROID_SDK_ROOT or install Android SDK.')
}

function compareVersionsDesc(a, b) {
  const pa = a.split(/[^0-9]+/).filter(Boolean).map(Number)
  const pb = b.split(/[^0-9]+/).filter(Boolean).map(Number)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i += 1) {
    const diff = (pb[i] ?? 0) - (pa[i] ?? 0)
    if (diff !== 0) return diff
  }
  return b.localeCompare(a)
}

function findNewestBuildTools(androidHome) {
  const btRoot = join(androidHome, 'build-tools')
  if (!existsSync(btRoot) || !statSync(btRoot).isDirectory()) {
    fail(`Android SDK build-tools directory not found: ${btRoot}`)
  }
  const apksignerName = isWin ? 'apksigner.bat' : 'apksigner'
  const aapt2Name = isWin ? 'aapt2.exe' : 'aapt2'
  const dirs = readdirSync(btRoot)
    .filter((entry) => {
      const full = join(btRoot, entry)
      return (
        statSync(full).isDirectory() &&
        existsSync(join(full, apksignerName)) &&
        existsSync(join(full, aapt2Name))
      )
    })
    .sort(compareVersionsDesc)

  if (dirs.length === 0) {
    fail(`No Android build-tools directory with ${apksignerName} and ${aapt2Name} found under ${btRoot}`)
  }

  const chosen = join(btRoot, dirs[0])
  return {
    version: dirs[0],
    dir: chosen,
    apksigner: join(chosen, apksignerName),
    aapt2: join(chosen, aapt2Name)
  }
}

function runChecked(command, args, options, label) {
  const res = spawnSync(command, args, options)
  if (res.error) {
    fail(`${label} failed to start: ${res.error.message}`)
  }
  if (res.status !== 0) {
    if (res.stdout) process.stdout.write(res.stdout)
    if (res.stderr) process.stderr.write(res.stderr)
    fail(`${label} exited with code ${res.status}`)
  }
  return res
}

function runBatch(batPath, args, options, label) {
  if (isWin) {
    return runChecked('cmd.exe', ['/d', '/c', batPath, ...args], options, label)
  }
  return runChecked(batPath, args, options, label)
}

function main() {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const version = typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : null
  if (!version) {
    fail('Could not read package.json version')
  }

  const signing = validateSigningConfig()
  const javaHome = detectJavaHome()
  const androidHome = detectAndroidHome()
  const buildTools = findNewestBuildTools(androidHome)

  console.log(`[android:release] Fateqviz ${version}`)
  console.log(`[android:release] Signing source: ${signing.source}`)
  console.log(`[android:release] JAVA_HOME: ${javaHome}`)
  console.log(`[android:release] ANDROID_HOME: ${androidHome}`)
  console.log(`[android:release] build-tools: ${buildTools.version}`)

  const buildEnv = {
    ...process.env,
    ...signing.extraEnv,
    JAVA_HOME: javaHome,
    ANDROID_HOME: androidHome,
    ANDROID_SDK_ROOT: androidHome
  }

  console.log('[android:release] Running npm run android:sync...')
  if (isWin) {
    runChecked('cmd.exe', ['/d', '/c', 'npm', 'run', 'android:sync'], { cwd: root, env: buildEnv, stdio: 'inherit' }, 'npm run android:sync')
  } else {
    runChecked('npm', ['run', 'android:sync'], { cwd: root, env: buildEnv, stdio: 'inherit' }, 'npm run android:sync')
  }

  console.log('[android:release] Running Gradle testDebugUnitTest assembleRelease --no-daemon...')
  const gradleCmd = isWin ? join(androidDir, 'gradlew.bat') : join(androidDir, 'gradlew')
  runBatch(
    gradleCmd,
    ['testDebugUnitTest', 'assembleRelease', '--no-daemon'],
    { cwd: androidDir, env: buildEnv, stdio: 'inherit' },
    'Gradle assembleRelease'
  )

  const builtApk = join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
  if (!existsSync(builtApk) || !statSync(builtApk).isFile() || statSync(builtApk).size === 0) {
    fail(`Expected release APK not found or empty: ${builtApk}`)
  }

  mkdirSync(distDir, { recursive: true })
  const outputApk = join(distDir, `Fateqviz-${version}-android.apk`)
  copyFileSync(builtApk, outputApk)

  console.log('[android:release] Verifying APK signature with apksigner...')
  const signRes = runBatch(
    buildTools.apksigner,
    ['verify', '--verbose', outputApk],
    { cwd: buildTools.dir, env: buildEnv, encoding: 'utf8' },
    'apksigner verify'
  )
  if (signRes.stdout) process.stdout.write(signRes.stdout)

  console.log('[android:release] Auditing APK permissions with aapt2...')
  const permRes = runChecked(
    buildTools.aapt2,
    ['dump', 'permissions', outputApk],
    { cwd: root, env: buildEnv, encoding: 'utf8' },
    'aapt2 dump permissions'
  )
  const permOut = permRes.stdout ?? ''
  if (permOut) process.stdout.write(permOut)
  for (const forbidden of FORBIDDEN_PERMISSIONS) {
    if (permOut.includes(forbidden)) {
      fail(`Forbidden permission found in release APK: ${forbidden}`)
    }
  }

  console.log('[android:release] Verifying APK badging with aapt2...')
  const badgingRes = runChecked(
    buildTools.aapt2,
    ['dump', 'badging', outputApk],
    { cwd: root, env: buildEnv, encoding: 'utf8' },
    'aapt2 dump badging'
  )
  const badgingOut = badgingRes.stdout ?? ''
  const expectedBadging = [
    [/package:\s*name='com\.fateqviz\.app'/, 'package name com.fateqviz.app'],
    [new RegExp(`\\bversionName='${version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`), `versionName ${version}`],
    [/(?:^|\r?\n)(?:minSdkVersion|sdkVersion):'26'(?:\r?\n|$)/, 'sdkVersion/minSdkVersion 26'],
    [/(?:^|\r?\n)targetSdkVersion:'35'(?:\r?\n|$)/, 'targetSdkVersion 35']
  ]
  for (const [pattern, desc] of expectedBadging) {
    if (!pattern.test(badgingOut)) {
      fail(`APK badging mismatch: missing ${desc}`)
    }
  }

  const apkBytes = readFileSync(outputApk)
  const sha256 = createHash('sha256').update(apkBytes).digest('hex').toUpperCase()

  console.log('')
  console.log(`[android:release] Verified release APK: ${outputApk}`)
  console.log(`[android:release] Size: ${apkBytes.length} bytes`)
  console.log(`[android:release] SHA-256: ${sha256}`)
}

main()
