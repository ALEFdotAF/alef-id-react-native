import type {
  AuthConfiguration,
  AuthorizeResult,
  BaseAuthConfiguration,
  EndSessionConfiguration,
  EndSessionResult,
  RefreshConfiguration,
  RefreshResult,
  ResumePendingAuthorizeConfiguration,
  RevokeConfiguration,
  ServiceConfiguration,
} from 'react-native-app-auth'

export type AlefScope = 'openid' | 'profile' | 'email' | 'phone' | 'picture' | 'offline_access'
export type AlefServiceConfiguration = ServiceConfiguration

export interface AlefIdConfig {
  issuer: string
  clientId: string
  redirectUrl: string
  scopes?: readonly AlefScope[]
  serviceConfiguration?: AlefServiceConfiguration
  postLogoutRedirectUrl?: string
  keychainService?: string
  /** ALEF display locale. `da` is Dari. Unsupported values fall back to English. */
  locale?: string
}

export interface AlefLoginOptions {
  prompt?: 'none' | 'login' | 'consent' | 'select_account'
  loginHint?: string
  additionalParameters?: Readonly<Record<string, string>>
  prefersEphemeralSession?: boolean
  iosCustomBrowser?: AuthConfiguration['iosCustomBrowser']
  androidAllowCustomBrowsers?: AuthConfiguration['androidAllowCustomBrowsers']
  androidTrustedWebActivity?: boolean
  warmAndPrefetchChrome?: boolean
  connectionTimeoutSeconds?: number
}

export interface AlefAuthSession {
  accessToken: string
  accessTokenExpirationDate: string
  idToken?: string
  tokenType: string
  scopes: readonly string[]
}

export interface AlefProfile {
  sub: string
  name?: string
  preferred_username?: string
  picture?: string
  email?: string
  email_verified?: boolean
  phone_number?: string
  phone_number_verified?: boolean
  locale?: string
  updated_at?: number
  [claim: string]: unknown
}

export interface AlefProfileOptions {
  signal?: AbortSignal
}

export interface AlefRevokeOptions {
  token?: string
}

export interface AlefLogoutOptions {
  revoke?: boolean
  endSession?: boolean
  postLogoutRedirectUrl?: string
}

export interface AppAuthAdapter {
  authorize(config: AuthConfiguration): Promise<AuthorizeResult>
  resumePendingAuthorize(config?: ResumePendingAuthorizeConfiguration): Promise<AuthorizeResult | null>
  refresh(config: AuthConfiguration, refreshConfig: RefreshConfiguration): Promise<RefreshResult>
  revoke(config: BaseAuthConfiguration, revokeConfig: RevokeConfiguration): Promise<void>
  logout(config: EndSessionConfiguration, logoutConfig: {
    idToken: string
    postLogoutRedirectUrl: string
  }): Promise<EndSessionResult>
}

export interface RefreshTokenStore {
  get(): Promise<string | null>
  set(token: string): Promise<void>
  clear(): Promise<void>
}

export interface AlefIdClientDependencies {
  appAuth?: AppAuthAdapter
  refreshTokenStore?: RefreshTokenStore
  fetch?: typeof globalThis.fetch
}
