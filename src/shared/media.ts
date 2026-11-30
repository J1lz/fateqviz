export const MEDIA_PROTOCOL = 'fateqviz-media'
export const MEDIA_HOST = 'card'
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export const ALLOWED_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif'] as const
export type AllowedImageExtension = (typeof ALLOWED_IMAGE_EXTENSIONS)[number]

const SAFE_MEDIA_FILENAME_RE = /^[a-zA-Z0-9._-]+$/
const EXT_RE = /\.(png|jpe?g|webp|gif)$/i

export function isValidMediaFilename(filename: string): boolean {
  if (typeof filename !== 'string' || filename.length === 0 || filename.length > 200) return false
  if (filename.includes('..') || filename.startsWith('.') || filename.endsWith('.')) return false
  if (!SAFE_MEDIA_FILENAME_RE.test(filename)) return false
  return EXT_RE.test(filename)
}

export function cardImageUrl(imagePath: string | null): string | null {
  if (!imagePath || !isValidMediaFilename(imagePath)) return null
  return `${MEDIA_PROTOCOL}://${MEDIA_HOST}/${encodeURIComponent(imagePath)}`
}
