import { BrowserWindow, dialog, ipcMain, protocol } from 'electron'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'
import type { Card, PickCardImageResult, Result } from '../shared/dbTypes'
import { ALLOWED_IMAGE_EXTENSIONS, MEDIA_HOST, MEDIA_PROTOCOL, isValidMediaFilename } from '../shared/media'
import { getDb } from './db/connection'
import { NotFoundError, getCard } from './db/repo'
import { ValidationError, vId } from './db/validate'
import {
  MediaValidationError,
  attachCardImage,
  detachCardImage,
  mimeForMediaFilename,
  resolveMediaFilePath
} from './media'

export interface SmokeMediaDialogRequest {
  kind: 'open-image'
  cardId: number
}

export type SmokeMediaDialogResolver = (req: SmokeMediaDialogRequest) => string | null

let smokeMediaDialogResolver: SmokeMediaDialogResolver | null = null

// Main-process-only hook active strictly under FATEQVIZ_SMOKE=1. Never exposed via IPC.
export function setSmokeMediaDialogResolver(resolver: SmokeMediaDialogResolver | null): void {
  if (resolver !== null && process.env['FATEQVIZ_SMOKE'] !== '1') {
    throw new Error('Smoke media dialog resolver is only allowed when FATEQVIZ_SMOKE=1')
  }
  smokeMediaDialogResolver = resolver
}

function isInsideDir(baseDir: string, targetPath: string): boolean {
  const rel = relative(resolve(baseDir), resolve(targetPath))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function resolveSmokePath(dataDir: string, rawPath: string | null): string | null {
  if (rawPath === null) return null
  const resolved = resolve(rawPath)
  if (!isInsideDir(dataDir, resolved)) {
    throw new ValidationError('Smoke media path must stay inside FATEQVIZ_DATA_DIR')
  }
  return resolved
}

function activeWindow(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
}

async function pickOpenImagePath(dataDir: string, cardId: number): Promise<string | null> {
  if (process.env['FATEQVIZ_SMOKE'] === '1' && smokeMediaDialogResolver) {
    return resolveSmokePath(dataDir, smokeMediaDialogResolver({ kind: 'open-image', cardId }))
  }
  const win = activeWindow()
  const opts = {
    properties: ['openFile' as const],
    filters: [{ name: 'Images', extensions: [...ALLOWED_IMAGE_EXTENSIONS] }]
  }
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  if (res.canceled || !res.filePaths[0]) return null
  return res.filePaths[0]
}

function toSafeMediaError(method: string, e: unknown): Result<never> {
  if (e instanceof ValidationError || e instanceof NotFoundError || e instanceof MediaValidationError) {
    return { ok: false, error: e.message }
  }
  console.error('[media]', method, e)
  return { ok: false, error: 'Media error' }
}

// Call once at startup inside app.whenReady(). Renderer never passes arbitrary file paths.
export function registerMediaIpc(getDataDir: () => string): void {
  ipcMain.handle('media:pickCardImage', async (_e, rawCardId: unknown): Promise<Result<PickCardImageResult>> => {
    try {
      const cardId = vId(rawCardId, 'cardId')
      const db = getDb()
      getCard(db, cardId)
      const dataDir = getDataDir()
      const filePath = await pickOpenImagePath(dataDir, cardId)
      if (!filePath) return { ok: true, data: { canceled: true } }

      const card = attachCardImage(db, dataDir, cardId, filePath)
      return { ok: true, data: { canceled: false, card } }
    } catch (e) {
      return toSafeMediaError('pickCardImage', e)
    }
  })

  ipcMain.handle('media:removeCardImage', async (_e, rawCardId: unknown): Promise<Result<Card>> => {
    try {
      const cardId = vId(rawCardId, 'cardId')
      const card = detachCardImage(getDb(), getDataDir(), cardId)
      return { ok: true, data: card }
    } catch (e) {
      return toSafeMediaError('removeCardImage', e)
    }
  })
}

export function registerMediaProtocol(getDataDir: () => string): void {
  protocol.handle(MEDIA_PROTOCOL, (request) => {
    if (request.method !== 'GET') {
      return new Response('Method Not Allowed', { status: 405 })
    }

    let url: URL
    try {
      url = new URL(request.url)
    } catch {
      return new Response('Bad Request', { status: 400 })
    }

    if (url.protocol !== `${MEDIA_PROTOCOL}:` || url.host !== MEDIA_HOST) {
      return new Response('Bad Request', { status: 400 })
    }

    const rawSegment = url.pathname.startsWith('/') ? url.pathname.slice(1) : ''
    if (!rawSegment || rawSegment.includes('/') || rawSegment.includes('\\')) {
      return new Response('Bad Request', { status: 400 })
    }

    let filename: string
    try {
      filename = decodeURIComponent(rawSegment)
    } catch {
      return new Response('Bad Request', { status: 400 })
    }

    if (filename.includes('/') || filename.includes('\\') || !isValidMediaFilename(filename)) {
      return new Response('Bad Request', { status: 400 })
    }

    const filePath = resolveMediaFilePath(getDataDir(), filename)
    const mime = mimeForMediaFilename(filename)
    if (!filePath || !mime) {
      return new Response('Bad Request', { status: 400 })
    }

    if (!existsSync(filePath)) {
      return new Response('Not Found', { status: 404 })
    }

    try {
      const st = lstatSync(filePath)
      if (!st.isFile() || st.isSymbolicLink()) {
        return new Response('Not Found', { status: 404 })
      }
      const data = readFileSync(filePath)
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store'
        }
      })
    } catch {
      return new Response('Not Found', { status: 404 })
    }
  })
}
