import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import type { Localized } from '../engine/types'
import en from './en.json'
import fr from './fr.json'

export type Lang = 'fr' | 'en'
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
]

export type MessageKey = keyof typeof fr
const DICTS: Record<Lang, Record<string, string>> = { fr, en }

export const detectLang = (): Lang =>
  typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en'

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function translate(lang: Lang, key: MessageKey, vars: Record<string, string | number> = {}): string {
  const raw = DICTS[lang][key] ?? DICTS.fr[key] ?? key
  return capitalize(raw.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)))
}

export const pickLocalized = (lang: Lang, text?: Localized): string =>
  text ? (text[lang] ?? text.fr ?? text.en ?? Object.values(text)[0] ?? '') : ''

interface I18nValue {
  lang: Lang
  t: (key: MessageKey, vars?: Record<string, string | number>) => string
  loc: (text?: Localized) => string
}

const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang])
  const loc = useCallback((text?: Localized) => pickLocalized(lang, text), [lang])
  const value = useMemo(() => ({ lang, t, loc }), [lang, t, loc])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n outside I18nProvider')
  return ctx
}
