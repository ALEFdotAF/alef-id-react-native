export interface ServiceConfiguration {
  authorizationEndpoint: string
  tokenEndpoint: string
  revocationEndpoint?: string
  registrationEndpoint?: string
  endSessionEndpoint?: string
}
export interface BaseAuthConfiguration {
  issuer?: string
  serviceConfiguration?: ServiceConfiguration
  clientId: string
}
export interface AuthConfiguration extends BaseAuthConfiguration {
  scopes: string[]
  redirectUrl: string
  additionalParameters?: Record<string, string>
  useNonce?: boolean
  usePKCE?: boolean
  skipCodeExchange?: boolean
  iosCustomBrowser?: 'safari' | 'chrome' | 'opera' | 'firefox'
  androidAllowCustomBrowsers?: string[]
  androidTrustedWebActivity?: boolean
  warmAndPrefetchChrome?: boolean
  connectionTimeoutSeconds?: number
  iosPrefersEphemeralSession?: boolean
  androidPrefersEphemeralSession?: boolean
}
export interface AuthorizeResult {
  accessToken: string
  accessTokenExpirationDate: string
  authorizeAdditionalParameters?: Record<string, string>
  tokenAdditionalParameters?: Record<string, string>
  idToken: string
  refreshToken: string
  tokenType: string
  scopes: string[]
  authorizationCode: string
  codeVerifier?: string
}
export interface RefreshResult {
  accessToken: string
  accessTokenExpirationDate: string
  additionalParameters?: Record<string, string>
  idToken: string
  refreshToken: string | null
  tokenType: string
}
export interface RefreshConfiguration { refreshToken: string }
export interface RevokeConfiguration {
  tokenToRevoke: string
  sendClientId?: boolean
  includeBasicAuth?: boolean
}
export interface ResumePendingAuthorizeConfiguration {
  additionalParameters?: Record<string, string>
}
export type EndSessionConfiguration = BaseAuthConfiguration
export interface EndSessionResult {
  idTokenHint: string
  postLogoutRedirectUri: string
  state: string
}
export declare function authorize(config: AuthConfiguration): Promise<AuthorizeResult>
export declare function resumePendingAuthorize(config?: ResumePendingAuthorizeConfiguration): Promise<AuthorizeResult | null>
export declare function refresh(config: AuthConfiguration, refreshConfig: RefreshConfiguration): Promise<RefreshResult>
export declare function revoke(config: BaseAuthConfiguration, revokeConfig: RevokeConfiguration): Promise<void>
export declare function logout(config: EndSessionConfiguration, logoutConfig: {
  idToken: string
  postLogoutRedirectUrl: string
}): Promise<EndSessionResult>
