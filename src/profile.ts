import { AlefIdError } from './errors.js'
import type { AlefProfile } from './types.js'

interface DiscoveryMetadata {
  userinfoEndpoint: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertSecureResponseUrl(
  response: Response,
  expectedUrl: string,
  code: 'invalid_metadata' | 'userinfo_failed',
  message: string,
): void {
  if (typeof response.url !== 'string' || response.url === '') return
  let actual: URL
  let expected: URL
  try {
    actual = new URL(response.url)
    expected = new URL(expectedUrl)
  } catch (error: unknown) {
    throw new AlefIdError(code, message, { cause: error })
  }
  if (actual.protocol !== 'https:' || actual.username !== '' || actual.password !== ''
    || actual.origin !== expected.origin) {
    throw new AlefIdError(code, message)
  }
}

async function responseJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch (error: unknown) {
    throw new AlefIdError('invalid_metadata', 'ALEF ID returned an invalid JSON response.', { cause: error })
  }
}

export async function discoverUserInfo(
  issuer: string,
  fetchImplementation: typeof fetch,
  signal: AbortSignal | undefined,
): Promise<DiscoveryMetadata> {
  let response: Response
  try {
    response = await fetchImplementation(`${issuer}/.well-known/openid-configuration`, {
      headers: { Accept: 'application/json' },
      ...(signal === undefined ? {} : { signal }),
    })
  } catch (error: unknown) {
    throw new AlefIdError('discovery_error', 'Could not load ALEF ID discovery metadata.', { cause: error })
  }
  if (!response.ok) {
    throw new AlefIdError('discovery_error', 'Could not load ALEF ID discovery metadata.', { status: response.status })
  }
  assertSecureResponseUrl(
    response,
    `${issuer}/.well-known/openid-configuration`,
    'invalid_metadata',
    'ALEF ID discovery metadata failed issuer or endpoint validation.',
  )
  const metadata = await responseJson(response)
  if (!isRecord(metadata) || typeof metadata['issuer'] !== 'string' || typeof metadata['userinfo_endpoint'] !== 'string') {
    throw new AlefIdError('invalid_metadata', 'ALEF ID discovery metadata is incomplete.')
  }
  let metadataIssuer: string
  let userinfo: URL
  try {
    metadataIssuer = new URL(metadata['issuer']).href.replace(/\/$/, '')
    userinfo = new URL(metadata['userinfo_endpoint'])
  } catch (error: unknown) {
    throw new AlefIdError('invalid_metadata', 'ALEF ID discovery metadata contains an invalid URL.', { cause: error })
  }
  if (metadataIssuer !== issuer || userinfo.protocol !== 'https:' || userinfo.username !== ''
    || userinfo.password !== '' || userinfo.hash !== '') {
    throw new AlefIdError('invalid_metadata', 'ALEF ID discovery metadata failed issuer or endpoint validation.')
  }
  return { userinfoEndpoint: userinfo.href }
}

export async function requestProfile(
  endpoint: string,
  accessToken: string,
  fetchImplementation: typeof fetch,
  signal: AbortSignal | undefined,
): Promise<AlefProfile> {
  let response: Response
  try {
    response = await fetchImplementation(endpoint, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      ...(signal === undefined ? {} : { signal }),
    })
  } catch (error: unknown) {
    throw new AlefIdError('userinfo_failed', 'Could not load the ALEF ID profile.', { cause: error })
  }
  if (!response.ok) {
    throw new AlefIdError('userinfo_failed', 'Could not load the ALEF ID profile.', { status: response.status })
  }
  assertSecureResponseUrl(
    response,
    endpoint,
    'userinfo_failed',
    'ALEF ID returned a profile from an unexpected endpoint.',
  )
  let profile: unknown
  try {
    profile = await response.json()
  } catch (error: unknown) {
    throw new AlefIdError('userinfo_failed', 'ALEF ID returned an invalid profile response.', { cause: error })
  }
  if (!isRecord(profile) || typeof profile['sub'] !== 'string' || profile['sub'] === '') {
    throw new AlefIdError('userinfo_failed', 'ALEF ID returned a profile without a valid subject.')
  }
  return { ...profile, sub: profile['sub'] } as AlefProfile
}
