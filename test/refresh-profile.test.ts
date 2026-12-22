import { describe, expect, it } from 'vitest'
import type { RefreshResult } from 'react-native-app-auth'
import { authResult, createClient, discovery, jsonResponse } from './fakes.js'

function refreshResult(overrides: Partial<RefreshResult> = {}): RefreshResult {
  return {
    accessToken: 'new-access-token',
    accessTokenExpirationDate: '2027-02-01T00:00:00.000Z',
    idToken: 'new-id-token',
    refreshToken: null,
    tokenType: 'Bearer',
    ...overrides,
  }
}

describe('refresh and restore', () => {
  it('refreshes using secure storage and preserves an unrotated credential', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    appAuth.refresh.mockResolvedValue(refreshResult())

    const session = await client.refresh()

    expect(session.accessToken).toBe('new-access-token')
    expect(session.scopes).toEqual(['openid', 'profile'])
    expect(appAuth.refresh).toHaveBeenCalledWith(expect.objectContaining({ usePKCE: true, useNonce: true }), {
      refreshToken: 'refresh-token',
    })
    expect(refreshTokenStore.set).toHaveBeenCalledTimes(1)
  })

  it('stores a rotated refresh credential atomically with the new session', async () => {
    const { client, appAuth, refreshTokenStore, getCredential } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    appAuth.refresh.mockResolvedValue(refreshResult({ refreshToken: 'rotated-refresh-token' }))
    await client.refresh()
    expect(refreshTokenStore.set).toHaveBeenLastCalledWith('rotated-refresh-token')
    expect(getCredential()).toBe('rotated-refresh-token')
  })

  it('restores a session from Keychain/Keystore without persisted access tokens', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    refreshTokenStore.get.mockResolvedValue('stored-refresh-token')
    appAuth.refresh.mockResolvedValue(refreshResult())

    await expect(client.restoreSession()).resolves.toMatchObject({ accessToken: 'new-access-token' })
    expect(appAuth.refresh.mock.calls[0]?.[1]).toEqual({ refreshToken: 'stored-refresh-token' })
  })

  it('returns null when no refresh credential exists', async () => {
    const { client, appAuth } = createClient()
    await expect(client.restoreSession()).resolves.toBeNull()
    expect(appAuth.refresh).not.toHaveBeenCalled()
  })

  it('clears invalid grants but retains credentials after transient refresh failures', async () => {
    const invalid = createClient()
    invalid.appAuth.authorize.mockResolvedValue(authResult())
    await invalid.client.login()
    invalid.appAuth.refresh.mockRejectedValue(Object.assign(new Error('expired'), { code: 'invalid_grant' }))
    await expect(invalid.client.refresh()).rejects.toMatchObject({ code: 'refresh_failed' })
    expect(invalid.refreshTokenStore.clear).toHaveBeenCalled()
    expect(invalid.client.getSession()).toBeNull()

    const transient = createClient()
    transient.appAuth.authorize.mockResolvedValue(authResult())
    await transient.client.login()
    transient.appAuth.refresh.mockRejectedValue(new Error('offline'))
    await expect(transient.client.refresh()).rejects.toMatchObject({ code: 'refresh_failed' })
    expect(transient.getCredential()).toBe('refresh-token')
    expect(transient.client.getSession()).not.toBeNull()
  })
})

describe('typed profile API', () => {
  it('discovers UserInfo and returns standard and extension claims', async () => {
    const { client, appAuth, fetchMock } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    fetchMock
      .mockResolvedValueOnce(jsonResponse(discovery()))
      .mockResolvedValueOnce(jsonResponse({ sub: 'user-123', name: 'Alef User', tenant: 'example' }))

    await expect(client.getProfile()).resolves.toEqual({ sub: 'user-123', name: 'Alef User', tenant: 'example' })
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://identity.example.com/.well-known/openid-configuration')
    const [url, init] = fetchMock.mock.calls[1] ?? []
    expect(url).toBe('https://identity.example.com/userinfo')
    expect(init?.headers).toEqual({ Authorization: 'Bearer access-token', Accept: 'application/json' })
  })

  it('caches discovery and forwards an abort signal', async () => {
    const { client, appAuth, fetchMock } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    fetchMock.mockImplementation(async (input) => String(input).includes('/.well-known/')
      ? jsonResponse(discovery())
      : jsonResponse({ sub: 'user-123' }))
    const controller = new AbortController()
    await client.getProfile({ signal: controller.signal })
    await client.getProfile()
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[1]?.[1]?.signal).toBe(controller.signal)
  })

  it('rejects profile requests without an access token', async () => {
    const { client, fetchMock } = createClient()
    await expect(client.getProfile()).rejects.toMatchObject({ code: 'missing_token' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('validates discovery and profile responses', async () => {
    const { client, appAuth, fetchMock } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...discovery(), issuer: 'https://evil.example.com' }))
    await expect(client.getProfile()).rejects.toMatchObject({ code: 'invalid_metadata' })

    const invalidProfile = createClient()
    invalidProfile.appAuth.authorize.mockResolvedValue(authResult())
    await invalidProfile.client.login()
    invalidProfile.fetchMock
      .mockResolvedValueOnce(jsonResponse(discovery()))
      .mockResolvedValueOnce(jsonResponse({ name: 'missing subject' }))
    await expect(invalidProfile.client.getProfile()).rejects.toMatchObject({ code: 'userinfo_failed' })
  })

  it('maps discovery network and JSON failures to stable errors', async () => {
    const network = createClient()
    network.appAuth.authorize.mockResolvedValue(authResult())
    await network.client.login()
    network.fetchMock.mockRejectedValue(new Error('offline'))
    await expect(network.client.getProfile()).rejects.toMatchObject({ code: 'discovery_error' })

    const malformed = createClient()
    malformed.appAuth.authorize.mockResolvedValue(authResult())
    await malformed.client.login()
    malformed.fetchMock.mockResolvedValue(new Response('{not-json', { status: 200 }))
    await expect(malformed.client.getProfile()).rejects.toMatchObject({ code: 'invalid_metadata' })
  })

  it('rejects discovery or UserInfo responses that leave the issuer origin', async () => {
    const redirected = createClient()
    redirected.appAuth.authorize.mockResolvedValue(authResult())
    await redirected.client.login()
    redirected.fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      url: 'https://evil.example.com/.well-known/openid-configuration',
      json: async () => discovery(),
    } as Response)
    await expect(redirected.client.getProfile()).rejects.toMatchObject({ code: 'invalid_metadata' })
  })

  it('does not expose provider response text in HTTP errors', async () => {
    const { client, appAuth, fetchMock } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    fetchMock.mockResolvedValue(new Response('secret upstream response', { status: 500 }))
    const error = await client.getProfile().catch((reason: unknown) => reason)
    expect(error).toMatchObject({ code: 'discovery_error', status: 500 })
    expect((error as Error).message).not.toContain('secret upstream response')
  })
})
