import { NativeModules, Platform } from 'react-native'

export const ALEF_LOCALES = ['en', 'ps', 'da', 'ru', 'zh-CN'] as const
export type AlefLocale = (typeof ALEF_LOCALES)[number]

export const ALEF_LOCALE_NATIVE_NAMES: Record<AlefLocale, string> = {
  en: 'English',
  ps: 'پښتو',
  da: 'دری',
  ru: 'Русский',
  'zh-CN': '简体中文',
}

const ALEF_UI_LOCALES: Record<AlefLocale, string> = {
  en: 'en',
  ps: 'ps',
  da: 'fa-AF',
  ru: 'ru',
  'zh-CN': 'zh-CN',
}

function primaryLanguage(tag: string): string {
  return tag.trim().replace(/_/g, '-').toLowerCase()
}

function isSimplifiedChinese(normalized: string): boolean {
  if (normalized === 'zh' || normalized === 'zh-cn' || normalized === 'zh-sg' || normalized === 'zh-hans') {
    return true
  }
  return normalized.startsWith('zh-hans-') || normalized.startsWith('zh-cn-') || normalized.startsWith('zh-sg-')
}

function isTraditionalChinese(normalized: string): boolean {
  return normalized === 'zh-tw' || normalized === 'zh-hk' || normalized === 'zh-mo' || normalized === 'zh-hant'
    || normalized.startsWith('zh-hant-') || normalized.startsWith('zh-tw-') || normalized.startsWith('zh-hk-')
}

/**
 * Resolve an ALEF display locale.
 *
 * Explicit ALEF values use `da` for Dari. Device tags follow BCP 47, so a device
 * `da` / `da-DK` tag is Danish and falls back to English. Dari device tags are
 * `fa-AF`, `prs`, and `fa` when the region is Afghanistan.
 */
export function resolveAlefLocale(value: string | undefined, source: 'explicit' | 'device' = 'explicit'): AlefLocale {
  if (value === undefined || value.trim() === '') return 'en'
  const normalized = primaryLanguage(value)
  if (normalized === 'en' || normalized.startsWith('en-')) return 'en'
  if (normalized === 'ps' || normalized.startsWith('ps-')) return 'ps'
  if (normalized === 'ru' || normalized.startsWith('ru-')) return 'ru'
  if (isSimplifiedChinese(normalized) && !isTraditionalChinese(normalized)) return 'zh-CN'
  if (source === 'explicit' && (normalized === 'da' || normalized.startsWith('da-') || normalized === 'prs' || normalized.startsWith('prs-'))) {
    return 'da'
  }
  if (normalized === 'prs' || normalized.startsWith('prs-') || normalized === 'fa-af' || normalized.startsWith('fa-af-')) {
    return 'da'
  }
  if (source === 'explicit' && (normalized === 'fa' || normalized.startsWith('fa-'))) return 'da'
  return 'en'
}

export function isRtlLocale(locale: AlefLocale): boolean {
  return locale === 'ps' || locale === 'da'
}

export function alefUiLocales(locale: AlefLocale): string {
  return ALEF_UI_LOCALES[locale]
}

function firstString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value
  if (Array.isArray(value)) {
    const first = value.find((entry) => typeof entry === 'string' && entry.trim() !== '')
    return typeof first === 'string' ? first : undefined
  }
  return undefined
}

export function readDeviceLanguageTag(): string | undefined {
  try {
    const intl = Intl.DateTimeFormat().resolvedOptions().locale
    if (typeof intl === 'string' && intl.trim() !== '') return intl
  } catch {
    // Fall through to React Native locale sources.
  }

  const modules = NativeModules as {
    SettingsManager?: { settings?: { AppleLocale?: unknown, AppleLanguages?: unknown } }
    I18nManager?: { localeIdentifier?: unknown }
  }
  if (Platform.OS === 'ios') {
    const apple = firstString(modules.SettingsManager?.settings?.AppleLanguages)
      ?? firstString(modules.SettingsManager?.settings?.AppleLocale)
    if (apple !== undefined) return apple
  }
  return firstString(modules.I18nManager?.localeIdentifier)
}

export function detectAlefLocale(explicit?: string): AlefLocale {
  if (explicit !== undefined && explicit.trim() !== '') return resolveAlefLocale(explicit, 'explicit')
  return resolveAlefLocale(readDeviceLanguageTag(), 'device')
}
