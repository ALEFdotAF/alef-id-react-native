import { afterEach, describe, expect, it, vi } from 'vitest'
import { NativeModules, Platform } from 'react-native'

const nativeModules = NativeModules as Record<string, unknown>
const platform = Platform as { OS: string }
import { detectAlefLocale, isRtlLocale, readDeviceLanguageTag, resolveAlefLocale } from '../src/locale.js'

describe('ALEF locale resolution', () => {
  it.each([
    ['en', 'en'],
    ['en-US', 'en'],
    ['ps', 'ps'],
    ['ps-AF', 'ps'],
    ['da', 'da'],
    ['fa-AF', 'da'],
    ['prs', 'da'],
    ['ru', 'ru'],
    ['ru-RU', 'ru'],
    ['zh-CN', 'zh-CN'],
    ['zh-Hans', 'zh-CN'],
    ['zh', 'zh-CN'],
  ] as const)('maps explicit %s to %s', (input, expected) => {
    expect(resolveAlefLocale(input, 'explicit')).toBe(expected)
  })

  it.each(['fr', 'de', 'zh-TW', 'zh-Hant', 'ar'])(
    'falls back to English for unsupported explicit locale %s',
    (input) => {
      expect(resolveAlefLocale(input, 'explicit')).toBe('en')
    },
  )

  it('treats a device Danish tag as unsupported and Dari Afghanistan tags as Dari', () => {
    expect(resolveAlefLocale('da-DK', 'device')).toBe('en')
    expect(resolveAlefLocale('da', 'device')).toBe('en')
    expect(resolveAlefLocale('fa-AF', 'device')).toBe('da')
    expect(resolveAlefLocale('prs-AF', 'device')).toBe('da')
    expect(resolveAlefLocale('fa-IR', 'device')).toBe('en')
  })

  it('marks Pashto and Dari as RTL', () => {
    expect(isRtlLocale('ps')).toBe(true)
    expect(isRtlLocale('da')).toBe(true)
    expect(isRtlLocale('en')).toBe(false)
    expect(isRtlLocale('ru')).toBe(false)
    expect(isRtlLocale('zh-CN')).toBe(false)
  })

  it('detects an explicit locale before the device language', () => {
    expect(detectAlefLocale('ru')).toBe('ru')
    expect(detectAlefLocale('zh-TW')).toBe('en')
    expect(resolveAlefLocale(undefined)).toBe('en')
    expect(resolveAlefLocale('')).toBe('en')
    expect(resolveAlefLocale('zh-SG')).toBe('zh-CN')
    expect(resolveAlefLocale('zh-HK')).toBe('en')
    expect(resolveAlefLocale('fa', 'explicit')).toBe('da')
  })
})

describe('device language detection', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    delete nativeModules['SettingsManager']
    delete nativeModules['I18nManager']
    platform.OS = 'ios'
  })

  it('reads AppleLanguages when Intl is unavailable', () => {
    vi.stubGlobal('Intl', { DateTimeFormat: () => { throw new Error('no intl') } })
    nativeModules['SettingsManager'] = { settings: { AppleLanguages: ['ps-AF', 'en'] } }
    expect(readDeviceLanguageTag()).toBe('ps-AF')
    expect(detectAlefLocale()).toBe('ps')
  })

  it('reads the Android locale identifier when Intl is unavailable', () => {
    vi.stubGlobal('Intl', { DateTimeFormat: () => { throw new Error('no intl') } })
    platform.OS = 'android'
    nativeModules['I18nManager'] = { localeIdentifier: 'ru_RU' }
    expect(readDeviceLanguageTag()).toBe('ru_RU')
    expect(detectAlefLocale()).toBe('ru')
  })
})
