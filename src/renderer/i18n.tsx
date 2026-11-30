import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import type { Lang } from '../shared/plural'
import { lang as defaultLang, STRINGS, type Strings } from './strings'

export interface I18nValue {
  lang: Lang
  t: Strings
}

const I18nContext = createContext<I18nValue>({
  lang: defaultLang,
  t: STRINGS[defaultLang]
})

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang
    }
  }, [lang])

  const value = useMemo<I18nValue>(() => ({ lang, t: STRINGS[lang] }), [lang])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  return useContext(I18nContext)
}
