import { useEffect, useState } from 'react'
import { Linking, Text, View } from 'react-native'
import {
  AlefIdClient,
  ContinueWithAlefButton,
  type AlefProfile,
  type AlefAuthSession,
} from '@alefdotaf/react-native-id'

const alef = new AlefIdClient({
  issuer: 'https://id.api.alef.af',
  clientId: 'your-public-native-client-id',
  redirectUrl: 'https://alef.af/oauth/callback',
  postLogoutRedirectUrl: 'https://alef.af/signed-out',
  scopes: ['openid', 'profile', 'email', 'offline_access'],
  keychainService: 'af.alef.app.alef.refresh',
})

// ContinueWithAlefButton detects the device language among en, ps, da, ru, and zh-CN,
// falls back to English, and lets the user pick a language. Pass locale="da" for Dari.

export function AccountScreen() {
  const [session, setSession] = useState<AlefAuthSession | null>(alef.getSession())
  const [profile, setProfile] = useState<AlefProfile | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    void alef.handleCallback().then(async (recovered) => {
      const restored = recovered ?? await alef.restoreSession()
      if (restored !== null) setSession(restored)
    }).catch(() => setMessage('Could not restore ALEF sign-in. Please try again.'))

    const subscription = Linking.addEventListener('url', ({ url }) => {
      void alef.handleCallback(url).then((result) => {
        if (result !== null) setSession(result)
      }).catch(() => setMessage('ALEF sign-in failed. Please try again.'))
    })
    return () => subscription.remove()
  }, [])

  const loadProfile = async (): Promise<void> => {
    try {
      setProfile(await alef.getProfile())
      setMessage(null)
    } catch {
      setMessage('Could not load the ALEF profile.')
    }
  }

  return (
    <View>
      <ContinueWithAlefButton
        client={alef}
        onSuccess={(result) => {
          setSession(result)
          setMessage(null)
        }}
        onError={(error) => {
          setMessage('code' in error && error.code === 'cancelled'
            ? 'Sign-in was cancelled.'
            : 'ALEF sign-in failed. Please try again.')
        }}
      />
      {session === null ? <Text>You are not signed in.</Text> : <Text>Signed in with ALEF.</Text>}
      {profile === null ? null : <Text>{profile.name ?? profile.sub}</Text>}
      <Text accessibilityRole="button" onPress={() => void loadProfile()}>Load profile</Text>
      <Text accessibilityRole="button" onPress={() => {
        void alef.refresh().then(setSession).catch(() => setMessage('Session refresh failed.'))
      }}>Refresh session</Text>
      <Text accessibilityRole="button" onPress={() => {
        void alef.logout({ endSession: true }).finally(() => {
          setSession(null)
          setProfile(null)
        }).catch(() => setMessage('Remote logout failed; local sign-out completed.'))
      }}>Sign out</Text>
      {message === null ? null : <Text accessibilityLiveRegion="polite">{message}</Text>}
    </View>
  )
}
