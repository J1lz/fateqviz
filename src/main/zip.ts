import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'

export interface ZipEntry {
  name: string
  data: Buffer
}

export const MAX_ZIP_ENTRIES = 10_000
export const MAX_ZIP_UNCOMPRESSED_BYTES = 50 * 1024 * 1024

const LOCAL_HEADER_SIG = 0x04034b50
const CENTRAL_HEADER_SIG = 0x02014b50
const EOCD_SIG = 0x06054b50
const FLAG_UTF8 = 0x0800
const METHOD_STORED = 0
const METHOD_DEFLATE = 8
const VERSION_20 = 20

function toDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.min(2107, Math.max(1980, date.getUTCFullYear()))
  const month = date.getUTCMonth() + 1
  const day = date.getUTCDate()
  const hours = date.getUTCHours()
  const minutes = date.getUTCMinutes()
  const seconds = Math.floor(date.getUTCSeconds() / 2)
  const dosTime = (hours << 11) | (minutes << 5) | seconds
  const dosDate = ((year - 1980) << 9) | (month << 5) | day
  return { dosTime, dosDate }
}

// Validates and normalizes ZIP entry paths. Rejects null bytes, drive letters, absolute paths, and traversal.
export function normalizeZipPath(rawName: string, allowDirectory = false): { name: string; isDir: boolean } {
  if (typeof rawName !== 'string' || rawName.length === 0) {
    throw new Error('Invalid ZIP entry name: empty path')
  }
  if (rawName.includes('\0')) {
    throw new Error('Invalid ZIP entry name: contains null byte')
  }
  if (/^[a-zA-Z]:/.test(rawName)) {
    throw new Error(`Invalid ZIP entry name: drive letter not allowed (${rawName})`)
  }
  if (rawName.startsWith('/') || rawName.startsWith('\\')) {
    throw new Error(`Invalid ZIP entry name: absolute path not allowed (${rawName})`)
  }

  const normalized = rawName.replace(/\\/g, '/')
  const isDir = normalized.endsWith('/')
  if (isDir && !allowDirectory) {
    throw new Error(`Invalid ZIP entry name: directory path not allowed (${rawName})`)
  }

  const trimmed = isDir ? normalized.slice(0, -1) : normalized
  if (trimmed.length === 0) {
    throw new Error(`Invalid ZIP entry name: empty path (${rawName})`)
  }

  const segments = trimmed.split('/')
  for (const seg of segments) {
    if (seg === '' || seg === '.' || seg === '..') {
      throw new Error(`Invalid ZIP entry name: illegal path segment (${rawName})`)
    }
    if (seg.includes(':')) {
      throw new Error(`Invalid ZIP entry name: colon not allowed (${rawName})`)
    }
  }

  return { name: trimmed, isDir }
}

export function createZip(entries: readonly ZipEntry[], timestamp: Date = new Date()): Buffer {
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`ZIP archive exceeds maximum entry limit (${MAX_ZIP_ENTRIES})`)
  }

  const { dosTime, dosDate } = toDosTimeDate(timestamp)
  const seen = new Set<string>()
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0
  let totalUncompressed = 0

  for (const entry of entries) {
    const { name } = normalizeZipPath(entry.name, false)
    if (seen.has(name)) {
      throw new Error(`Duplicate ZIP entry name: ${name}`)
    }
    seen.add(name)

    const nameBuf = Buffer.from(name, 'utf8')
    if (nameBuf.length > 0xffff) {
      throw new Error(`ZIP entry name too long: ${name}`)
    }

    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data)
    totalUncompressed += data.length
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error(`ZIP archive exceeds maximum uncompressed size (${MAX_ZIP_UNCOMPRESSED_BYTES} bytes)`)
    }

    const crc = crc32(data) >>> 0
    let method = METHOD_STORED
    let payload: Buffer = data
    if (data.length > 0) {
      const deflated = deflateRawSync(data)
      if (deflated.length < data.length) {
        method = METHOD_DEFLATE
        payload = deflated
      }
    }

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(LOCAL_HEADER_SIG, 0)
    localHeader.writeUInt16LE(VERSION_20, 4)
    localHeader.writeUInt16LE(FLAG_UTF8, 6)
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(dosTime, 10)
    localHeader.writeUInt16LE(dosDate, 12)
    localHeader.writeUInt32LE(crc, 14)
    localHeader.writeUInt32LE(payload.length, 18)
    localHeader.writeUInt32LE(data.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28)

    localParts.push(localHeader, nameBuf, payload)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(CENTRAL_HEADER_SIG, 0)
    centralHeader.writeUInt16LE(VERSION_20, 4)
    centralHeader.writeUInt16LE(VERSION_20, 6)
    centralHeader.writeUInt16LE(FLAG_UTF8, 8)
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(dosTime, 12)
    centralHeader.writeUInt16LE(dosDate, 14)
    centralHeader.writeUInt32LE(crc, 16)
    centralHeader.writeUInt32LE(payload.length, 20)
    centralHeader.writeUInt32LE(data.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)

    centralParts.push(centralHeader, nameBuf)
    offset += 30 + nameBuf.length + payload.length
  }

  const centralDir = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(EOCD_SIG, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDir.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, centralDir, eocd])
}

function findEocd(buf: Buffer): number {
  const minPos = Math.max(0, buf.length - 22 - 0xffff)
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      const commentLen = buf.readUInt16LE(i + 20)
      if (i + 22 + commentLen === buf.length) return i
    }
  }
  return -1
}

export function readZip(buf: Buffer): ZipEntry[] {
  if (!Buffer.isBuffer(buf) || buf.length < 22) {
    throw new Error('Invalid ZIP archive: file is truncated or too small')
  }

  const eocdOffset = findEocd(buf)
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP archive: missing end of central directory')
  }

  const diskNum = buf.readUInt16LE(eocdOffset + 4)
  const cdDisk = buf.readUInt16LE(eocdOffset + 6)
  const entriesOnDisk = buf.readUInt16LE(eocdOffset + 8)
  const totalEntries = buf.readUInt16LE(eocdOffset + 10)
  const cdSize = buf.readUInt32LE(eocdOffset + 12)
  const cdOffset = buf.readUInt32LE(eocdOffset + 16)

  if (diskNum !== 0 || cdDisk !== 0 || entriesOnDisk !== totalEntries) {
    throw new Error('Invalid ZIP archive: multi-disk archives are not supported')
  }
  if (totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new Error('Invalid ZIP archive: ZIP64 archives are not supported')
  }
  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error(`Invalid ZIP archive: too many entries (maximum ${MAX_ZIP_ENTRIES})`)
  }
  if (cdOffset + cdSize > eocdOffset) {
    throw new Error('Invalid ZIP archive: central directory exceeds archive bounds')
  }

  const entries: ZipEntry[] = []
  const seen = new Set<string>()
  const cdEnd = cdOffset + cdSize
  let pos = cdOffset
  let totalUncompressed = 0

  for (let idx = 0; idx < totalEntries; idx++) {
    if (pos + 46 > cdEnd) {
      throw new Error('Invalid ZIP archive: truncated central directory entry')
    }
    if (buf.readUInt32LE(pos) !== CENTRAL_HEADER_SIG) {
      throw new Error('Invalid ZIP archive: bad central directory signature')
    }

    const flags = buf.readUInt16LE(pos + 8)
    const method = buf.readUInt16LE(pos + 10)
    const expectedCrc = buf.readUInt32LE(pos + 16)
    const compSize = buf.readUInt32LE(pos + 20)
    const uncompSize = buf.readUInt32LE(pos + 24)
    const nameLen = buf.readUInt16LE(pos + 28)
    const extraLen = buf.readUInt16LE(pos + 30)
    const commentLen = buf.readUInt16LE(pos + 32)
    const localOffset = buf.readUInt32LE(pos + 42)

    if ((flags & 0x0001) !== 0) {
      throw new Error('Invalid ZIP archive: encrypted entries are not supported')
    }
    if (method !== METHOD_STORED && method !== METHOD_DEFLATE) {
      throw new Error(`Invalid ZIP archive: unsupported compression method ${method}`)
    }
    if (pos + 46 + nameLen + extraLen + commentLen > cdEnd) {
      throw new Error('Invalid ZIP archive: central directory entry exceeds bounds')
    }

    const rawName = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8')
    const { name, isDir } = normalizeZipPath(rawName, true)
    pos += 46 + nameLen + extraLen + commentLen

    if (localOffset + 30 > cdOffset) {
      throw new Error(`Invalid ZIP archive: local header out of bounds for ${name}`)
    }
    if (buf.readUInt32LE(localOffset) !== LOCAL_HEADER_SIG) {
      throw new Error(`Invalid ZIP archive: bad local header signature for ${name}`)
    }

    const localMethod = buf.readUInt16LE(localOffset + 8)
    const localNameLen = buf.readUInt16LE(localOffset + 26)
    const localExtraLen = buf.readUInt16LE(localOffset + 28)
    if (localMethod !== method) {
      throw new Error(`Invalid ZIP archive: compression method mismatch for ${name}`)
    }

    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const dataEnd = dataStart + compSize
    if (dataEnd > cdOffset) {
      throw new Error(`Invalid ZIP archive: compressed data exceeds bounds for ${name}`)
    }

    if (totalUncompressed + uncompSize > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error(`Invalid ZIP archive: uncompressed size exceeds limit (${MAX_ZIP_UNCOMPRESSED_BYTES} bytes)`)
    }

    const compSlice = buf.subarray(dataStart, dataEnd)
    let data: Buffer
    if (method === METHOD_STORED) {
      if (compSize !== uncompSize) {
        throw new Error(`Invalid ZIP archive: stored size mismatch for ${name}`)
      }
      data = Buffer.from(compSlice)
    } else {
      const budget = Math.min(uncompSize, MAX_ZIP_UNCOMPRESSED_BYTES - totalUncompressed)
      try {
        data = inflateRawSync(compSlice, { maxOutputLength: Math.max(budget, 1) })
      } catch {
        throw new Error(`Invalid ZIP archive: failed to decompress ${name}`)
      }
      if (data.length !== uncompSize) {
        throw new Error(`Invalid ZIP archive: uncompressed size mismatch for ${name}`)
      }
    }

    totalUncompressed += data.length
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error(`Invalid ZIP archive: uncompressed size exceeds limit (${MAX_ZIP_UNCOMPRESSED_BYTES} bytes)`)
    }

    const actualCrc = crc32(data) >>> 0
    if (actualCrc !== expectedCrc) {
      throw new Error(`Invalid ZIP archive: CRC-32 checksum mismatch for ${name}`)
    }

    if (isDir) {
      if (data.length !== 0) {
        throw new Error(`Invalid ZIP archive: directory entry has non-empty data (${rawName})`)
      }
      continue
    }

    if (seen.has(name)) {
      throw new Error(`Invalid ZIP archive: duplicate entry ${name}`)
    }
    seen.add(name)
    entries.push({ name, data })
  }

  return entries
}
