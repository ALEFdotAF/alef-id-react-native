export type AlefIdErrorCode =
  | 'configuration_error'
  | 'cancelled'
  | 'authorization_denied'
  | 'authentication_failed'
  | 'invalid_callback'
  | 'invalid_state'
  | 'invalid_token_response'
  | 'missing_token'
  | 'missing_refresh_token'
  | 'discovery_error'
  | 'invalid_metadata'
  | 'userinfo_failed'
  | 'refresh_failed'
  | 'revocation_failed'
  | 'logout_failed'
  | 'storage_error'

export interface AlefIdErrorOptions {
  cause?: unknown
  status?: number
  providerError?: string
}

export class AlefIdError extends Error {
  readonly code: AlefIdErrorCode
  readonly status: number | undefined
  readonly providerError: string | undefined

  constructor(code: AlefIdErrorCode, message: string, options: AlefIdErrorOptions = {}) {
    super(message, { cause: options.cause })
    this.name = 'AlefIdError'
    this.code = code
    this.status = options.status
    this.providerError = options.providerError
  }
}
