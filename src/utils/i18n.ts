import type { LanguageCode } from '@/types/database'

type LocalizedFields = {
  [key: string]: unknown
}

export function getLocalizedField<T>(
  obj: LocalizedFields,
  field: string,
  lang: LanguageCode,
  fallback: LanguageCode = 'fr'
): T {
  const value = obj[`${field}_${lang}`] as T
  if (value) return value
  return obj[`${field}_${fallback}`] as T
}

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  fr: 'Français',
  en: 'English',
  es: 'Español',
}

export const SUPPORTED_LANGUAGES: LanguageCode[] = ['fr', 'en', 'es']
