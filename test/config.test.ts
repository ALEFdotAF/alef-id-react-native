import { describe, expect, it } from 'vitest'
import { AlefIdError } from '../src/errors.js'
import type { AlefIdConfig } from '../src/types.js'
import { authResult, config, createClient } from './fakes.js'

const invalidConfigs: Array<{ value: AlefIdConfig, field: string }> = [
  { value: { ...config, clientId: '' }, field: 'clientId' },
  { value: { ...config, issuer: 'http://identity.example.com' }, field: 'issuer' },
  { value: { ...config, redirectUrl: 'http://login.example.com/callback' }, field: 'redirectUrl' },
  { value: { ...config, redirectUrl: 'javascript:alert(1)' }, field: 'redirectUrl scheme' },
  { value: { ...config, scopes: ['profile'] }, field: 'openid' },
  { value: { ...config, scopes: ['openid', 'openid'] }, field: 'duplicates' },
  { value: { ...config, clientSecret: 'forbidden' } as unknown as AlefIdConfig, field: 'secret' },
  { value: { ...config, issuer: 'identity.example.com' }, field: 'relative issuer' },
  { value: { ...config, redirectUrl: `${config.redirectUrl}#fragment` }, field: 'redirect fragment' },
  { value: { ...config, redirectUrl: `${config.redirectUrl}?tenant=other` }, field: 'redirect query' },
  {
    value: {
      ...config,
      serviceConfiguration: {
        authorizationEndpoint: 'https://identity.example.com/authorize',
        tokenEndpoint: 'http://identity.example.com/token',
      },
    },
    field: 'insecure token endpoint',
  },
]

describe('public client configuration', () => {
  it.each(invalidConfigs)('rejects unsafe or invalid configuration for $field', async ({ value }) => {
    expect(() => createClient(value)).toThrowError(AlefIdError)
    expect(() => createClient(value)).toThrowError(expect.objectContaining({ code: 'configuration_error' }))
  })

  it('forces native Authorization Code, S256 PKCE, nonce, and code exchange', async () => {
    const { client, appAuth } = createClient()
    appAuth.authorize.mockResolvedValue(authResult())

    await client.login({
      prompt: 'login',
      loginHint: 'person@example.com',
      prefersEphemeralSession: true,
      additionalParameters: { ui_locales: 'en' },
    })

    expect(appAuth.authorize).toHaveBeenCalledWith(expect.objectContaining({
      issuer: config.issuer,
      clientId: config.clientId,
      redirectUrl: config.redirectUrl,
      scopes: config.scopes,
      usePKCE: true,
      useNonce: true,
      skipCodeExchange: false,
      iosPrefersEphemeralSession: true,
      androidPrefersEphemeralSession: true,
      additionalParameters: {
        prompt: 'login',
        login_hint: 'person@example.com',
        ui_locales: 'en',
      },
    }))
    const nativeConfig = appAuth.authorize.mock.calls[0]?.[0]
    expect(nativeConfig).not.toHaveProperty('clientSecret')
    expect(nativeConfig).not.toHaveProperty('dangerouslyAllowInsecureHttpRequests')
  })

  it.each(['state', 'nonce', 'code_challenge', 'code_challenge_method', 'client_secret', 'redirect_uri'])(
    'rejects an attempt to substitute the protected %s parameter',
    async (parameter) => {
      const { client, appAuth } = createClient()
      await expect(client.login({ additionalParameters: { [parameter]: 'attacker-value' } }))
        .rejects.toMatchObject({ code: 'configuration_error' })
      expect(appAuth.authorize).not.toHaveBeenCalled()
    },
  )

  it('uses secure default scopes and a custom-scheme redirect when requested', async () => {
    const custom = createClient({
      issuer: 'https://identity.example.com',
      clientId: 'public-client',
      redirectUrl: 'com.example.app:/oauth2redirect',
    })
    custom.appAuth.authorize.mockResolvedValue(authResult({ refreshToken: '' }))
    await custom.client.login()
    expect(custom.appAuth.authorize.mock.calls[0]?.[0].scopes).toEqual(['openid', 'profile', 'email'])
    expect(custom.appAuth.authorize.mock.calls[0]?.[0].redirectUrl).toBe('com.example.app:/oauth2redirect')
  })

  it('sends the resolved ALEF locale as ui_locales and maps Dari to fa-AF', async () => {
    const localized = createClient({ ...config, locale: 'da' })
    localized.appAuth.authorize.mockResolvedValue(authResult())
    await localized.client.login()
    expect(localized.client.getLocale()).toBe('da')
    expect(localized.appAuth.authorize.mock.calls[0]?.[0].additionalParameters).toEqual({ ui_locales: 'fa-AF' })
  })
})
