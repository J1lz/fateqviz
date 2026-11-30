import { APP_NAME } from '../shared/appName'
import type { Lang } from '../shared/plural'
import enLocale from './locales/en.json'
import ruLocale from './locales/ru.json'

export type Strings = typeof enLocale

export const STRINGS: Record<Lang, Strings> = {
  en: { ...enLocale, appTitle: APP_NAME },
  ru: { ...ruLocale, appTitle: APP_NAME }
}

export const langOf = (l: string): Lang => (/^ru/i.test(l) ? 'ru' : 'en')

export function pickStrings(lang: string): Strings {
  return STRINGS[langOf(lang)]
}

const navLang = typeof navigator === 'undefined' ? 'en' : navigator.language
export const lang: Lang = langOf(navLang)
export const t: Strings = pickStrings(navLang)
