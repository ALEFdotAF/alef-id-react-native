import { describe, expect, it } from 'vitest'
import type { AuthorizeResult } from 'react-native-app-auth'
import { authResult, config, createClient } from './fakes.js'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('callback handling and substitution resistance', () => {
  it('accepts an exact callback and matching native state for an in-flight login', async () => {
    const { client, appAuth } = createClient()
    const pending = deferred<AuthorizeResult>()
    appAuth.authorize.mockReturnValue(pending.promise)
    const login = client.login()
    const callback = client.handleCallback(`${config.redirectUrl}?code=one-time-code&state=expected-state`)
    pending.resolve(authResult({ authorizeAdditionalParameters: { state: 'expected-state' } }))

    await expect(callback).resolves.toMatchObject({ accessToken: 'access-token' })
    await expect(login).resolves.toMatchObject({ accessToken: 'access-token' })
    expect(appAuth.resumePendingAuthorize).not.toHaveBeenCalled()
  })

  it.each([
    'https://login.example.com.evil.test/oauth/callback?code=code&state=expected-state',
    'https://login.example.com/oauth/callback/evil?code=code&state=expected-state',
    'com.evil.app:/oauth2redirect?code=code&state=expected-state',
  ])('rejects callback substitution for %s', async (callbackUrl) => {
    const { client, appAuth } = createClient()
    await expect(client.handleCallback(callbackUrl)).rejects.toMatchObject({ code: 'invalid_callback' })
    expect(appAuth.resumePendingAuthorize).not.toHaveBeenCalled()
  })

  it.each([
    `${config.redirectUrl}?code=code`,
    `${config.redirectUrl}?code=code&state=one&state=two`,
  ])('rejects missing or ambiguous state in %s', async (callbackUrl) => {
    const { client } = createClient()
    await expect(client.handleCallback(callbackUrl)).rejects.toMatchObject({ code: 'invalid_state' })
  })

  it('rejects a native result whose state differs from the delivered callback', async () => {
    const { client, appAuth } = createClient()
    appAuth.resumePendingAuthorize.mockResolvedValue(authResult({
      authorizeAdditionalParameters: { state: 'different-state' },
    }))
    await expect(client.handleCallback(`${config.redirectUrl}?code=code&state=expected-state`))
      .rejects.toMatchObject({ code: 'invalid_state' })
    expect(client.getSession()).toMatchObject({ accessToken: 'access-token' })
  })

  it('recovers an interrupted Android authorization once', async () => {
    const { client, appAuth, refreshTokenStore } = createClient()
    appAuth.resumePendingAuthorize.mockResolvedValueOnce(authResult()).mockResolvedValueOnce(null)

    await expect(client.handleCallback()).resolves.toMatchObject({ accessToken: 'access-token' })
    await expect(client.handleCallback()).resolves.toBeNull()
    expect(appAuth.resumePendingAuthorize).toHaveBeenCalledTimes(2)
    expect(refreshTokenStore.set).toHaveBeenCalledWith('refresh-token')
  })

  it('maps a callback denial without exchanging it in JavaScript', async () => {
    const { client, appAuth } = createClient()
    await expect(client.handleCallback(`${config.redirectUrl}?error=access_denied&state=expected-state`))
      .rejects.toMatchObject({ code: 'authorization_denied', providerError: 'access_denied' })
    expect(appAuth.resumePendingAuthorize).not.toHaveBeenCalled()
  })

  it('passes only public resume parameters back to AppAuth', async () => {
    const { client, appAuth } = createClient()
    appAuth.resumePendingAuthorize.mockResolvedValue(null)
    await client.handleCallback(undefined, { loginHint: 'person@example.com' })
    expect(appAuth.resumePendingAuthorize).toHaveBeenCalledWith({
      additionalParameters: { login_hint: 'person@example.com' },
    })
  })
})
