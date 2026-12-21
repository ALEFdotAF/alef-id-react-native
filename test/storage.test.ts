import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as Keychain from 'react-native-keychain'
import { KeychainRefreshTokenStore } from '../src/storage.js'

const getGenericPassword = vi.mocked(Keychain.getGenericPassword)
const setGenericPassword = vi.mocked(Keychain.setGenericPassword)
const resetGenericPassword = vi.mocked(Keychain.resetGenericPassword)

describe('KeychainRefreshTokenStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects an empty Keychain service identifier', () => {
    expect(() => new KeychainRefreshTokenStore(' ')).toThrowError(expect.objectContaining({ code: 'configuration_error' }))
  })

  it('uses non-syncing, this-device-only Keychain and authenticated Keystore encryption', async () => {
    const store = new KeychainRefreshTokenStore('com.example.app.alef')
    setGenericPassword.mockResolvedValue({ service: 'com.example.app.alef', storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH })
    await store.set('refresh-token')
    expect(setGenericPassword).toHaveBeenCalledWith('ALEF ID refresh credential', 'refresh-token', {
      service: 'com.example.app.alef',
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      cloudSync: false,
      storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
    })
  })

  it('reads only the password field and returns null when no credential exists', async () => {
    const store = new KeychainRefreshTokenStore()
    getGenericPassword.mockResolvedValueOnce({
      username: 'ALEF ID refresh credential',
      password: 'stored-token',
      service: 'service',
      storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
    }).mockResolvedValueOnce(false)
    await expect(store.get()).resolves.toBe('stored-token')
    await expect(store.get()).resolves.toBeNull()
  })

  it('maps failed writes and deletes to storage errors', async () => {
    const store = new KeychainRefreshTokenStore()
    setGenericPassword.mockResolvedValue(false)
    await expect(store.set('token')).rejects.toMatchObject({ code: 'storage_error' })
    resetGenericPassword.mockResolvedValue(false)
    await expect(store.clear()).rejects.toMatchObject({ code: 'storage_error' })
  })

  it('wraps native read failures without exposing credential values', async () => {
    const store = new KeychainRefreshTokenStore()
    getGenericPassword.mockRejectedValue(new Error('native failure'))
    await expect(store.get()).rejects.toMatchObject({ code: 'storage_error' })
  })
})
