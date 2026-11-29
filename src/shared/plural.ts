export type Lang = 'en' | 'ru'

// Russian: one / few / many by the last digits; 11-14 are always "many".
export function cardCountLabel(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} ${n === 1 ? 'card' : 'cards'}`
  const last2 = n % 100
  const last = n % 10
  const word = last2 >= 11 && last2 <= 14 ? 'карт' : last === 1 ? 'карта' : last >= 2 && last <= 4 ? 'карты' : 'карт'
  return `${n} ${word}`
}

export function setCountLabel(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} ${n === 1 ? 'set' : 'sets'}`
  const last2 = n % 100
  const last = n % 10
  const word = last2 >= 11 && last2 <= 14 ? 'наборов' : last === 1 ? 'набор' : last >= 2 && last <= 4 ? 'набора' : 'наборов'
  return `${n} ${word}`
}

export function folderCountLabel(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} ${n === 1 ? 'folder' : 'folders'}`
  const last2 = n % 100
  const last = n % 10
  const word = last2 >= 11 && last2 <= 14 ? 'папок' : last === 1 ? 'папка' : last >= 2 && last <= 4 ? 'папки' : 'папок'
  return `${n} ${word}`
}

export function mediaCountLabel(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} ${n === 1 ? 'media file' : 'media files'}`
  const last2 = n % 100
  const last = n % 10
  const word = last2 >= 11 && last2 <= 14 ? 'медиафайлов' : last === 1 ? 'медиафайл' : last >= 2 && last <= 4 ? 'медиафайла' : 'медиафайлов'
  return `${n} ${word}`
}
