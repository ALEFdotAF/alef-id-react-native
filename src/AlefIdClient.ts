import type {
  AuthorizeResult,
  BaseAuthConfiguration,
  EndSessionConfiguration,
  RefreshResult,
} from 'react-native-app-auth'
import { defaultAppAuthAdapter } from './adapters.js'
import {
  authConfiguration,
  normalizeConfig,
  normalizePostLogoutRedirect,
  resumeConfiguration,
} from './config.js'
import type { NormalizedConfig } from './config.js'
import { AlefIdError } from './errors.js'
import { isInvalidGrant, mapNativeError } from './native-error.js'
import { discoverUserInfo, requestProfile } from './profile.js'
import { KeychainRefreshTokenStore } from './storage.js'
import type {
  AlefAuthSession,
  AlefIdClientDependencies,
  AlefIdConfig,
  AlefLoginOptions,
  AlefLogoutOptions,
  AlefProfile,
  AlefProfileOptions,
  AlefRevokeOptions,
  AppAuthAdapter,
  RefreshTokenStore,
} from './types.js'

function storageError(error: unknown): AlefIdError {
  if (error instanceof AlefIdError && error.code === 'storage_error') return error
  return new AlefIdError('storage_error', 'Secure credential storage is unavailable.', { cause: error })
}

function validSession(result: AuthorizeResult | RefreshResult, scopes: readonly string[], previousIdToken?: string): AlefAuthSession {
  if (typeof result.accessToken !== 'string' || result.accessToken === ''
    || typeof result.accessTokenExpirationDate !== 'string'
    || !Number.isFinite(Date.parse(result.accessTokenExpirationDate))
    || typeof result.tokenType !== 'string' || result.tokenType === '') {
    throw new AlefIdError('invalid_token_response', 'ALEF ID returned an invalid native token response.')
  }
  const idToken = typeof result.idToken === 'string' && result.idToken !== '' ? result.idToken : previousIdToken
  return {
    accessToken: result.accessToken,
    accessTokenExpirationDate: result.accessTokenExpirationDate,
    ...(idToken === undefined ? {} : { idToken }),
    tokenType: result.tokenType,
    scopes: [...scopes],
  }
}

function singleParameter(url: URL, name: string): string | undefined {
  const values = url.searchParams.getAll(name)
  if (values.length > 1) {
    throw new AlefIdError('invalid_callback', `The callback contains duplicate ${name} parameters.`)
  }
  return values[0]
}

export class AlefIdClient {
  private readonly config: NormalizedConfig
  private readonly appAuth: AppAuthAdapter
  private readonly refreshTokenStore: RefreshTokenStore
  private readonly fetchImplementation: typeof fetch
  private session: AlefAuthSession | undefined
  private refreshCredential: string | undefined
  private pendingLogin: Promise<AlefAuthSession> | undefined
  private pendingAuthorization: Promise<AuthorizeResult> | undefined
  private pendingRefresh: Promise<AlefAuthSession> | undefined
  private discoveryPromise: Promise<string> | undefined

  constructor(config: AlefIdConfig, dependencies: AlefIdClientDependencies = {}) {
    this.config = normalizeConfig(config)
    this.appAuth = dependencies.appAuth ?? defaultAppAuthAdapter
    this.refreshTokenStore = dependencies.refreshTokenStore
      ?? new KeychainRefreshTokenStore(this.config.keychainService)
    const fetchImplementation = dependencies.fetch ?? globalThis.fetch?.bind(globalThis)
    if (typeof fetchImplementation !== 'function') {
      throw new AlefIdError('configuration_error', 'A Fetch API implementation is required for UserInfo.')
    }
    this.fetchImplementation = fetchImplementation
  }

  getSession(): AlefAuthSession | null {
    return this.session === undefined ? null : { ...this.session, scopes: [...this.session.scopes] }
  }

  getLocale(): string {
    return this.config.locale
  }

  async login(options: AlefLoginOptions = {}): Promise<AlefAuthSession> {
    if (this.pendingLogin !== undefined) return this.pendingLogin
    const authorization = this.appAuth.authorize(authConfiguration(this.config, options))
    const pending = this.completeLogin(authorization)
    this.pendingAuthorization = authorization
    this.pendingLogin = pending
    try {
      return await pending
    } finally {
      if (this.pendingLogin === pending) {
        this.pendingLogin = undefined
        this.pendingAuthorization = undefined
      }
    }
  }

  async handleCallback(callbackUrl?: string | URL, options: AlefLoginOptions = {}): Promise<AlefAuthSession | null> {
    const state = callbackUrl === undefined ? undefined : this.validateCallback(callbackUrl)
    if (this.pendingLogin !== undefined && this.pendingAuthorization !== undefined) {
      const result = await this.pendingAuthorization
      const session = await this.pendingLogin
      await this.validateReturnedState(result, state)
      return session
    }
    let result: AuthorizeResult | null
    try {
      result = await this.appAuth.resumePendingAuthorize(resumeConfiguration(options))
    } catch (error: unknown) {
      throw mapNativeError(error, 'authentication_failed', 'Could not resume ALEF ID authorization.')
    }
    if (result === null) return null
    const session = await this.acceptAuthorization(result)
    await this.validateReturnedState(result, state)
    return session
  }

  async restoreSession(): Promise<AlefAuthSession | null> {
    if (this.session !== undefined) return this.getSession()
    if (await this.readRefreshCredential() === null) return null
    return this.refresh()
  }

  async refresh(): Promise<AlefAuthSession> {
    if (this.pendingRefresh !== undefined) return this.pendingRefresh
    const pending = this.performRefresh()
    this.pendingRefresh = pending
    try {
      return await pending
    } finally {
      if (this.pendingRefresh === pending) this.pendingRefresh = undefined
    }
  }

  async getProfile(options: AlefProfileOptions = {}): Promise<AlefProfile> {
    const accessToken = this.session?.accessToken
    if (accessToken === undefined) {
      throw new AlefIdError('missing_token', 'Sign in or restore a session before requesting a profile.')
    }
    if (this.discoveryPromise === undefined) {
      const pending = discoverUserInfo(this.config.issuer, this.fetchImplementation, options.signal)
        .then((metadata) => metadata.userinfoEndpoint)
      this.discoveryPromise = pending
      try {
        await pending
      } catch (error: unknown) {
        if (this.discoveryPromise === pending) this.discoveryPromise = undefined
        throw error
      }
    }
    const endpoint = await this.discoveryPromise
    return requestProfile(endpoint, accessToken, this.fetchImplementation, options.signal)
  }

  async revoke(options: AlefRevokeOptions = {}): Promise<void> {
    const token = options.token ?? await this.readRefreshCredential() ?? this.session?.accessToken
    if (token === undefined || token === '') {
      throw new AlefIdError('missing_token', 'There is no token available to revoke.')
    }
    try {
      await this.appAuth.revoke(this.baseConfiguration(), {
        tokenToRevoke: token,
        sendClientId: true,
        includeBasicAuth: false,
      })
    } catch (error: unknown) {
      throw mapNativeError(error, 'revocation_failed', 'ALEF ID token revocation failed.')
    }
  }

  async logout(options: AlefLogoutOptions = {}): Promise<void> {
    let failure: AlefIdError | undefined
    const idToken = this.session?.idToken
    const accessToken = this.session?.accessToken
    let storedCredential: string | null = null
    try {
      storedCredential = await this.readRefreshCredential()
    } catch (error: unknown) {
      failure = storageError(error)
    }

    if (options.revoke !== false) {
      const token = storedCredential ?? accessToken
      if (token !== undefined) {
        try {
          await this.appAuth.revoke(this.baseConfiguration(), {
            tokenToRevoke: token,
            sendClientId: true,
            includeBasicAuth: false,
          })
        } catch (error: unknown) {
          failure ??= mapNativeError(error, 'revocation_failed', 'ALEF ID token revocation failed.')
        }
      }
    }

    if (options.endSession === true) {
      const postLogoutRedirectUrl = options.postLogoutRedirectUrl ?? this.config.postLogoutRedirectUrl
      if (idToken === undefined || postLogoutRedirectUrl === undefined) {
        failure ??= new AlefIdError(
          'configuration_error',
          'Central logout requires an ID token and postLogoutRedirectUrl.',
        )
      } else {
        try {
          await this.appAuth.logout(this.endSessionConfiguration(), {
            idToken,
            postLogoutRedirectUrl: normalizePostLogoutRedirect(postLogoutRedirectUrl),
          })
        } catch (error: unknown) {
          failure ??= mapNativeError(error, 'logout_failed', 'ALEF ID central logout failed.')
        }
      }
    }

    try {
      await this.clearLocal()
    } catch (error: unknown) {
      failure ??= storageError(error)
    }
    if (failure !== undefined) throw failure
  }

  private async completeLogin(authorization: Promise<AuthorizeResult>): Promise<AlefAuthSession> {
    let result: AuthorizeResult
    try {
      result = await authorization
    } catch (error: unknown) {
      throw mapNativeError(error, 'authentication_failed', 'ALEF ID authorization failed.')
    }
    return this.acceptAuthorization(result)
  }

  private async acceptAuthorization(result: AuthorizeResult): Promise<AlefAuthSession> {
    if (!Array.isArray(result.scopes) || result.scopes.some((scope) => typeof scope !== 'string')) {
      throw new AlefIdError('invalid_token_response', 'ALEF ID returned invalid granted scopes.')
    }
    if (result.scopes.length > 0 && !result.scopes.includes('openid')) {
      throw new AlefIdError('invalid_token_response', 'ALEF ID returned granted scopes without openid.')
    }
    if (typeof result.idToken !== 'string' || result.idToken === '') {
      throw new AlefIdError('invalid_token_response', 'ALEF ID returned an authorization response without an ID token.')
    }
    const session = validSession(result, result.scopes)
    const refreshToken = typeof result.refreshToken === 'string' && result.refreshToken !== ''
      ? result.refreshToken
      : null
    await this.replaceRefreshCredential(refreshToken)
    this.session = session
    return this.getSession() as AlefAuthSession
  }

  private async performRefresh(): Promise<AlefAuthSession> {
    const refreshToken = await this.readRefreshCredential()
    if (refreshToken === null) {
      throw new AlefIdError('missing_refresh_token', 'No securely stored ALEF ID refresh credential is available.')
    }
    const previous = this.session
    try {
      const result = await this.appAuth.refresh(authConfiguration(this.config, {}), { refreshToken })
      if (result.refreshToken !== null && result.refreshToken === '') {
        throw new AlefIdError('invalid_token_response', 'ALEF ID returned an empty rotated refresh credential.')
      }
      const session = validSession(result, previous?.scopes ?? this.config.scopes, previous?.idToken)
      if (result.refreshToken !== null) await this.writeRefreshCredential(result.refreshToken)
      this.refreshCredential = result.refreshToken ?? refreshToken
      this.session = session
      return this.getSession() as AlefAuthSession
    } catch (error: unknown) {
      if (isInvalidGrant(error)) await this.clearLocal()
      throw mapNativeError(error, 'refresh_failed', 'ALEF ID token refresh failed.')
    }
  }

  private async readRefreshCredential(): Promise<string | null> {
    if (this.refreshCredential !== undefined) return this.refreshCredential
    try {
      return await this.refreshTokenStore.get()
    } catch (error: unknown) {
      throw storageError(error)
    }
  }

  private async writeRefreshCredential(token: string): Promise<void> {
    try {
      await this.refreshTokenStore.set(token)
    } catch (error: unknown) {
      throw storageError(error)
    }
  }

  private async replaceRefreshCredential(token: string | null): Promise<void> {
    if (token === null) {
      try {
        await this.refreshTokenStore.clear()
      } catch (error: unknown) {
        throw storageError(error)
      }
    } else {
      await this.writeRefreshCredential(token)
    }
    this.refreshCredential = token ?? undefined
  }

  private async clearLocal(): Promise<void> {
    this.session = undefined
    this.refreshCredential = undefined
    await this.refreshTokenStore.clear()
  }

  private validateCallback(value: string | URL): string {
    let callback: URL
    try {
      callback = new URL(value)
    } catch (error: unknown) {
      throw new AlefIdError('invalid_callback', 'The ALEF ID callback URL is invalid.', { cause: error })
    }
    const callbackBase = new URL(callback.href)
    callbackBase.search = ''
    callbackBase.hash = ''
    if (callback.hash !== '' || callbackBase.href !== this.config.redirectUrl) {
      throw new AlefIdError('invalid_callback', 'The callback does not match the registered ALEF ID redirect URL.')
    }
    const states = callback.searchParams.getAll('state')
    const state = states[0]
    if (states.length !== 1 || state === undefined || state === '') {
      throw new AlefIdError('invalid_state', 'The callback must contain exactly one non-empty state.')
    }
    const providerError = singleParameter(callback, 'error')
    if (providerError !== undefined) {
      throw new AlefIdError('authorization_denied', 'ALEF ID authorization was denied or failed.', {
        ...( /^[A-Za-z0-9_-]{1,128}$/.test(providerError) ? { providerError } : {}),
      })
    }
    return state
  }

  private async validateReturnedState(result: AuthorizeResult, state: string | undefined): Promise<void> {
    const returnedState = result.authorizeAdditionalParameters?.['state']
    if (state !== undefined && returnedState !== undefined && returnedState !== state) {
      throw new AlefIdError('invalid_state', 'The native authorization state does not match the callback.')
    }
  }

  private baseConfiguration(): BaseAuthConfiguration {
    return {
      issuer: this.config.issuer,
      ...(this.config.serviceConfiguration === undefined
        ? {}
        : { serviceConfiguration: this.config.serviceConfiguration }),
      clientId: this.config.clientId,
    }
  }

  private endSessionConfiguration(): EndSessionConfiguration {
    return this.baseConfiguration()
  }
}
