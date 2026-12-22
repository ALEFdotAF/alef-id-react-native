import { describe, expect, it } from 'vitest'
import { authResult, createClient } from './fakes.js'

function nativeError(code: string, message = code): Error & { code: string } {
  return Object.assign(new Error(message), { code })
}

describe('login and secure credential lifecycle', () => {
  it('normalizes and persists a login while keeping refresh credentials out of the session', async () => {
    const { client, appAuth, refreshTokenStore, getCredential } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())

    const session = await client.login()

    expect(session).toEqual({
      accessToken: 'access-token',
      accessTokenExpirationDate: '2027-01-01T00:00:00.000Z',
      idToken: 'id-token',
      tokenType: 'Bearer',
      scopes: ['openid', 'profile'],
    })
    expect(session).not.toHaveProperty('refreshToken')
    expect(session).not.toHaveProperty('authorizationCode')
    expect(refreshTokenStore.set).toHaveBeenCalledWith('refresh-token')
    expect(getCredential()).toBe('refresh-token')
    expect(client.getSession()).toEqual(session)
  })

  it('deduplicates simultaneous login attempts', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    const [first, second] = await Promise.all([client.login(), client.login()])
    expect(first).toEqual(second)
    expect(appAuth.authorize).toHaveBeenCalledTimes(1)
  })

  it('clears an old refresh credential when a new login has none', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    appAuth.authorize.mockResolvedValue(authResult({ refreshToken: '' }))
    await client.login()
    expect(refreshTokenStore.clear).toHaveBeenCalledTimes(1)
    expect(client.getSession()?.idToken).toBe('id-token')
  })

  it('maps user cancellation to a stable error and permits retry', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize
      .mockRejectedValueOnce(nativeError('authentication_failed', 'The user cancelled the authorization.'))
      .mockResolvedValueOnce(authResult())

    await expect(client.login()).rejects.toMatchObject({ code: 'cancelled' })
    await expect(client.login()).resolves.toMatchObject({ accessToken: 'access-token' })
  })

  it('distinguishes provider denial from cancellation', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize.mockRejectedValue(nativeError('access_denied'))
    await expect(client.login()).rejects.toMatchObject({ code: 'authorization_denied' })
  })

  it('surfaces native nonce validation failure without decoding a JWT in JavaScript', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    appAuth.authorize.mockRejectedValue(nativeError('authentication_failed', 'ID token nonce mismatch'))
    await expect(client.login()).rejects.toMatchObject({ code: 'authentication_failed' })
    expect(refreshTokenStore.set).not.toHaveBeenCalled()
    expect(client.getSession()).toBeNull()
  })

  it('normalizes nonstandard native failures without trusting provider text', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize.mockRejectedValue({ code: 123, detail: 'untrusted' })
    const error = await client.login().catch((reason: unknown) => reason)
    expect(error).toMatchObject({ code: 'authentication_failed', providerError: undefined })
    expect((error as Error).message).toBe('ALEF ID authorization failed.')
  })

  it('rejects malformed native token results without persisting them', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    appAuth.authorize.mockResolvedValue(authResult({ accessToken: '' }))
    await expect(client.login()).rejects.toMatchObject({ code: 'invalid_token_response' })
    expect(refreshTokenStore.set).not.toHaveBeenCalled()
    expect(client.getSession()).toBeNull()
  })

  it('rejects granted scopes that omit openid', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize.mockResolvedValue(authResult({ scopes: ['profile'] }))
    await expect(client.login()).rejects.toMatchObject({ code: 'invalid_token_response' })
    expect(client.getSession()).toBeNull()
  })

  it('rejects an authorization response that omits the OIDC ID token', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    appAuth.authorize.mockResolvedValue(authResult({ idToken: '' }))
    await expect(client.login()).rejects.toMatchObject({ code: 'invalid_token_response' })
    expect(refreshTokenStore.set).not.toHaveBeenCalled()
    expect(client.getSession()).toBeNull()
  })

  it('treats a missing native refresh credential as absent instead of writing it', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    appAuth.authorize.mockResolvedValue(authResult({ refreshToken: undefined as unknown as string }))
    await client.login()
    expect(refreshTokenStore.set).not.toHaveBeenCalled()
    expect(refreshTokenStore.clear).toHaveBeenCalledTimes(1)
    expect(client.getSession()?.accessToken).toBe('access-token')
  })

  it('does not create a session when secure storage fails', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    refreshTokenStore.set.mockRejectedValue(new Error('keychain unavailable'))
    await expect(client.login()).rejects.toMatchObject({ code: 'storage_error' })
    expect(client.getSession()).toBeNull()
  })
})
