import type { Locales } from './i18n-types'
import { isLocale } from './i18n-util'
import { loadAllLocales } from './i18n-util.sync'

export type { Locales }

export const SUPPORTED_LOCALES = ['en', 'cs', 'sk', 'pl'] as const

const DEFAULT_LOCALE: Locales = 'en'
const STORAGE_KEY = 'lightspear:locale'

declare global {
  interface Window {
    /** Optional host-provided locale override before mount */
    __LIGHTSPEAR_LOCALE__?: string
  }
}

function normalizeLocale(candidate: string | null | undefined): Locales | null {
  if (!candidate) return null
  const lower = candidate.trim().toLowerCase()
  if (isLocale(lower)) return lower
  const base = lower.split(/[-_]/)[0]
  if (base && isLocale(base)) return base
  return null
}

export function resolveInitialLocale(explicit?: string | null): Locales {
  const fromExplicit = normalizeLocale(explicit)
  if (fromExplicit) return fromExplicit

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = normalizeLocale(params.get('locale') ?? params.get('lang'))
    if (fromUrl) return fromUrl

    const fromHost = normalizeLocale(window.__LIGHTSPEAR_LOCALE__)
    if (fromHost) return fromHost

    try {
      const fromStorage = normalizeLocale(window.localStorage.getItem(STORAGE_KEY))
      if (fromStorage) return fromStorage
    } catch {
      // Ignore storage access errors in restricted/sandboxed contexts
    }

    if (typeof navigator !== 'undefined') {
      const langs = Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language]
      for (const lang of langs) {
        const matched = normalizeLocale(lang)
        if (matched) return matched
      }
    }
  }

  return DEFAULT_LOCALE
}

export function loadAllLocalesSync(): void {
  loadAllLocales()
}
