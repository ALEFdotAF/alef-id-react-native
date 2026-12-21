import {
  ACCESSIBLE,
  STORAGE_TYPE,
  getGenericPassword,
  resetGenericPassword,
  setGenericPassword,
} from 'react-native-keychain'
import { AlefIdError } from './errors.js'
import type { RefreshTokenStore } from './types.js'

const username = 'ALEF ID refresh credential'
const defaultService = 'com.alef.id.react-native.refresh'

function storageError(cause: unknown): AlefIdError {
  if (cause instanceof AlefIdError && cause.code === 'storage_error') return cause
  return new AlefIdError('storage_error', 'Secure credential storage is unavailable.', { cause })
}

export class KeychainRefreshTokenStore implements RefreshTokenStore {
  private readonly service: string

  constructor(service: string = defaultService) {
    if (service.trim() === '') {
      throw new AlefIdError('configuration_error', 'keychainService must not be empty.')
    }
    this.service = service
  }

  async get(): Promise<string | null> {
    try {
      const credentials = await getGenericPassword({ service: this.service })
      return credentials === false ? null : credentials.password
    } catch (error: unknown) {
      throw storageError(error)
    }
  }

  async set(token: string): Promise<void> {
    try {
      const result = await setGenericPassword(username, token, {
        service: this.service,
        accessible: ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
        cloudSync: false,
        storage: STORAGE_TYPE.AES_GCM_NO_AUTH,
      })
      if (result === false) throw new Error('Secure storage rejected the write.')
    } catch (error: unknown) {
      throw storageError(error)
    }
  }

  async clear(): Promise<void> {
    try {
      if (!await resetGenericPassword({ service: this.service })) {
        throw new Error('Secure storage rejected the delete.')
      }
    } catch (error: unknown) {
      throw storageError(error)
    }
  }
}
