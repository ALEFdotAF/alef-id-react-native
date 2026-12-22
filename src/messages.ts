import type { AlefLocale } from './locale.js'

export interface AlefMessages {
  continueWithAlef: string
  opensSystemBrowser: string
  signedInWithAlefId: string
  continueAs: (name: string) => string
  signOut: string
  alefIdUser: string
  language: string
}

export const ALEF_MESSAGES: Record<AlefLocale, AlefMessages> = {
  en: {
    continueWithAlef: 'Continue with ALEF',
    opensSystemBrowser: 'Opens ALEF ID in the system browser.',
    signedInWithAlefId: 'Signed in with ALEF ID',
    continueAs: (name) => `Continue as ${name}`,
    signOut: 'Sign out',
    alefIdUser: 'ALEF ID user',
    language: 'Language',
  },
  ps: {
    continueWithAlef: 'له ALEF سره دوام ورکړئ',
    opensSystemBrowser: 'ALEF ID په سیسټم براوزر کې پرانیزي.',
    signedInWithAlefId: 'د ALEF ID سره ننوتلی',
    continueAs: (name) => `د ${name} په توګه دوام ورکړئ`,
    signOut: 'وتل',
    alefIdUser: 'د ALEF ID کارن',
    language: 'ژبه',
  },
  da: {
    continueWithAlef: 'ادامه با ALEF',
    opensSystemBrowser: 'ALEF ID را در مرورگر سیستم باز می‌کند.',
    signedInWithAlefId: 'با ALEF ID وارد شده‌اید',
    continueAs: (name) => `ادامه به‌عنوان ${name}`,
    signOut: 'خروج',
    alefIdUser: 'کاربر ALEF ID',
    language: 'زبان',
  },
  ru: {
    continueWithAlef: 'Продолжить с ALEF',
    opensSystemBrowser: 'Открывает ALEF ID в системном браузере.',
    signedInWithAlefId: 'Выполнен вход через ALEF ID',
    continueAs: (name) => `Продолжить как ${name}`,
    signOut: 'Выйти',
    alefIdUser: 'Пользователь ALEF ID',
    language: 'Язык',
  },
  'zh-CN': {
    continueWithAlef: '使用 ALEF 继续',
    opensSystemBrowser: '在系统浏览器中打开 ALEF ID。',
    signedInWithAlefId: '已通过 ALEF ID 登录',
    continueAs: (name) => `以 ${name} 继续`,
    signOut: '退出',
    alefIdUser: 'ALEF ID 用户',
    language: '语言',
  },
}

export function messagesFor(locale: AlefLocale): AlefMessages {
  return ALEF_MESSAGES[locale]
}
