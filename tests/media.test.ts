import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackupZip, inspectBackupZip, restoreBackupZip } from '../src/main/backup'
import { openDb, type Db } from '../src/main/db/connection'
import { DB_METHODS, callDb } from '../src/main/db/handlers'
import * as repo from '../src/main/db/repo'
import {
  MAX_IMAGE_BYTES,
  MediaValidationError,
  attachCardImage,
  copyImageToMediaDir,
  deleteCardWithMediaCleanup,
  deleteSetWithMediaCleanup,
  detachCardImage,
  detectImageType,
  resolveMediaFilePath,
  validateImageFile
} from '../src/main/media'
import { cardImageUrl, isValidMediaFilename } from '../src/shared/media'

// Minimal valid headers / payloads for magic-byte testing
const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf00000201010099d6e4080000000049454e44ae426082',
  'hex'
)
const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9])
const VALID_GIF = Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;', 'binary')
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x14, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
  Buffer.alloc(8)
])

let dir: string
let srcDir: string
let db: Db

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fateqviz-media-'))
  srcDir = mkdtempSync(join(tmpdir(), 'fateqviz-media-src-'))
  db = openDb(dir)
})

afterEach(() => {
  if (db.open) db.close()
  rmSync(dir, { recursive: true, force: true })
  rmSync(srcDir, { recursive: true, force: true })
})

describe('magic-byte and image file validation', () => {
  it('accepts valid PNG, JPEG, WebP, and GIF files', () => {
    expect(detectImageType(VALID_PNG)).toEqual({ ext: 'png', mime: 'image/png' })
    expect(detectImageType(VALID_JPEG)).toEqual({ ext: 'jpg', mime: 'image/jpeg' })
    expect(detectImageType(VALID_WEBP)).toEqual({ ext: 'webp', mime: 'image/webp' })
    expect(detectImageType(VALID_GIF)).toEqual({ ext: 'gif', mime: 'image/gif' })

    const files: [string, Buffer, string][] = [
      ['a.png', VALID_PNG, 'png'],
      ['b.jpg', VALID_JPEG, 'jpg'],
      ['c.JPEG', VALID_JPEG, 'jpg'],
      ['d.webp', VALID_WEBP, 'webp'],
      ['e.gif', VALID_GIF, 'gif']
    ]
    for (const [name, buf, ext] of files) {
      const p = join(srcDir, name)
      writeFileSync(p, buf)
      const res = validateImageFile(p)
      expect(res.ext).toBe(ext)
      expect(res.buffer.equals(buf)).toBe(true)
    }
  })

  it('rejects SVG, HTML, plain text, truncated header, extension mismatch, empty, and > 5 MB files', () => {
    const badFiles: [string, Buffer][] = [
      ['icon.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8')],
      ['page.html', Buffer.from('<!doctype html><script>alert(1)</script>', 'utf8')],
      ['fake.png', Buffer.from('not really a png', 'utf8')],
      ['svg-as.png', Buffer.from('<svg></svg>', 'utf8')],
      ['truncated.png', Buffer.from([0x89, 0x50, 0x4e, 0x47])],
      ['truncated.webp', Buffer.from('RIFF\x00\x00\x00\x00WE', 'binary')],
      ['mismatch.png', VALID_JPEG],
      ['empty.png', Buffer.alloc(0)]
    ]
    for (const [name, buf] of badFiles) {
      const p = join(srcDir, name)
      writeFileSync(p, buf)
      expect(() => validateImageFile(p), name).toThrow(MediaValidationError)
    }

    const hugePath = join(srcDir, 'huge.png')
    const hugeBuf = Buffer.concat([VALID_PNG, Buffer.alloc(MAX_IMAGE_BYTES - VALID_PNG.length + 1)])
    writeFileSync(hugePath, hugeBuf)
    expect(() => validateImageFile(hugePath)).toThrow(/5 MB/i)
  })

  it('validates flat media filenames and blocks path traversal', () => {
    expect(isValidMediaFilename('img-0123456789abcdef01234567.png')).toBe(true)
    expect(cardImageUrl('img-0123456789abcdef01234567.png')).toBe(
      'fateqviz-media://card/img-0123456789abcdef01234567.png'
    )
    expect(cardImageUrl(null)).toBeNull()

    const badNames = [
      '',
      '../secret.png',
      '..\\secret.png',
      'sub/img.png',
      'sub\\img.png',
      '.hidden.png',
      'img..png',
      'img.svg',
      'img.html',
      'img.png.',
      'img with space.png'
    ]
    for (const name of badNames) {
      expect(isValidMediaFilename(name), name).toBe(false)
      expect(cardImageUrl(name), name).toBeNull()
      expect(resolveMediaFilePath(dir, name), name).toBeNull()
    }
  })
})

describe('media storage, DB integration, orphan cleanup, and backup round-trip', () => {
  it('setCardImage is main-process only and never exposed on window.fateqviz.db', () => {
    expect(DB_METHODS).not.toContain('setCardImage')
    expect(callDb(() => db, 'setCardImage', [1, 'img-a.png'])).toEqual({ ok: false, error: 'Unknown method' })
  })

  it('copies validated image into <dataDir>/media/ and updates card and set timestamp', () => {
    const pngPath = join(srcDir, 'diagram.png')
    writeFileSync(pngPath, VALID_PNG)
    const copiedName = copyImageToMediaDir(dir, pngPath)
    expect(copiedName).toMatch(/^img-[a-f0-9]{24}\.png$/)
    const stored = join(dir, 'media', copiedName)
    expect(existsSync(stored)).toBe(true)
    expect(readFileSync(stored).equals(VALID_PNG)).toBe(true)

    const s = repo.createSet(db, { title: 'Deck', cards: [{ term: 'T1', definition: 'D1' }] })
    const c = repo.listCards(db, s.id)[0]
    db.prepare('UPDATE sets SET updated_at = 1000 WHERE id = ?').run(s.id)

    const updated = attachCardImage(db, dir, c.id, pngPath)
    expect(updated.image_path).toMatch(/^img-[a-f0-9]{24}\.png$/)
    expect(existsSync(join(dir, 'media', updated.image_path!))).toBe(true)
    expect(repo.getSet(db, s.id).updated_at).toBeGreaterThan(1000)
  })

  it('cleans up orphan files on replace, remove, card delete, and set delete while preserving shared references', () => {
    const pngPath = join(srcDir, 'one.png')
    const jpgPath = join(srcDir, 'two.jpg')
    writeFileSync(pngPath, VALID_PNG)
    writeFileSync(jpgPath, VALID_JPEG)

    const s = repo.createSet(db, {
      title: 'Media deck',
      cards: [
        { term: 'A', definition: '1' },
        { term: 'B', definition: '2' },
        { term: 'C', definition: '3' }
      ]
    })
    const [c1, c2, c3] = repo.listCards(db, s.id)

    // Attach to c1, then replace -> old file removed
    const first = attachCardImage(db, dir, c1.id, pngPath)
    const firstFile = join(dir, 'media', first.image_path!)
    expect(existsSync(firstFile)).toBe(true)

    const replaced = attachCardImage(db, dir, c1.id, jpgPath)
    const replacedFile = join(dir, 'media', replaced.image_path!)
    expect(existsSync(firstFile)).toBe(false)
    expect(existsSync(replacedFile)).toBe(true)

    // Share the same image_path with c2; detaching c1 must KEEP the file on disk
    repo.setCardImage(db, c2.id, replaced.image_path)
    const detached1 = detachCardImage(db, dir, c1.id)
    expect(detached1.image_path).toBeNull()
    expect(existsSync(replacedFile)).toBe(true)

    // Deleting c2 removes the now-unreferenced file
    deleteCardWithMediaCleanup(db, dir, c2.id)
    expect(existsSync(replacedFile)).toBe(false)

    // Deleting set removes media referenced only by cards in that set
    const attached3 = attachCardImage(db, dir, c3.id, pngPath)
    const file3 = join(dir, 'media', attached3.image_path!)
    expect(existsSync(file3)).toBe(true)
    deleteSetWithMediaCleanup(db, dir, s.id)
    expect(existsSync(file3)).toBe(false)
  })

  it('preserves card image byte-identically across full backup and restore into a clean folder', () => {
    const pngPath = join(srcDir, 'sample.png')
    writeFileSync(pngPath, VALID_PNG)

    const s = repo.createSet(db, {
      title: 'Visual set',
      cards: [{ term: 'Square', definition: 'Four equal sides' }]
    })
    const c = repo.listCards(db, s.id)[0]
    const attached = attachCardImage(db, dir, c.id, pngPath)
    const filename = attached.image_path!

    const zip = createBackupZip(db, dir, '0.0.1')
    const inspected = inspectBackupZip(zip)
    expect(inspected.summary.mediaFiles).toBe(1)
    expect(inspected.backup.data.cards[0].image_path).toBe(filename)

    const cleanDir = mkdtempSync(join(tmpdir(), 'fateqviz-media-restore-'))
    const cleanDb = openDb(cleanDir)
    try {
      const summary = restoreBackupZip(cleanDb, cleanDir, zip)
      expect(summary.mediaFiles).toBe(1)
      const restoredSets = repo.listSets(cleanDb)
      const restoredCards = repo.listCards(cleanDb, restoredSets[0].id)
      expect(restoredCards[0].image_path).toBe(filename)
      const restoredFile = join(cleanDir, 'media', filename)
      expect(existsSync(restoredFile)).toBe(true)
      expect(readFileSync(restoredFile).equals(VALID_PNG)).toBe(true)
    } finally {
      cleanDb.close()
      rmSync(cleanDir, { recursive: true, force: true })
    }
  })
})
