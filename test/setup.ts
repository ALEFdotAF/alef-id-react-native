import { vi } from 'vitest'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator',
  Image: 'Image',
  Pressable: 'Pressable',
  StyleSheet: { create: <T,>(styles: T): T => styles },
  Text: 'Text',
  View: 'View',
  Platform: { OS: 'ios' },
  NativeModules: {} as { SettingsManager?: unknown, I18nManager?: unknown },
  I18nManager: { localeIdentifier: 'en_US', isRTL: false },
}))

vi.mock('react-native-app-auth', () => ({
  authorize: vi.fn(),
  resumePendingAuthorize: vi.fn(),
  refresh: vi.fn(),
  revoke: vi.fn(),
  logout: vi.fn(),
}))

vi.mock('react-native-keychain', () => ({
  ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly' },
  STORAGE_TYPE: { AES_GCM_NO_AUTH: 'KeystoreAESGCM_NoAuth' },
  getGenericPassword: vi.fn(),
  setGenericPassword: vi.fn(),
  resetGenericPassword: vi.fn(),
}))
