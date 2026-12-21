import { vi } from 'vitest'
import type { AuthorizeResult } from 'react-native-app-auth'
import { AlefIdClient } from '../src/AlefIdClient.js'
import type { AlefIdConfig, AppAuthAdapter, RefreshTokenStore } from '../src/types.js'

export const config: AlefIdConfig = {
  issuer: 'https://identity.example.com',
  clientId: 'native-public-client',
  redirectUrl: 'https://login.example.com/oauth/callback',
  scopes: ['openid', 'profile', 'email', 'offline_access'],
}

export function authResult(overrides: Partial<AuthorizeResult> = {}): AuthorizeResult {
  return {
    accessToken: 'access-token',
    accessTokenExpirationDate: '2027-01-01T00:00:00.000Z',
    idToken: 'id-token',
    refreshToken: 'refresh-token',
    tokenType: 'Bearer',
    scopes: ['openid', 'profile'],
    authorizationCode: '',
    ...overrides,
  }
}

export function createClient(clientConfig: AlefIdConfig = config) {
  const appAuth = {
    authorize: vi.fn<AppAuthAdapter['authorize']>(),
    resumePendingAuthorize: vi.fn<AppAuthAdapter['resumePendingAuthorize']>(),
    refresh: vi.fn<AppAuthAdapter['refresh']>(),
    revoke: vi.fn<AppAuthAdapter['revoke']>(),
    logout: vi.fn<AppAuthAdapter['logout']>(),
  }
  let credential: string | null = null
  const refreshTokenStore = {
    get: vi.fn<RefreshTokenStore['get']>(async () => credential),
    set: vi.fn<RefreshTokenStore['set']>(async (token: string) => {
      credential = token
    }),
    clear: vi.fn<RefreshTokenStore['clear']>(async () => {
      credential = null
    }),
  }
  const fetchMock = vi.fn<typeof fetch>()
  const client = new AlefIdClient(clientConfig, {
    appAuth,
    refreshTokenStore,
    fetch: fetchMock,
  })

  return {
    client,
    appAuth,
    refreshTokenStore,
    fetchMock,
    getCredential: () => credential,
  }
}

export function discovery() {
  return {
    issuer: config.issuer,
    authorization_endpoint: `${config.issuer}/authorize`,
    token_endpoint: `${config.issuer}/token`,
    userinfo_endpoint: `${config.issuer}/userinfo`,
    revocation_endpoint: `${config.issuer}/revoke`,
    end_session_endpoint: `${config.issuer}/logout`,
  }
}

export function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}
