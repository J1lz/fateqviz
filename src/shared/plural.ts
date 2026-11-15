export type Lang = 'en' | 'ru'

// Russian: one / few / many by the last digits; 11-14 are always "many".
export function cardCountLabel(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} ${n === 1 ? 'card' : 'cards'}`
  const last2 = n % 100
  const last = n % 10
  const word = last2 >= 11 && last2 <= 14 ? 'карт' : last === 1 ? 'карта' : last >= 2 && last <= 4 ? 'карты' : 'карт'
  return `${n} ${word}`
}
