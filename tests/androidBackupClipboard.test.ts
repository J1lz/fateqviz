import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_COPY_TEXT_LEN,
  createAndroidBackupApi,
  createAndroidCopyText,
  type AndroidBackupTransport,
  type AndroidClipboardTransport
} from '../src/android/backupBridge'
import { inspectBackupZip, type BackupDataV1 } from '../src/main/backup'
import { readZip } from '../src/main/zip'
import { ImportPage, getImportFileAccept } from '../src/renderer/features/import/ImportPage'
import { I18nProvider } from '../src/renderer/i18n'
import type { Card, DbApi, SetWithCount } from '../src/shared/dbTypes'
import { exportSetToCsv, exportSetToJson, safeExportFileName } from '../src/shared/exportSet'

const root = resolve(__dirname, '..')
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')

/**
 * Builds a PKZIP archive using the exact UTF-8 + Data Descriptor (flag 0x0808) layout
 * emitted by java.util.zip.ZipOutputStream for Deflate entries.
 */
function buildJavaStyleDataDescriptorZip(entries: readonly { name: string; data: Buffer }[]): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const crc = crc32(entry.data) >>> 0
    const deflated = deflateRawSync(entry.data)
    const flags = 0x0800 | 0x0008 // UTF-8 + Data Descriptor
    const method = 8 // Deflate

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(flags, 6)
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(0, 10)
    localHeader.writeUInt16LE(0, 12)
    // With Data Descriptor (0x0008), local header sizes and CRC are zero
    localHeader.writeUInt32LE(0, 14)
    localHeader.writeUInt32LE(0, 18)
    localHeader.writeUInt32LE(0, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28)

    const dataDescriptor = Buffer.alloc(16)
    dataDescriptor.writeUInt32LE(0x08074b50, 0)
    dataDescriptor.writeUInt32LE(crc, 4)
    dataDescriptor.writeUInt32LE(deflated.length, 8)
    dataDescriptor.writeUInt32LE(entry.data.length, 12)

    localParts.push(localHeader, nameBuf, deflated, dataDescriptor)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(flags, 8)
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(0, 12)
    centralHeader.writeUInt16LE(0, 14)
    centralHeader.writeUInt32LE(crc, 16)
    centralHeader.writeUInt32LE(deflated.length, 20)
    centralHeader.writeUInt32LE(entry.data.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)

    centralParts.push(centralHeader, nameBuf)
    offset += 30 + nameBuf.length + deflated.length + 16
  }

  const centralDir = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDir.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, centralDir, eocd])
}

describe('Stage A6: createAndroidBackupApi bridge', () => {
  const sampleSet: SetWithCount = {
    id: 12,
    folder_id: null,
    title: 'Physics: Chapter 1?',
    description: 'Core formulas',
    created_at: 1700000000000,
    updated_at: 1700000001000,
    card_count: 2
  }
  const sampleCards: Card[] = [
    {
      id: 101,
      set_id: 12,
      position: 0,
      term: 'Force, F',
      definition: 'm * a',
      image_path: null,
      starred: 1
    },
    {
      id: 102,
      set_id: 12,
      position: 1,
      term: 'Energy "E"',
      definition: 'm * c^2',
      image_path: null,
      starred: 0
    }
  ]

  function mockDb(overrides: Partial<Pick<DbApi, 'getSet' | 'listCards'>> = {}): DbApi {
    return {
      getSet: overrides.getSet ?? vi.fn(async () => ({ ok: true as const, data: sampleSet })),
      listCards: overrides.listCards ?? vi.fn(async () => ({ ok: true as const, data: sampleCards }))
    } as unknown as DbApi
  }

  function mockTransport(overrides: Partial<AndroidBackupTransport> = {}): AndroidBackupTransport {
    return {
      saveTextFile: overrides.saveTextFile ?? vi.fn(async () => ({ ok: true as const, data: { canceled: false, fileName: 'out.csv' } })),
      createBackup: overrides.createBackup ?? vi.fn(async () => ({ ok: true as const, data: { canceled: true } })),
      inspectBackup: overrides.inspectBackup ?? vi.fn(async () => ({ ok: true as const, data: { canceled: true } })),
      restoreBackup: overrides.restoreBackup ?? vi.fn(async () => ({ ok: true as const, data: { folders: 0, sets: 0, cards: 0, mediaFiles: 0 } })),
      cancelRestore: overrides.cancelRestore ?? vi.fn(async () => ({ ok: true as const, data: null }))
    }
  }

  it('exportSet validates setId, format, and non-empty cards before calling native transport', async () => {
    const saveSpy = vi.fn()
    const api = createAndroidBackupApi(mockDb(), mockTransport({ saveTextFile: saveSpy }))

    await expect(api.exportSet(0, 'csv')).resolves.toEqual({
      ok: false,
      error: 'setId must be a positive integer'
    })
    await expect(api.exportSet(-2, 'json')).resolves.toEqual({
      ok: false,
      error: 'setId must be a positive integer'
    })
    await expect(api.exportSet(12, 'xml' as unknown as 'csv')).resolves.toEqual({
      ok: false,
      error: 'format must be csv or json'
    })
    expect(saveSpy).not.toHaveBeenCalled()

    const emptyApi = createAndroidBackupApi(
      mockDb({ listCards: vi.fn(async () => ({ ok: true as const, data: [] })) }),
      mockTransport({ saveTextFile: saveSpy })
    )
    await expect(emptyApi.exportSet(12, 'csv')).resolves.toEqual({
      ok: false,
      error: 'Set has no cards to export'
    })
    expect(saveSpy).not.toHaveBeenCalled()
  })

  it('exportSet emits exact shared CSV/JSON payloads, safe filenames, and handles cancel', async () => {
    const calls: Array<{ defaultName: string; mimeType: string; content: string }> = []
    const transport = mockTransport({
      saveTextFile: vi
        .fn()
        .mockImplementationOnce(async (opts) => {
          calls.push(opts)
          return { ok: true, data: { canceled: false, fileName: 'Physics Chapter 1.csv' } }
        })
        .mockImplementationOnce(async (opts) => {
          calls.push(opts)
          return { ok: true, data: { canceled: false, fileName: 'Physics Chapter 1.json' } }
        })
        .mockImplementationOnce(async (opts) => {
          calls.push(opts)
          return { ok: true, data: { canceled: true } }
        })
    })
    const api = createAndroidBackupApi(mockDb(), transport)

    const csvRes = await api.exportSet(12, 'csv')
    expect(csvRes).toEqual({
      ok: true,
      data: { canceled: false, fileName: 'Physics Chapter 1.csv', cardCount: 2 }
    })
    expect(calls[0].defaultName).toBe(safeExportFileName(sampleSet.title, 'csv'))
    expect(calls[0].mimeType).toBe('text/csv')
    expect(calls[0].content).toBe(exportSetToCsv(sampleCards))

    const jsonRes = await api.exportSet(12, 'json')
    expect(jsonRes).toEqual({
      ok: true,
      data: { canceled: false, fileName: 'Physics Chapter 1.json', cardCount: 2 }
    })
    expect(calls[1].defaultName).toBe(safeExportFileName(sampleSet.title, 'json'))
    expect(calls[1].mimeType).toBe('application/json')
    const parsedExport = JSON.parse(calls[1].content)
    const refExport = JSON.parse(exportSetToJson(sampleSet, sampleCards, parsedExport.exportedAt))
    expect(parsedExport).toEqual(refExport)

    const cancelRes = await api.exportSet(12, 'csv')
    expect(cancelRes).toEqual({ ok: true, data: { canceled: true } })
  })

  it('handles createBackup, inspectBackup, restoreBackup token validation, cancelRestore, and error masking', async () => {
    const validToken = '0123456789abcdef'.repeat(3)
    const restoreSpy = vi.fn(async () => ({
      ok: true as const,
      data: { folders: 2, sets: 3, cards: 15, mediaFiles: 1 }
    }))
    const cancelSpy = vi.fn(async () => ({ ok: true as const, data: null }))

    const api = createAndroidBackupApi(
      mockDb(),
      mockTransport({
        createBackup: vi.fn(async () => ({
          ok: true as const,
          data: { canceled: false, fileName: 'fateqviz-backup-2026-12-03.zip', folders: 2, sets: 3, cards: 15, mediaFiles: 1 }
        })),
        inspectBackup: vi.fn(async () => ({
          ok: true as const,
          data: {
            canceled: false,
            fileName: 'fateqviz-backup-2026-12-03.zip',
            token: validToken,
            summary: {
              folders: 2,
              sets: 3,
              cards: 15,
              mediaFiles: 1,
              exportedAt: '2026-12-03T00:00:00.000Z',
              schemaVersion: 1
            }
          }
        })),
        restoreBackup: restoreSpy,
        cancelRestore: cancelSpy
      })
    )

    await expect(api.createBackup()).resolves.toEqual({
      ok: true,
      data: {
        canceled: false,
        fileName: 'fateqviz-backup-2026-12-03.zip',
        folders: 2,
        sets: 3,
        cards: 15,
        mediaFiles: 1
      }
    })
    await expect(api.inspectBackup()).resolves.toEqual({
      ok: true,
      data: {
        canceled: false,
        fileName: 'fateqviz-backup-2026-12-03.zip',
        token: validToken,
        summary: {
          folders: 2,
          sets: 3,
          cards: 15,
          mediaFiles: 1,
          exportedAt: '2026-12-03T00:00:00.000Z',
          schemaVersion: 1
        }
      }
    })

    // Invalid tokens rejected in TypeScript before calling native
    for (const badToken of ['', 'short', 'Z'.repeat(48), `${validToken}0`]) {
      await expect(api.restoreBackup(badToken)).resolves.toEqual({ ok: false, error: 'Invalid restore token' })
    }
    expect(restoreSpy).not.toHaveBeenCalled()

    await expect(api.restoreBackup(validToken)).resolves.toEqual({
      ok: true,
      data: { folders: 2, sets: 3, cards: 15, mediaFiles: 1 }
    })
    expect(restoreSpy).toHaveBeenCalledWith(validToken)

    await expect(api.cancelRestore(validToken)).resolves.toEqual({ ok: true, data: null })
    expect(cancelSpy).toHaveBeenCalledWith(validToken)
    await expect(api.cancelRestore('')).resolves.toEqual({ ok: true, data: null })

    // Transport exceptions are always masked as Backup error
    const throwingApi = createAndroidBackupApi(mockDb(), {
      saveTextFile: vi.fn().mockRejectedValue(new Error('IO crash')),
      createBackup: vi.fn().mockRejectedValue(new Error('IO crash')),
      inspectBackup: vi.fn().mockRejectedValue(new Error('IO crash')),
      restoreBackup: vi.fn().mockRejectedValue(new Error('IO crash')),
      cancelRestore: vi.fn().mockRejectedValue(new Error('IO crash'))
    })
    await expect(throwingApi.exportSet(12, 'csv')).resolves.toEqual({ ok: false, error: 'Backup error' })
    await expect(throwingApi.createBackup()).resolves.toEqual({ ok: false, error: 'Backup error' })
    await expect(throwingApi.inspectBackup()).resolves.toEqual({ ok: false, error: 'Backup error' })
    await expect(throwingApi.restoreBackup(validToken)).resolves.toEqual({ ok: false, error: 'Backup error' })
    await expect(throwingApi.cancelRestore(validToken)).resolves.toEqual({ ok: false, error: 'Backup error' })
  })
})

describe('Stage A6: createAndroidCopyText bridge', () => {
  it('validates input bounds, calls transport, and masks exceptions', async () => {
    const spy = vi.fn(async () => ({ ok: true as const, data: true as const }))
    const copyText = createAndroidCopyText({ copyText: spy })

    await expect(copyText('')).resolves.toEqual({ ok: false, error: 'Invalid input' })
    await expect(copyText('x'.repeat(MAX_COPY_TEXT_LEN + 1))).resolves.toEqual({
      ok: false,
      error: 'Invalid input'
    })
    await expect(copyText(123 as unknown as string)).resolves.toEqual({
      ok: false,
      error: 'Invalid input'
    })
    expect(spy).not.toHaveBeenCalled()

    await expect(copyText('x'.repeat(MAX_COPY_TEXT_LEN))).resolves.toEqual({ ok: true, data: true })
    expect(spy).toHaveBeenCalledTimes(1)

    const failing: AndroidClipboardTransport = {
      copyText: vi.fn().mockRejectedValue(new Error('Binder failed'))
    }
    const copyFailing = createAndroidCopyText(failing)
    await expect(copyFailing('hello')).resolves.toEqual({ ok: false, error: 'Clipboard error' })
  })
})

describe('Stage A6: cross-platform Data-Descriptor ZIP interop (Java ZipOutputStream -> desktop readZip)', () => {
  it('desktop readZip and inspectBackupZip parse a Java-style Data-Descriptor UTF-8 Deflate archive cleanly', () => {
    const backup: BackupDataV1 = {
      format: 'fateqviz-backup',
      formatVersion: 1,
      schemaVersion: 1,
      appVersion: '1.0.0',
      exportedAt: '2026-12-03T01:00:00.000Z',
      data: {
        folders: [{ id: 1, name: 'Физика', created_at: 1700000001000 }],
        sets: [
          {
            id: 10,
            folder_id: 1,
            title: 'Механика',
            description: 'Формулы',
            created_at: 1700000002000,
            updated_at: 1700000003000
          }
        ],
        cards: [
          {
            id: 100,
            set_id: 10,
            position: 0,
            term: 'Импульс',
            definition: 'p = m * v',
            image_path: 'img-0123456789abcdef01234567.png',
            starred: 1
          }
        ],
        card_state: [
          {
            card_id: 100,
            due: 1700100000000,
            stability: 3.5,
            difficulty: 4.8,
            reps: 2,
            lapses: 0,
            state: 2,
            last_review: 1700050000000
          }
        ],
        review_log: [
          {
            id: 500,
            card_id: 100,
            mode: 'review',
            rating: 3,
            correct: 1,
            reviewed_at: 1700050000000
          }
        ],
        sessions: [
          {
            id: 700,
            set_id: 10,
            mode: 'match',
            started_at: 1700049000000,
            finished_at: 1700050000000,
            score: 8400
          }
        ],
        settings: [
          { key: 'language', value: 'ru' },
          { key: 'theme', value: 'dark' }
        ]
      }
    }

    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01, 0x02, 0x03])
    const zipBuffer = buildJavaStyleDataDescriptorZip([
      { name: 'data.json', data: Buffer.from(JSON.stringify(backup, null, 2) + '\n', 'utf8') },
      { name: 'media/img-0123456789abcdef01234567.png', data: pngBytes }
    ])

    const rawEntries = readZip(zipBuffer)
    expect(rawEntries.map((e) => e.name)).toEqual(['data.json', 'media/img-0123456789abcdef01234567.png'])
    expect(rawEntries[1].data.equals(pngBytes)).toBe(true)

    const inspected = inspectBackupZip(zipBuffer)
    expect(inspected.backup).toEqual(backup)
    expect(inspected.mediaEntries).toHaveLength(1)
    expect(inspected.mediaEntries[0].relPath).toBe('img-0123456789abcdef01234567.png')
    expect(inspected.mediaEntries[0].data.equals(pngBytes)).toBe(true)
    expect(inspected.summary).toEqual({
      folders: 1,
      sets: 1,
      cards: 1,
      mediaFiles: 1,
      exportedAt: '2026-12-03T01:00:00.000Z',
      schemaVersion: 1
    })
  })
})

describe('Stage A6: ImportPage Android file accept parity', () => {
  const origWindow = (globalThis as { window?: unknown }).window

  afterEach(() => {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window
    } else {
      Object.defineProperty(globalThis, 'window', { value: origWindow, configurable: true, writable: true })
    }
  })

  it('uses strict extension/MIME accept on desktop and */* on Android', () => {
    expect(getImportFileAccept(false)).toBe(
      '.txt,.csv,.tsv,.json,text/plain,text/csv,text/tab-separated-values,application/json'
    )
    expect(getImportFileAccept(true)).toBe('*/*')

    Object.defineProperty(globalThis, 'window', {
      value: { fateqviz: { platform: 'desktop' } },
      configurable: true,
      writable: true
    })
    const desktopHtml = renderToStaticMarkup(
      createElement(I18nProvider, {
        lang: 'en',
        children: createElement(ImportPage, { initialFolderId: null, onBack: () => {}, onImported: () => {} })
      })
    )
    expect(desktopHtml).toContain(
      'accept=".txt,.csv,.tsv,.json,text/plain,text/csv,text/tab-separated-values,application/json"'
    )

    Object.defineProperty(globalThis, 'window', {
      value: { fateqviz: { platform: 'android' } },
      configurable: true,
      writable: true
    })
    const androidHtml = renderToStaticMarkup(
      createElement(I18nProvider, {
        lang: 'en',
        children: createElement(ImportPage, { initialFolderId: null, onBack: () => {}, onImported: () => {} })
      })
    )
    expect(androidHtml).toContain('accept="*/*"')
  })
})

describe('Stage A6: Android native backup/ZIP/clipboard contracts and cleanliness', () => {
  it('platform.ts has zero remaining ANDROID_STUB_ERROR stubs', () => {
    const platformTs = read('src/renderer/platform.ts')
    expect(platformTs).not.toContain('ANDROID_STUB_ERROR')
    expect(platformTs).not.toContain('androidStubFail')
    expect(platformTs).toContain('createAndroidBackupApi')
    expect(platformTs).toContain('createAndroidCopyText')
  })

  it('FateqvizZip.java is pure Java with zero Android/org.json dependencies and enforces ZIP limits', () => {
    const zipJava = read('android/app/src/main/java/com/fateqviz/app/FateqvizZip.java')
    expect(zipJava).not.toContain('import android.')
    expect(zipJava).not.toContain('import org.json.')
    expect(zipJava).toContain('MAX_ZIP_ENTRIES = 10_000')
    expect(zipJava).toContain('MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024')
    expect(zipJava).toContain('normalizeZipPath')
    expect(zipJava).toContain('Invalid ZIP archive:')
    expect(zipJava).toContain('CRC32')
    expect(zipJava).toContain('Inflater')
    expect(zipJava).toContain('ZipOutputStream')
  })

  it('FateqvizBackup.java, FateqvizDb.java, and FateqvizPlugin.java enforce SAF, pre-restore .bak, atomic tx, staged media swap, and ClipboardManager', () => {
    const backupJava = read('android/app/src/main/java/com/fateqviz/app/FateqvizBackup.java')
    expect(backupJava).toContain('"fateqviz-backup"')
    expect(backupJava).toContain('MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024')
    expect(backupJava).toContain('MAX_PENDING_RESTORES = 8')
    expect(backupJava).toContain('.media-stage-')
    expect(backupJava).toContain('.media-old-')
    expect(backupJava).toContain('getCanonicalFile()')
    expect(backupJava).toContain('isSymbolicLink')

    const dbJava = read('android/app/src/main/java/com/fateqviz/app/FateqvizDb.java')
    expect(dbJava).toContain('exportAllTables')
    expect(dbJava).toContain('createPreRestoreBackup')
    expect(dbJava).toContain('PRAGMA wal_checkpoint(TRUNCATE)')
    expect(dbJava).toContain('.pre-restore.')
    expect(dbJava).toContain('restoreAllTables')

    const pluginJava = read('android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java')
    for (const sym of [
      'backupSaveTextFile',
      'backupCreateBackup',
      'backupInspectBackup',
      'backupRestoreBackup',
      'backupCancelRestore',
      'copyText',
      'ACTION_CREATE_DOCUMENT',
      'ACTION_OPEN_DOCUMENT',
      'ClipboardManager',
      'ClipData.newPlainText',
      'call.release(getBridge())',
      'pendingRestores.clearAll()'
    ]) {
      expect(pluginJava, sym).toContain(sym)
    }
  })

  it('AndroidManifest.xml keeps zero network and storage permissions', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml')
    expect(manifest).not.toContain('<uses-permission')
    expect(manifest).not.toContain('android.permission.INTERNET')
    expect(manifest).not.toContain('READ_EXTERNAL_STORAGE')
    expect(manifest).not.toContain('WRITE_EXTERNAL_STORAGE')
    expect(manifest).not.toContain('READ_MEDIA_IMAGES')
  })

  it('Stage A6 files contain zero em dashes and zero forbidden brand names', () => {
    const files = [
      'src/android/nativePlugin.ts',
      'src/android/backupBridge.ts',
      'src/renderer/platform.ts',
      'src/renderer/features/import/ImportPage.tsx',
      'src/renderer/features/import/import.css',
      'src/renderer/features/import/exportBackup.css',
      'android/app/src/main/java/com/fateqviz/app/FateqvizZip.java',
      'android/app/src/main/java/com/fateqviz/app/FateqvizBackup.java',
      'android/app/src/main/java/com/fateqviz/app/FateqvizDb.java',
      'android/app/src/main/java/com/fateqviz/app/FateqvizPlugin.java',
      'android/app/src/test/java/com/fateqviz/app/FateqvizZipTest.java',
      'tests/androidBackupClipboard.test.ts',
      'tests/platform.test.tsx'
    ]
    const forbidden = /\b(quizlet|cuphead|studio\s*mdhr|disney|fleischer|rubberhose)\b/i
    for (const rel of files) {
      const content = read(rel)
      expect(content, `${rel} em dash`).not.toContain('\u2014')
      if (rel !== 'tests/androidBackupClipboard.test.ts') {
        expect(content, `${rel} forbidden brand`).not.toMatch(forbidden)
      }
    }
  })
})
