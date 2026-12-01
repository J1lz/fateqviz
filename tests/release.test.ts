import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')
const forbiddenBrand = 'quiz' + 'let'

describe('Stage 16 release configuration and metadata', () => {
  it('package.json has 1.0.0, author, exact electron-builder devDependency, and release scripts', () => {
    const pkg = JSON.parse(read('package.json')) as {
      version: string
      author?: string
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
      scripts?: Record<string, string>
    }
    expect(pkg.version).toBe('1.0.0')
    expect(typeof pkg.author).toBe('string')
    expect(pkg.author?.trim().length).toBeGreaterThan(0)
    expect(pkg.dependencies?.['electron-builder']).toBeUndefined()
    expect(pkg.devDependencies?.['electron-builder']).toMatch(/^\d+\.\d+\.\d+$/)
    for (const script of ['icon', 'pack', 'dist', 'smoke:packaged']) {
      expect(pkg.scripts?.[script], `scripts.${script}`).toBeTruthy()
    }
  })

  it('assets/icon.ico exists and contains valid PNG frames for 16, 32, 48, 64, 128, and 256 px', () => {
    const icoPath = resolve(root, 'assets/icon.ico')
    expect(existsSync(icoPath)).toBe(true)
    const buf = readFileSync(icoPath)
    expect(buf.readUInt16LE(0)).toBe(0)
    expect(buf.readUInt16LE(2)).toBe(1)
    const count = buf.readUInt16LE(4)
    expect(count).toBe(6)

    const expectedSizes = [16, 32, 48, 64, 128, 256]
    const foundSizes: number[] = []
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

    for (let i = 0; i < count; i++) {
      const base = 6 + i * 16
      const wByte = buf.readUInt8(base)
      const hByte = buf.readUInt8(base + 1)
      const w = wByte === 0 ? 256 : wByte
      const h = hByte === 0 ? 256 : hByte
      expect(w).toBe(h)
      const bytesInRes = buf.readUInt32LE(base + 8)
      const offset = buf.readUInt32LE(base + 12)
      expect(offset + bytesInRes).toBeLessThanOrEqual(buf.length)
      const slice = buf.subarray(offset, offset + bytesInRes)
      expect(slice.subarray(0, 8).equals(pngSig)).toBe(true)
      expect(slice.readUInt32BE(16)).toBe(w)
      expect(slice.readUInt32BE(20)).toBe(h)
      foundSizes.push(w)
    }

    expect(foundSizes).toEqual(expectedSizes)
  })

  it('has exactly one master icon source (assets/icon-source.png or assets/icon-source.jpg)', () => {
    const hasPng = existsSync(resolve(root, 'assets/icon-source.png'))
    const hasJpg = existsSync(resolve(root, 'assets/icon-source.jpg'))
    expect(hasPng !== hasJpg, 'Expected exactly one of assets/icon-source.png or assets/icon-source.jpg').toBe(true)
  })

  it('assets/icon-256.png and assets/icon-64.png are valid PNGs matching frames in assets/icon.ico', () => {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const ico = readFileSync(resolve(root, 'assets/icon.ico'))
    const count = ico.readUInt16LE(4)
    const framesBySize = new Map<number, Buffer>()

    for (let i = 0; i < count; i++) {
      const base = 6 + i * 16
      const wByte = ico.readUInt8(base)
      const size = wByte === 0 ? 256 : wByte
      const bytesInRes = ico.readUInt32LE(base + 8)
      const offset = ico.readUInt32LE(base + 12)
      framesBySize.set(size, ico.subarray(offset, offset + bytesInRes))
    }

    for (const [rel, size] of [
      ['assets/icon-256.png', 256],
      ['assets/icon-64.png', 64]
    ] as const) {
      const pngPath = resolve(root, rel)
      expect(existsSync(pngPath), rel).toBe(true)
      const png = readFileSync(pngPath)
      expect(png.subarray(0, 8).equals(pngSig), `${rel} signature`).toBe(true)
      expect(png.readUInt32BE(16), `${rel} width`).toBe(size)
      expect(png.readUInt32BE(20), `${rel} height`).toBe(size)
      const icoFrame = framesBySize.get(size)
      expect(icoFrame, `ico frame ${size}`).toBeDefined()
      expect(png.equals(icoFrame!), `${rel} matches icon.ico ${size}px frame`).toBe(true)
    }
  })

  it('electron-builder.yml enforces per-user NSIS, unpacked better-sqlite3, no rebuild, and required legal files', () => {
    const yml = read('electron-builder.yml')
    for (const token of [
      'appId: com.fateqviz.app',
      'productName: Fateqviz',
      'asar: true',
      'better-sqlite3',
      'npmRebuild: false',
      'oneClick: false',
      'perMachine: false',
      'allowElevation: false',
      'deleteAppDataOnUninstall: false',
      'icon: assets/icon.ico',
      'installerIcon: assets/icon.ico',
      'uninstallerIcon: assets/icon.ico',
      'installerHeaderIcon: assets/icon.ico',
      'include: build/installer.nsh',
      'THIRD-PARTY-NOTICES.md',
      'LICENSE',
      'artifactName:'
    ]) {
      expect(yml, token).toContain(token)
    }
    expect(yml).not.toContain('\u2014')
    expect(yml.toLowerCase()).not.toContain(forbiddenBrand)
  })

  it('build/installer.nsh prompts safely on interactive uninstall and respects silent mode', () => {
    const nsh = read('build/installer.nsh')
    for (const token of ['customUnInstall', 'IfSilent', 'MessageBox', 'MB_YESNO', 'MB_DEFBUTTON2', '$APPDATA\\Fateqviz']) {
      expect(nsh, token).toContain(token)
    }
    expect(nsh).not.toContain('\u2014')
    expect(nsh.toLowerCase()).not.toContain(forbiddenBrand)
  })

  it('README.md and CHANGELOG.md reflect 1.0.0 with SmartScreen note, data path, notices, and clean prose', () => {
    const readme = read('README.md')
    const changelog = read('CHANGELOG.md')
    const staleSvgIconClaim = /(?:icon\.ico[\s\S]{0,120}logo\.svg|logo\.svg[\s\S]{0,120}icon\.ico)/i

    expect(readme).toContain('1.0.0')
    expect(readme).toContain('SmartScreen')
    expect(readme).toContain('%APPDATA%\\Fateqviz')
    expect(readme).toContain('THIRD-PARTY-NOTICES.md')
    expect(readme).toContain('assets/icon-source.png')
    expect(readme).toContain('assets/icon-256.png')
    expect(readme).toContain('assets/icon-64.png')
    expect(readme).not.toMatch(staleSvgIconClaim)
    expect(readme).not.toContain('Current stage: 3')
    expect(readme).not.toContain('\u2014')
    expect(readme.toLowerCase()).not.toContain(forbiddenBrand)

    expect(changelog).toContain('1.0.0')
    expect(changelog).toContain('0.2.0')
    expect(changelog).toContain('0.1.0')
    expect(changelog).toContain('%APPDATA%\\Fateqviz')
    expect(changelog).toContain('THIRD-PARTY-NOTICES.md')
    expect(changelog).toContain('assets/icon-source.png')
    expect(changelog).toContain('assets/icon-256.png')
    expect(changelog).toContain('assets/icon-64.png')
    expect(changelog).not.toMatch(staleSvgIconClaim)
    expect(changelog).not.toContain('\u2014')
    expect(changelog.toLowerCase()).not.toContain(forbiddenBrand)
  })

  it('README.md relative image references exist on disk and never reference ref-variant-a', () => {
    const readme = read('README.md')
    expect(readme.toLowerCase()).not.toContain('ref-variant-a')

    const mdImages = [...readme.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => m[1])
    const htmlImages = [...readme.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)].map((m) => m[1])
    const relativeImages = [...mdImages, ...htmlImages].filter((src) => !/^(?:https?:|data:)/i.test(src))

    expect(relativeImages.length).toBeGreaterThanOrEqual(5)
    expect(relativeImages).toContain('assets/icon-256.png')
    expect(relativeImages.filter((src) => src.startsWith('docs/design/screens/')).length).toBeGreaterThanOrEqual(4)

    for (const src of relativeImages) {
      expect(src.toLowerCase(), src).not.toContain('ref-variant-a')
      expect(src, `image path ${src}`).toMatch(/^(?:assets|docs\/design\/screens)\//)
      expect(existsSync(resolve(root, src)), `missing image ${src}`).toBe(true)
    }

    const relativeLinks = [...readme.matchAll(/(?<!!)\[[^\]]+\]\(([^)\s]+)\)/g)]
      .map((m) => m[1])
      .filter((href) => !/^(?:https?:|mailto:|#)/i.test(href))
    expect(relativeLinks.length).toBeGreaterThan(0)
    for (const href of relativeLinks) {
      const clean = href.split('#')[0]
      expect(clean.toLowerCase(), href).not.toContain('ref-variant-a')
      expect(existsSync(resolve(root, clean)), `missing linked file ${clean}`).toBe(true)
    }
  })
})
