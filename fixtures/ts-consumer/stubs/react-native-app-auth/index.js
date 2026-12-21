export async function authorize() {
  return {
    accessToken: 'fixture-access-token',
    accessTokenExpirationDate: '2027-01-01T00:00:00.000Z',
    idToken: 'fixture-id-token',
    refreshToken: 'fixture-refresh-token',
    tokenType: 'Bearer',
    scopes: ['openid', 'offline_access'],
    authorizationCode: '',
  }
}
export async function resumePendingAuthorize() { return null }
export async function refresh() {
  return {
    accessToken: 'fixture-access-token',
    accessTokenExpirationDate: '2027-01-01T00:00:00.000Z',
    idToken: 'fixture-id-token',
    refreshToken: null,
    tokenType: 'Bearer',
  }
}
export async function revoke() {}
export async function logout() {
  return { idTokenHint: 'fixture-id-token', postLogoutRedirectUri: '', state: 'fixture-state' }
}
