import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isAllowedRequestUrl } from '../src/main/security'

const root = resolve(__dirname, '..')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

describe('isAllowedRequestUrl', () => {
  it('allows local schemes in production without devUrl', () => {
    expect(isAllowedRequestUrl('file:///C:/app/index.html')).toBe(true)
    expect(isAllowedRequestUrl('data:image/png;base64,AAAA')).toBe(true)
    expect(isAllowedRequestUrl('blob:file:///1234-5678')).toBe(true)
    expect(isAllowedRequestUrl('fateqviz-media://card/img-0123456789abcdef01234567.png')).toBe(true)
  })

  it('blocks external network schemes, devtools, and malformed URLs in production', () => {
    const blocked = [
      'http://example.com',
      'https://example.com/api',
      'http://localhost:5173/',
      'ws://localhost:5173/',
      'wss://example.com/socket',
      'ftp://files.example.com/a.zip',
      'mailto:user@example.com',
      'devtools://devtools/bundled/inspector.html',
      'javascript:alert(1)',
      '',
      '   ',
      'not a url',
      '://broken'
    ]
    for (const url of blocked) {
      expect(isAllowedRequestUrl(url), url).toBe(false)
    }
  })

  it('allows exact dev server host, HMR websocket, and devtools only when devUrl is set', () => {
    const devUrl = 'http://localhost:5173'
    expect(isAllowedRequestUrl('http://localhost:5173/index.html', devUrl)).toBe(true)
    expect(isAllowedRequestUrl('ws://localhost:5173/', devUrl)).toBe(true)
    expect(isAllowedRequestUrl('devtools://devtools/bundled/inspector.html', devUrl)).toBe(true)

    expect(isAllowedRequestUrl('http://localhost:5174/index.html', devUrl)).toBe(false)
    expect(isAllowedRequestUrl('https://localhost:5173/index.html', devUrl)).toBe(false)
    expect(isAllowedRequestUrl('ftp://localhost:5173/file', devUrl)).toBe(false)
    expect(isAllowedRequestUrl('https://example.com/', devUrl)).toBe(false)
    expect(isAllowedRequestUrl('not-a-url', devUrl)).toBe(false)
    expect(isAllowedRequestUrl('http://localhost:5173/', 'not-a-dev-url')).toBe(false)
  })
})

describe('offline and Electron security audit', () => {
  it('renderer index.html keeps a strict offline CSP', () => {
    const html = readFileSync(resolve(root, 'src/renderer/index.html'), 'utf8')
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

  it('main index.ts enables sandbox, denies permissions, blocks navigation/popups/webviews, and uses isAllowedRequestUrl', () => {
    const main = readFileSync(resolve(root, 'src/main/index.ts'), 'utf8')
    for (const guard of [
      'contextIsolation: true',
      'nodeIntegration: false',
      'sandbox: true',
      'setWindowOpenHandler',
      'will-navigate',
      'will-attach-webview',
      'setPermissionRequestHandler',
      'setPermissionCheckHandler',
      'isAllowedRequestUrl'
    ]) {
      expect(main, guard).toContain(guard)
    }
  })

  it('no app source file (excluding smoke.ts) calls network APIs or embeds external HTTP(S) URLs', () => {
    const files = walk(resolve(root, 'src')).filter((f) => !f.replace(/\\/g, '/').endsWith('/src/main/smoke.ts'))
    expect(files.length).toBeGreaterThan(20)
    for (const file of files) {
      const raw = readFileSync(file, 'utf8')
      const cleaned = raw.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')
      expect(cleaned, `${file} fetch(`).not.toMatch(/\bfetch\s*\(/)
      expect(cleaned, `${file} XMLHttpRequest`).not.toMatch(/\bXMLHttpRequest\b/)
      expect(cleaned, `${file} WebSocket`).not.toMatch(/\bWebSocket\b/)
      expect(cleaned, `${file} EventSource`).not.toMatch(/\bEventSource\b/)
      expect(cleaned, `${file} sendBeacon`).not.toMatch(/navigator\.sendBeacon/)
      expect(cleaned, `${file} http(s) URL`).not.toMatch(/https?:\/\//i)
    }
  })

  it('package.json SemVer is 0.2.0 for Stage 15', () => {
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string }
    expect(pkg.version).toBe('0.2.0')
  })
})
