import { randomBytes } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, resolve } from 'node:path'
import type { Card } from '../shared/dbTypes'
import { MAX_IMAGE_BYTES, isValidMediaFilename } from '../shared/media'
import type { Db } from './db/connection'
import {
  countCardsByImagePath,
  deleteCard,
  deleteSet,
  getCard,
  getCardImagePath,
  listSetImagePaths,
  setCardImage
} from './db/repo'

export { MAX_IMAGE_BYTES }

export class MediaValidationError extends Error {}

export type CanonicalImageExt = 'png' | 'jpg' | 'webp' | 'gif'

export interface DetectedImageType {
  ext: CanonicalImageExt
  mime: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'
}

export interface ValidatedImageFile extends DetectedImageType {
  buffer: Buffer
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null

  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_MAGIC)) {
    return { ext: 'png', mime: 'image/png' }
  }
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' }
  }
  if (buffer.length >= 6) {
    const hdr = buffer.subarray(0, 6).toString('ascii')
    if (hdr === 'GIF87a' || hdr === 'GIF89a') {
      return { ext: 'gif', mime: 'image/gif' }
    }
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' }
  }

  return null
}

function normalizeImageExtension(filePath: string): CanonicalImageExt | null {
  const raw = extname(filePath).toLowerCase()
  if (raw === '.png') return 'png'
  if (raw === '.jpg' || raw === '.jpeg') return 'jpg'
  if (raw === '.webp') return 'webp'
  if (raw === '.gif') return 'gif'
  return null
}

export function mimeForMediaFilename(filename: string): DetectedImageType['mime'] | null {
  if (!isValidMediaFilename(filename)) return null
  const ext = normalizeImageExtension(filename)
  if (ext === 'png') return 'image/png'
  if (ext === 'jpg') return 'image/jpeg'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'gif') return 'image/gif'
  return null
}

export function generateMediaFilename(ext: CanonicalImageExt): string {
  return `img-${randomBytes(12).toString('hex')}.${ext}`
}

export function resolveMediaFilePath(dataDir: string, filename: string): string | null {
  if (!isValidMediaFilename(filename)) return null
  const mediaDir = resolve(dataDir, 'media')
  const target = resolve(mediaDir, filename)
  if (dirname(target) !== mediaDir || basename(target) !== filename) return null
  return target
}

export function validateImageFile(sourcePath: string): ValidatedImageFile {
  const ext = normalizeImageExtension(sourcePath)
  if (!ext) {
    throw new MediaValidationError('Unsupported image format (allowed: PNG, JPEG, WebP, GIF)')
  }

  let st
  try {
    st = statSync(sourcePath)
  } catch {
    throw new MediaValidationError('Selected image file was not found')
  }
  if (!st.isFile()) {
    throw new MediaValidationError('Selected image path is not a file')
  }
  if (st.size === 0) {
    throw new MediaValidationError('Image file is empty')
  }
  if (st.size > MAX_IMAGE_BYTES) {
    throw new MediaValidationError('Image file is too large (maximum 5 MB)')
  }

  const buffer = readFileSync(sourcePath)
  if (buffer.length === 0) {
    throw new MediaValidationError('Image file is empty')
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new MediaValidationError('Image file is too large (maximum 5 MB)')
  }

  const detected = detectImageType(buffer)
  if (!detected) {
    throw new MediaValidationError('File is not a valid PNG, JPEG, WebP, or GIF image')
  }
  if (detected.ext !== ext) {
    throw new MediaValidationError('Image file content does not match its extension')
  }

  return { buffer, ext: detected.ext, mime: detected.mime }
}

export function copyImageToMediaDir(dataDir: string, sourcePath: string): string {
  const validated = validateImageFile(sourcePath)
  const mediaDir = resolve(dataDir, 'media')
  mkdirSync(mediaDir, { recursive: true })
  const filename = generateMediaFilename(validated.ext)
  const target = resolveMediaFilePath(dataDir, filename)
  if (!target) {
    throw new MediaValidationError('Could not resolve safe media filename')
  }
  writeFileSync(target, validated.buffer)
  return filename
}

export function cleanupOrphanMedia(
  db: Db,
  dataDir: string,
  imagePaths: Iterable<string | null | undefined>
): string[] {
  const removed: string[] = []
  const seen = new Set<string>()
  for (const raw of imagePaths) {
    if (!raw || seen.has(raw)) continue
    seen.add(raw)
    if (countCardsByImagePath(db, raw) > 0) continue
    const target = resolveMediaFilePath(dataDir, raw)
    if (!target || !existsSync(target)) continue
    try {
      const st = lstatSync(target)
      if (!st.isFile() || st.isSymbolicLink()) continue
      unlinkSync(target)
      removed.push(raw)
    } catch {
      // Ignore cleanup race if file was already removed externally.
    }
  }
  return removed
}

export function attachCardImage(db: Db, dataDir: string, cardId: number, sourcePath: string): Card {
  // Confirm card exists before validating/copying file so invalid ids never write media files.
  getCard(db, cardId)
  const filename = copyImageToMediaDir(dataDir, sourcePath)
  let previousImagePath: string | null = null
  let card: Card
  try {
    const res = setCardImage(db, cardId, filename)
    card = res.card
    previousImagePath = res.previousImagePath
  } catch (e) {
    const written = resolveMediaFilePath(dataDir, filename)
    if (written && existsSync(written)) {
      try {
        unlinkSync(written)
      } catch {
        // Ignore rollback cleanup failure.
      }
    }
    throw e
  }
  if (previousImagePath && previousImagePath !== filename) {
    cleanupOrphanMedia(db, dataDir, [previousImagePath])
  }
  return card
}

export function detachCardImage(db: Db, dataDir: string, cardId: number): Card {
  const { card, previousImagePath } = setCardImage(db, cardId, null)
  if (previousImagePath) {
    cleanupOrphanMedia(db, dataDir, [previousImagePath])
  }
  return card
}

export function deleteCardWithMediaCleanup(db: Db, dataDir: string, cardId: number): void {
  const prev = getCardImagePath(db, cardId)
  deleteCard(db, cardId)
  if (prev) {
    cleanupOrphanMedia(db, dataDir, [prev])
  }
}

export function deleteSetWithMediaCleanup(db: Db, dataDir: string, setId: number): void {
  const paths = listSetImagePaths(db, setId)
  deleteSet(db, setId)
  if (paths.length > 0) {
    cleanupOrphanMedia(db, dataDir, paths)
  }
}
