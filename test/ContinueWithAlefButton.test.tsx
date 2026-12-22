import { act, create } from 'react-test-renderer'
import type { ReactElement } from 'react'
import type { ReactTestRenderer } from 'react-test-renderer'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ContinueWithAlefButton } from '../src/ContinueWithAlefButton.js'
import type { AlefIdClient } from '../src/AlefIdClient.js'
import type { AlefAuthSession, AlefProfile } from '../src/types.js'

const session: AlefAuthSession = {
  accessToken: 'access-token',
  accessTokenExpirationDate: '2027-01-01T00:00:00.000Z',
  idToken: 'id-token',
  tokenType: 'Bearer',
  scopes: ['openid'],
}

const profile: AlefProfile = {
  sub: 'user-123',
  name: 'Alef User',
  email: 'user@example.com',
}

function clientWithLogin(login: ReturnType<typeof vi.fn>, overrides: Record<string, unknown> = {}): AlefIdClient {
  return { login, ...overrides } as unknown as AlefIdClient
}

function render(element: ReactElement): ReactTestRenderer {
  let renderer: ReactTestRenderer | undefined
  act(() => {
    renderer = create(element)
  })
  if (renderer === undefined) throw new Error('Test renderer did not mount.')
  return renderer
}

interface TestPressableProps {
  accessibilityRole: string
  accessibilityLabel: string
  accessibilityHint: string
  accessibilityState: { disabled: boolean, busy: boolean }
  disabled: boolean
  onPress: () => void
  style: (state: { pressed: boolean }) => unknown[]
}

function pressable(renderer: ReactTestRenderer, label?: string): { props: TestPressableProps } {
  const matches = renderer.root.findAll((node) => node.props['accessibilityRole'] === 'button' && (label === undefined || node.props['accessibilityLabel'] === label))
  if (matches.length === 0) throw new Error('Button not found.')
  return matches[0] as unknown as { props: TestPressableProps }
}

function texts(renderer: ReactTestRenderer): string {
  return renderer.root
    .findAll((node) => String(node.type) === 'Text')
    .map((node) => node.children.join(''))
    .join(' | ')
}

describe('ContinueWithAlefButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders an accessible branded button with a 48-point minimum target', () => {
    const renderer = render(<ContinueWithAlefButton client={clientWithLogin(vi.fn())} locale="en" />)
    const button = pressable(renderer)
    expect(button.props.accessibilityRole).toBe('button')
    expect(button.props.accessibilityLabel).toBe('Continue with ALEF')
    expect(button.props.accessibilityHint).toBe('Opens ALEF ID in the system browser.')
    expect(button.props.accessibilityState).toEqual({ disabled: false, busy: false })
    const style = button.props.style({ pressed: false }).flat(Infinity)
    expect(style).toContainEqual(expect.objectContaining({ minHeight: 48 }))
    expect(renderer.root.findAll((node) => String(node.type) === 'Text' && node.children.includes('Continue with ALEF'))).toHaveLength(1)
    expect(renderer.root.findAll((node) => String(node.type) === 'Image')).toHaveLength(1)
  })

  it('runs login and reports a typed session', async () => {
    const login = vi.fn().mockResolvedValue(session)
    const onSuccess = vi.fn()
    const renderer = render(<ContinueWithAlefButton client={clientWithLogin(login)} locale="en" onSuccess={onSuccess} />)
    await act(async () => {
      pressable(renderer).props.onPress()
    })
    expect(login).toHaveBeenCalledWith(expect.objectContaining({
      additionalParameters: expect.objectContaining({ ui_locales: 'en' }),
    }))
    expect(onSuccess).toHaveBeenCalledWith(session)
    expect(renderer.root.findAll((node) => node.props['testID'] === 'alef-profile')).toHaveLength(1)
  })

  it('blocks duplicate presses while login is pending and exposes busy state', async () => {
    let resolve!: (value: AlefAuthSession) => void
    const login = vi.fn().mockReturnValue(new Promise<AlefAuthSession>((res) => { resolve = res }))
    const renderer = render(<ContinueWithAlefButton client={clientWithLogin(login)} locale="en" />)
    await act(async () => {
      pressable(renderer).props.onPress()
      pressable(renderer).props.onPress()
    })
    expect(login).toHaveBeenCalledTimes(1)
    expect(pressable(renderer).props.accessibilityState).toEqual({ disabled: true, busy: true })
    expect(pressable(renderer).props.disabled).toBe(true)
    await act(async () => { resolve(session) })
    expect(renderer.root.findAll((node) => node.props['testID'] === 'alef-profile')).toHaveLength(1)
  })

  it('passes cancellation to onError and restores the button', async () => {
    const error = Object.assign(new Error('Sign-in was cancelled.'), { code: 'cancelled' })
    const login = vi.fn().mockRejectedValue(error)
    const onError = vi.fn()
    const renderer = render(<ContinueWithAlefButton client={clientWithLogin(login)} locale="en" onError={onError} />)
    await act(async () => {
      pressable(renderer).props.onPress()
    })
    expect(onError).toHaveBeenCalledWith(error)
    expect(pressable(renderer).props.accessibilityState).toEqual({ disabled: false, busy: false })
  })

  it('honors disabled and loading props', () => {
    const login = vi.fn()
    const renderer = render(<ContinueWithAlefButton client={clientWithLogin(login)} locale="en" disabled loading />)
    expect(pressable(renderer).props.disabled).toBe(true)
    expect(pressable(renderer).props.accessibilityState).toEqual({ disabled: true, busy: true })
    pressable(renderer).props.onPress()
    expect(login).not.toHaveBeenCalled()
  })

  it('shows the ALEF ID profile and continue action for an existing session', async () => {
    const onContinue = vi.fn()
    const client = clientWithLogin(vi.fn(), {
      getSession: vi.fn().mockReturnValue(session),
      getProfile: vi.fn().mockResolvedValue(profile),
    })
    const renderer = render(<ContinueWithAlefButton client={client} locale="en" onContinue={onContinue} />)
    await act(async () => {})
    expect(renderer.root.findAll((node) => node.props['testID'] === 'alef-profile')).toHaveLength(1)
    expect(texts(renderer)).toContain('Alef User')
    expect(texts(renderer)).toContain('user@example.com')
    expect(texts(renderer)).toContain('Signed in with ALEF ID')
    await act(async () => {
      pressable(renderer, 'Continue as Alef User').props.onPress()
    })
    expect(onContinue).toHaveBeenCalledWith(profile)
  })

  it('signs out from the profile card when showLogout is enabled', async () => {
    const logout = vi.fn().mockResolvedValue(undefined)
    const client = clientWithLogin(vi.fn(), {
      getSession: vi.fn().mockReturnValue(session),
      getProfile: vi.fn().mockResolvedValue(profile),
      logout,
    })
    const renderer = render(<ContinueWithAlefButton client={client} locale="en" showLogout />)
    await act(async () => {})
    await act(async () => {
      pressable(renderer, 'Sign out').props.onPress()
    })
    expect(logout).toHaveBeenCalledOnce()
    expect(pressable(renderer, 'Continue with ALEF')).toBeDefined()
  })

  it('keeps a generic signed-in identity when the profile is unavailable', async () => {
    const client = clientWithLogin(vi.fn(), {
      getSession: vi.fn().mockReturnValue(session),
      getProfile: vi.fn().mockRejectedValue(new Error('offline')),
    })
    const renderer = render(<ContinueWithAlefButton client={client} locale="en" />)
    await act(async () => {})
    expect(texts(renderer)).toContain('ALEF ID user')
    expect(texts(renderer)).toContain('Signed in with ALEF ID')
  })

  it('renders Pashto copy and RTL layout when locale is ps', () => {
    const renderer = render(<ContinueWithAlefButton client={clientWithLogin(vi.fn())} locale="ps" />)
    expect(pressable(renderer, 'له ALEF سره دوام ورکړئ').props.accessibilityLabel).toBe('له ALEF سره دوام ورکړئ')
    expect(texts(renderer)).toContain('له ALEF سره دوام ورکړئ')
    const buttonStyle = pressable(renderer, 'له ALEF سره دوام ورکړئ').props.style({ pressed: false }).flat(Infinity)
    expect(buttonStyle).toContainEqual(expect.objectContaining({ direction: 'rtl' }))
  })

  it('renders Dari copy when the app selects locale da', () => {
    const renderer = render(<ContinueWithAlefButton client={clientWithLogin(vi.fn())} locale="da" />)
    expect(texts(renderer)).toContain('ادامه با ALEF')
  })

  it('falls back to English when the selected language is outside the five ALEF locales', () => {
    const renderer = render(<ContinueWithAlefButton client={clientWithLogin(vi.fn())} locale="fr" />)
    expect(texts(renderer)).toContain('Continue with ALEF')
  })

  it.each([
    ['ru', 'Продолжить с ALEF', 'Продолжить как Alef User', 'Выйти', 'Выполнен вход через ALEF ID'],
    ['zh-CN', '使用 ALEF 继续', '以 Alef User 继续', '退出', '已通过 ALEF ID 登录'],
    ['ps', 'له ALEF سره دوام ورکړئ', 'د Alef User په توګه دوام ورکړئ', 'وتل', 'د ALEF ID سره ننوتلی'],
    ['da', 'ادامه با ALEF', 'ادامه به‌عنوان Alef User', 'خروج', 'با ALEF ID وارد شده‌اید'],
  ] as const)('localizes the signed-in card for %s', async (locale, _button, continueLabel, signOut, signedIn) => {
    const client = clientWithLogin(vi.fn(), {
      getSession: vi.fn().mockReturnValue(session),
      getProfile: vi.fn().mockResolvedValue(profile),
      logout: vi.fn().mockResolvedValue(undefined),
    })
    const renderer = render(
      <ContinueWithAlefButton client={client} locale={locale} onContinue={vi.fn()} showLogout theme="dark" />,
    )
    await act(async () => {})
    expect(texts(renderer)).toContain(signedIn)
    expect(pressable(renderer, continueLabel)).toBeDefined()
    expect(pressable(renderer, signOut)).toBeDefined()
  })

  it('ignores a non-HTTPS profile picture', async () => {
    const client = clientWithLogin(vi.fn(), {
      getSession: vi.fn().mockReturnValue(session),
      getProfile: vi.fn().mockResolvedValue({ ...profile, picture: 'http://cdn.example.com/avatar.png' }),
    })
    const renderer = render(<ContinueWithAlefButton client={client} locale="en" showLanguageSelector={false} />)
    await act(async () => {})
    expect(renderer.root.findAll((node) => String(node.type) === 'Image' && node.props['source']?.uri === 'http://cdn.example.com/avatar.png')).toHaveLength(0)
  })

  it('lets the user choose a display language', async () => {
    const onLocaleChange = vi.fn()
    const renderer = render(
      <ContinueWithAlefButton client={clientWithLogin(vi.fn())} locale="en" onLocaleChange={onLocaleChange} />,
    )
    await act(async () => {
      pressable(renderer, 'Русский').props.onPress()
    })
    expect(onLocaleChange).toHaveBeenCalledWith('ru')
    expect(texts(renderer)).toContain('Продолжить с ALEF')
  })
})
