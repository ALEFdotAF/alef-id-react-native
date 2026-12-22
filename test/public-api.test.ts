import { describe, expect, it } from 'vitest'
import * as sdk from '../src/index.js'

describe('public API', () => {
  it('exports the client, error, secure store, and branded component', () => {
    expect(sdk.AlefIdClient).toBeTypeOf('function')
    expect(sdk.AlefIdError).toBeTypeOf('function')
    expect(sdk.KeychainRefreshTokenStore).toBeTypeOf('function')
    expect(sdk.ContinueWithAlefButton).toBeTypeOf('function')
    expect(sdk.resolveAlefLocale).toBeTypeOf('function')
    expect(sdk.detectAlefLocale).toBeTypeOf('function')
  })
})
