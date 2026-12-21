import {
  AlefIdClient,
  AlefIdError,
  type AlefAuthSession,
  type AlefIdConfig,
  type AlefProfile,
} from '@alefdotaf/react-native-id'

const config = {
  issuer: 'https://id.api.alef.af',
  clientId: 'packed-consumer',
  redirectUrl: 'com.example.app:/oauth2redirect',
  scopes: ['openid', 'offline_access'],
} satisfies AlefIdConfig

const client = new AlefIdClient(config)
const session: AlefAuthSession = await client.login()
if (session.accessToken !== 'fixture-access-token' || 'refreshToken' in session) {
  throw new Error('The packed SDK exposed an invalid session or refresh credential.')
}
await client.logout({ revoke: false })
if (client.getSession() !== null) throw new Error('The packed SDK did not clear local logout state.')
if (!(new AlefIdError('cancelled', 'Cancelled.') instanceof Error)) {
  throw new Error('The packed error declaration/runtime is invalid.')
}
const profileSubject = (profile: AlefProfile): string => profile.sub
void profileSubject
console.log('Packed TypeScript consumer: clean install, declarations, ESM import, login, and local logout passed without network access.')
