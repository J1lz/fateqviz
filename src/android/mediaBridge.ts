import type { Card, MediaApi, PickCardImageResult, Result } from '../shared/dbTypes'
import { ValidationError, vId } from '../shared/validate'
import { getFateqvizNativePlugin } from './nativePlugin'

export interface AndroidMediaTransport {
  pickCardImage(cardId: number): Promise<Result<PickCardImageResult>>
  removeCardImage(cardId: number): Promise<Result<Card>>
}

export function createCapacitorMediaTransport(): AndroidMediaTransport {
  return {
    async pickCardImage(cardId: number): Promise<Result<PickCardImageResult>> {
      try {
        return await getFateqvizNativePlugin().mediaPickCardImage({ cardId })
      } catch {
        return { ok: false, error: 'Media error' }
      }
    },

    async removeCardImage(cardId: number): Promise<Result<Card>> {
      try {
        return await getFateqvizNativePlugin().mediaRemoveCardImage({ cardId })
      } catch {
        return { ok: false, error: 'Media error' }
      }
    }
  }
}

function normalizeCard(raw: Card): Card {
  return {
    id: Number(raw.id),
    set_id: Number(raw.set_id),
    position: Number(raw.position),
    term: String(raw.term),
    definition: String(raw.definition),
    image_path: raw.image_path === null || raw.image_path === undefined ? null : String(raw.image_path),
    starred: raw.starred === 1 ? 1 : 0
  }
}

function normalizeError(res: unknown): Result<never> {
  if (
    res &&
    typeof res === 'object' &&
    'ok' in res &&
    (res as { ok?: unknown }).ok === false &&
    'error' in res &&
    typeof (res as { error?: unknown }).error === 'string' &&
    (res as { error: string }).error.length > 0
  ) {
    return { ok: false, error: (res as { error: string }).error }
  }
  return { ok: false, error: 'Media error' }
}

export function createAndroidMediaApi(
  transport: AndroidMediaTransport = createCapacitorMediaTransport()
): MediaApi {
  return {
    async pickCardImage(cardId: number): Promise<Result<PickCardImageResult>> {
      let validId: number
      try {
        validId = vId(cardId, 'cardId')
      } catch (e) {
        if (e instanceof ValidationError) {
          return { ok: false, error: e.message }
        }
        return { ok: false, error: 'Media error' }
      }

      try {
        const res = await transport.pickCardImage(validId)
        if (!res || typeof res !== 'object' || res.ok !== true) {
          return normalizeError(res)
        }
        const data = res.data
        if (!data || typeof data !== 'object') {
          return { ok: false, error: 'Media error' }
        }
        if (data.canceled === true) {
          return { ok: true, data: { canceled: true } }
        }
        if (data.canceled === false && data.card && typeof data.card === 'object') {
          return { ok: true, data: { canceled: false, card: normalizeCard(data.card) } }
        }
        return { ok: false, error: 'Media error' }
      } catch {
        return { ok: false, error: 'Media error' }
      }
    },

    async removeCardImage(cardId: number): Promise<Result<Card>> {
      let validId: number
      try {
        validId = vId(cardId, 'cardId')
      } catch (e) {
        if (e instanceof ValidationError) {
          return { ok: false, error: e.message }
        }
        return { ok: false, error: 'Media error' }
      }

      try {
        const res = await transport.removeCardImage(validId)
        if (!res || typeof res !== 'object' || res.ok !== true) {
          return normalizeError(res)
        }
        if (!res.data || typeof res.data !== 'object') {
          return { ok: false, error: 'Media error' }
        }
        return { ok: true, data: normalizeCard(res.data) }
      } catch {
        return { ok: false, error: 'Media error' }
      }
    }
  }
}
