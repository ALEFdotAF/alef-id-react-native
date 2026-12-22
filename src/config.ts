import type {
  AuthConfiguration,
  ResumePendingAuthorizeConfiguration,
  ServiceConfiguration,
} from 'react-native-app-auth'
import { AlefIdError } from './errors.js'
import { alefUiLocales, detectAlefLocale, type AlefLocale } from './locale.js'
import type { AlefIdConfig, AlefLoginOptions } from './types.js'

export interface NormalizedConfig {
  issuer: string
  clientId: string
  redirectUrl: string
  scopes: string[]
  serviceConfiguration?: ServiceConfiguration
  postLogoutRedirectUrl?: string
  keychainService?: string
  locale: AlefLocale
}

const protectedParameters = new Set([
  'client_id',
  'client_secret',
  'code_challenge',
  'code_challenge_method',
  'nonce',
  'redirect_uri',
  'response_type',
  'scope',
  'state',
])

function secureUrl(value: string, field: string, allowCustomScheme: boolean): string {
  let url: URL
  try {
    url = new URL(value)
  } catch (error: unknown) {
    throw new AlefIdError('configuration_error', `${field} must be an absolute URL.`, { cause: error })
  }
  const customScheme = allowCustomScheme && /^[a-z][a-z0-9+.-]*:$/i.test(url.protocol)
    && !['https:', 'http:', 'javascript:', 'data:', 'file:', 'blob:', 'about:'].includes(url.protocol)
  if ((url.protocol !== 'https:' && !customScheme) || url.username !== '' || url.password !== '' || url.hash !== '') {
    throw new AlefIdError('configuration_error', `${field} must use HTTPS or a private custom scheme without credentials or fragments.`)
  }
  if (!allowCustomScheme && (url.search !== '' || /\/$/.test(url.pathname) && url.pathname !== '/')) {
    throw new AlefIdError('configuration_error', `${field} must not contain a query or a trailing path slash.`)
  }
  if (allowCustomScheme && url.search !== '') {
    throw new AlefIdError('configuration_error', `${field} must not contain a query.`)
  }
  return allowCustomScheme ? url.href : url.href.replace(/\/$/, '')
}

function serviceConfiguration(value: ServiceConfiguration | undefined): ServiceConfiguration | undefined {
  if (value === undefined) return undefined
  const normalized: ServiceConfiguration = {
    authorizationEndpoint: secureUrl(value.authorizationEndpoint, 'authorizationEndpoint', false),
    tokenEndpoint: secureUrl(value.tokenEndpoint, 'tokenEndpoint', false),
  }
  if (value.revocationEndpoint !== undefined) {
    normalized.revocationEndpoint = secureUrl(value.revocationEndpoint, 'revocationEndpoint', false)
  }
  if (value.registrationEndpoint !== undefined) {
    normalized.registrationEndpoint = secureUrl(value.registrationEndpoint, 'registrationEndpoint', false)
  }
  if (value.endSessionEndpoint !== undefined) {
    normalized.endSessionEndpoint = secureUrl(value.endSessionEndpoint, 'endSessionEndpoint', false)
  }
  return normalized
}

export function normalizeConfig(config: AlefIdConfig): NormalizedConfig {
  if (typeof config.clientId !== 'string' || config.clientId.trim() === '') {
    throw new AlefIdError('configuration_error', 'clientId is required.')
  }
  if ('clientSecret' in config) {
    throw new AlefIdError('configuration_error', 'ALEF ID mobile clients are public and cannot contain a client secret.')
  }
  const scopes = [...(config.scopes ?? ['openid', 'profile', 'email'])]
  if (!scopes.includes('openid') || new Set(scopes).size !== scopes.length) {
    throw new AlefIdError('configuration_error', 'scopes must contain openid exactly once and no duplicates.')
  }
  const normalizedServiceConfiguration = serviceConfiguration(config.serviceConfiguration)
  return {
    issuer: secureUrl(config.issuer, 'issuer', false),
    clientId: config.clientId,
    redirectUrl: secureUrl(config.redirectUrl, 'redirectUrl', true),
    scopes,
    ...(normalizedServiceConfiguration === undefined
      ? {}
      : { serviceConfiguration: normalizedServiceConfiguration }),
    ...(config.postLogoutRedirectUrl === undefined
      ? {}
      : { postLogoutRedirectUrl: secureUrl(config.postLogoutRedirectUrl, 'postLogoutRedirectUrl', true) }),
    ...(config.keychainService === undefined ? {} : { keychainService: config.keychainService }),
    locale: detectAlefLocale(config.locale),
  }
}

export function additionalParameters(options: AlefLoginOptions): Record<string, string> | undefined {
  const parameters: Record<string, string> = { ...options.additionalParameters }
  for (const key of Object.keys(parameters)) {
    if (protectedParameters.has(key.toLowerCase())) {
      throw new AlefIdError('configuration_error', `additionalParameters cannot override ${key}.`)
    }
  }
  if (options.prompt !== undefined) parameters['prompt'] = options.prompt
  if (options.loginHint !== undefined) parameters['login_hint'] = options.loginHint
  return Object.keys(parameters).length === 0 ? undefined : parameters
}

export function authConfiguration(config: NormalizedConfig, options: AlefLoginOptions): AuthConfiguration {
  const parameters = additionalParameters(options)
  const localizedParameters = {
    ...(parameters ?? {}),
    ...(parameters?.['ui_locales'] === undefined ? { ui_locales: alefUiLocales(config.locale) } : {}),
  }
  return {
    issuer: config.issuer,
    ...(config.serviceConfiguration === undefined ? {} : { serviceConfiguration: config.serviceConfiguration }),
    clientId: config.clientId,
    redirectUrl: config.redirectUrl,
    scopes: [...config.scopes],
    additionalParameters: localizedParameters,
    usePKCE: true,
    useNonce: true,
    skipCodeExchange: false,
    ...(options.prefersEphemeralSession === undefined ? {} : {
      iosPrefersEphemeralSession: options.prefersEphemeralSession,
      androidPrefersEphemeralSession: options.prefersEphemeralSession,
    }),
    ...(options.iosCustomBrowser === undefined ? {} : { iosCustomBrowser: options.iosCustomBrowser }),
    ...(options.androidAllowCustomBrowsers === undefined
      ? {}
      : { androidAllowCustomBrowsers: [...options.androidAllowCustomBrowsers] }),
    ...(options.androidTrustedWebActivity === undefined
      ? {}
      : { androidTrustedWebActivity: options.androidTrustedWebActivity }),
    ...(options.warmAndPrefetchChrome === undefined ? {} : { warmAndPrefetchChrome: options.warmAndPrefetchChrome }),
    ...(options.connectionTimeoutSeconds === undefined
      ? {}
      : { connectionTimeoutSeconds: options.connectionTimeoutSeconds }),
  }
}

export function resumeConfiguration(options: AlefLoginOptions): ResumePendingAuthorizeConfiguration {
  const parameters = additionalParameters(options)
  return parameters === undefined ? {} : { additionalParameters: parameters }
}

export function normalizePostLogoutRedirect(value: string): string {
  return secureUrl(value, 'postLogoutRedirectUrl', true)
}
