import { APP_NAME } from '../shared/appName'

export type Strings = Record<'appTitle' | 'minimize' | 'maximize' | 'restore' | 'close', string>

export const STRINGS: Record<'en' | 'ru', Strings> = {
  en: { appTitle: APP_NAME, minimize: 'Minimize', maximize: 'Maximize', restore: 'Restore', close: 'Close' },
  ru: { appTitle: APP_NAME, minimize: 'Свернуть', maximize: 'Развернуть', restore: 'Восстановить', close: 'Закрыть' }
}

export function pickStrings(lang: string): Strings {
  return /^ru/i.test(lang) ? STRINGS.ru : STRINGS.en
}

export const t: Strings = pickStrings(typeof navigator === 'undefined' ? 'en' : navigator.language)
