import { AlefIdError } from './errors.js'
import type { AlefIdErrorCode } from './errors.js'

function nativeCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined
  const code = error.code
  return typeof code === 'string' ? code : undefined
}

function safeProviderError(value: string | undefined): string | undefined {
  return value !== undefined && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : undefined
}

export function mapNativeError(
  error: unknown,
  fallbackCode: AlefIdErrorCode,
  message: string,
): AlefIdError {
  if (error instanceof AlefIdError) return error
  const code = nativeCode(error)
  const originalMessage = error instanceof Error ? error.message : ''
  const mappedCode = code === 'access_denied'
    ? 'authorization_denied'
    : /cancel(?:ed|led)/i.test(originalMessage)
      ? 'cancelled'
      : fallbackCode
  const providerError = safeProviderError(code)
  return new AlefIdError(mappedCode, mappedCode === 'cancelled' ? 'ALEF sign-in was cancelled.' : message, {
    cause: error,
    ...(providerError === undefined ? {} : { providerError }),
  })
}

export function isInvalidGrant(error: unknown): boolean {
  return nativeCode(error) === 'invalid_grant'
}
