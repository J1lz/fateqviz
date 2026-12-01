import { MEDIA_PROTOCOL } from '../shared/media'

const ALLOWED_LOCAL_PROTOCOLS = new Set(['file:', 'data:', 'blob:', `${MEDIA_PROTOCOL}:`])

/**
 * Allows only local app assets, card media, and (in dev) the Vite dev server and devtools.
 * Rejects all external network schemes and handles malformed URLs safely without throwing.
 */
export function isAllowedRequestUrl(url: string, devUrl?: string): boolean {
  if (typeof url !== 'string' || url.trim() === '') return false

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }

  if (ALLOWED_LOCAL_PROTOCOLS.has(parsed.protocol)) return true

  if (!devUrl || devUrl.trim() === '') return false
  if (parsed.protocol === 'devtools:') return true

  let devParsed: URL
  try {
    devParsed = new URL(devUrl)
  } catch {
    return false
  }

  if (parsed.host !== devParsed.host) return false

  const isSameScheme = parsed.protocol === devParsed.protocol
  const isDevWs =
    (devParsed.protocol === 'http:' && parsed.protocol === 'ws:') ||
    (devParsed.protocol === 'https:' && parsed.protocol === 'wss:')

  return isSameScheme || isDevWs
}
