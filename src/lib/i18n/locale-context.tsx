'use client'

import { createContext, useContext } from 'react'
import type { Locale, Translations } from './translations'
import translations from './translations'

interface LocaleContextValue {
  locale: Locale
  t: Translations
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'fr',
  t: translations.fr,
})

export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale
  children: React.ReactNode
}) {
  const t = (translations[locale] ?? translations.fr) as Translations

  return (
    <LocaleContext.Provider value={{ locale, t }}>
      {children}
    </LocaleContext.Provider>
  )
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext)
}
