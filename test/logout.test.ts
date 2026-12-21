import { describe, expect, it } from 'vitest'
import { authResult, config, createClient } from './fakes.js'

describe('revocation and logout', () => {
  it('revokes the refresh credential by default without a client secret', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()

    await client.revoke()

    expect(appAuth.revoke).toHaveBeenCalledWith(
      { issuer: config.issuer, clientId: config.clientId },
      { tokenToRevoke: 'refresh-token', sendClientId: true, includeBasicAuth: false },
    )
  })

  it('supports explicit access-token revocation', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    await client.revoke({ token: 'access-token' })
    expect(appAuth.revoke.mock.calls[0]?.[1].tokenToRevoke).toBe('access-token')
  })

  it('always clears memory and secure storage on local logout', async () => {
    const { client, appAuth, refreshTokenStore, getCredential } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    await client.logout({ revoke: false })
    expect(client.getSession()).toBeNull()
    expect(refreshTokenStore.clear).toHaveBeenCalled()
    expect(getCredential()).toBeNull()
    expect(appAuth.revoke).not.toHaveBeenCalled()
    expect(appAuth.logout).not.toHaveBeenCalled()
  })

  it('revokes and starts native RP-initiated logout when requested', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    appAuth.logout.mockResolvedValue({
      idTokenHint: 'id-token',
      postLogoutRedirectUri: 'https://login.example.com/signed-out',
      state: 'native-logout-state',
    })

    await client.logout({
      endSession: true,
      postLogoutRedirectUrl: 'https://login.example.com/signed-out',
    })

    expect(appAuth.revoke).toHaveBeenCalledTimes(1)
    expect(appAuth.logout).toHaveBeenCalledWith(
      { issuer: config.issuer, clientId: config.clientId },
      { idToken: 'id-token', postLogoutRedirectUrl: 'https://login.example.com/signed-out' },
    )
    expect(client.getSession()).toBeNull()
  })

  it('clears local credentials even when revocation fails', async () => {
    const { client, appAuth, getCredential } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    appAuth.revoke.mockRejectedValue(new Error('network unavailable'))

    await expect(client.logout()).rejects.toMatchObject({ code: 'revocation_failed' })
    expect(client.getSession()).toBeNull()
    expect(getCredential()).toBeNull()
  })

  it('attempts central logout after revocation failure and reports revocation first', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    appAuth.revoke.mockRejectedValue(new Error('network unavailable'))
    appAuth.logout.mockResolvedValue({
      idTokenHint: 'id-token',
      postLogoutRedirectUri: 'https://login.example.com/signed-out',
      state: 'state',
    })
    await expect(client.logout({ endSession: true, postLogoutRedirectUrl: 'https://login.example.com/signed-out' }))
      .rejects.toMatchObject({ code: 'revocation_failed' })
    expect(appAuth.logout).toHaveBeenCalledTimes(1)
  })

  it('reports secure-storage cleanup failures after clearing in-memory state', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())
    await client.login()
    refreshTokenStore.clear.mockRejectedValue(new Error('keychain unavailable'))
    await expect(client.logout({ revoke: false })).rejects.toMatchObject({ code: 'storage_error' })
    expect(client.getSession()).toBeNull()
  })
})
