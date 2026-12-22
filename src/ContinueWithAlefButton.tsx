import { useEffect, useMemo, useRef, useState } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import type { PressableProps } from 'react-native'
import type { AlefIdClient } from './AlefIdClient.js'
import {
  ALEF_LOCALES,
  ALEF_LOCALE_NATIVE_NAMES,
  alefUiLocales,
  detectAlefLocale,
  isRtlLocale,
  type AlefLocale,
} from './locale.js'
import { ALEF_MARK_DATA_URI } from './mark.js'
import { messagesFor } from './messages.js'
import type { AlefAuthSession, AlefLoginOptions, AlefProfile } from './types.js'

export interface ContinueWithAlefButtonProps extends Omit<PressableProps, 'children' | 'disabled' | 'onPress' | 'style'> {
  client: AlefIdClient
  loginOptions?: AlefLoginOptions
  theme?: 'light' | 'dark'
  loading?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  onSuccess?: (session: AlefAuthSession) => void
  onError?: (error: Error) => void
  /** Called when the signed-in user chooses "Continue as {name}". */
  onContinue?: (profile: AlefProfile | null) => void
  /** Shows a "Sign out" action in the signed-in profile card. */
  showLogout?: boolean
  /** Explicit ALEF display locale. `da` is Dari. Unsupported values fall back to English. */
  locale?: string
  /** Called when the user picks a language from the built-in selector. */
  onLocaleChange?: (locale: AlefLocale) => void
  /** Shows a language selector so the user can choose among the five ALEF languages. */
  showLanguageSelector?: boolean
}

const BRAND_GREEN = '#4CA36C'
const INK = '#17142b'
const BORDER = '#cbc6d9'

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  button: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  light: { backgroundColor: '#ffffff', borderColor: BORDER },
  dark: { backgroundColor: INK, borderColor: INK },
  lightText: { color: INK },
  darkText: { color: '#ffffff' },
  label: { fontSize: 16, fontWeight: '600', lineHeight: 22 },
  mark: { height: 24, width: 24 },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.55 },
  card: {
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  cardLight: { backgroundColor: '#ffffff', borderColor: BORDER },
  cardDark: { backgroundColor: INK, borderColor: '#2a2547' },
  identity: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 10 },
  avatar: {
    alignItems: 'center',
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 40,
  },
  avatarLight: { backgroundColor: '#eaf5ef' },
  avatarDark: { backgroundColor: '#244437' },
  avatarImage: { height: 40, width: 40 },
  avatarText: { fontSize: 14, fontWeight: '700' },
  avatarTextLight: { color: '#3d8a59' },
  avatarTextDark: { color: '#ffffff' },
  details: { flexShrink: 1, gap: 2 },
  nameRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  name: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  badge: { alignItems: 'center', flexDirection: 'row', gap: 3 },
  badgeMark: { height: 14, width: 14 },
  badgeText: { color: BRAND_GREEN, fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  meta: { fontSize: 12, lineHeight: 16 },
  metaLight: { color: '#5b5670' },
  metaDark: { color: '#c9c4dd' },
  actions: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  continueButton: {
    alignItems: 'center',
    backgroundColor: BRAND_GREEN,
    borderColor: BRAND_GREEN,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  continueText: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  logoutButton: {
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  logoutLight: { borderColor: BORDER },
  logoutDark: { borderColor: '#3a355c' },
  logoutTextLight: { color: '#5b5670', fontSize: 14, fontWeight: '600' },
  logoutTextDark: { color: '#c9c4dd', fontSize: 14, fontWeight: '600' },
  languageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  languageChip: {
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 32,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  languageChipIdleLight: { borderColor: BORDER, backgroundColor: '#ffffff' },
  languageChipIdleDark: { borderColor: '#3a355c', backgroundColor: INK },
  languageChipActive: { borderColor: BRAND_GREEN, backgroundColor: '#eaf5ef' },
  languageChipText: { fontSize: 12, fontWeight: '600' },
  languageChipTextIdleLight: { color: INK },
  languageChipTextIdleDark: { color: '#ffffff' },
  languageChipTextActive: { color: '#3d8a59' },
  rtl: { direction: 'rtl' },
  ltr: { direction: 'ltr' },
})

function asError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error('ALEF sign-in failed.')
}

function httpsPicture(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.username === '' && url.password === '' ? url.href : null
  } catch {
    return null
  }
}

function displayName(profile: AlefProfile | null, fallback: string): string {
  if (profile === null) return fallback
  return profile.name?.trim() || profile.preferred_username?.trim() || profile.email?.trim() || profile.sub
}

function secondaryName(profile: AlefProfile | null, name: string): string | null {
  if (profile === null) return null
  const email = profile.email?.trim()
  if (email !== undefined && email !== '' && email !== name) return email
  const username = profile.preferred_username?.trim()
  if (username !== undefined && username !== '' && username !== name) return username
  return null
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]
  if (first === undefined) return 'A'
  if (parts.length === 1) return first.slice(0, 2).toUpperCase()
  const last = parts[parts.length - 1] ?? first
  return `${first.slice(0, 1)}${last.slice(0, 1)}`.toUpperCase()
}

function clientLocale(client: AlefIdClient): string | undefined {
  return typeof client.getLocale === 'function' ? client.getLocale() : undefined
}

function LanguageSelector({
  locale,
  theme,
  rtl,
  label,
  onSelect,
}: {
  locale: AlefLocale
  theme: 'light' | 'dark'
  rtl: boolean
  label: string
  onSelect: (locale: AlefLocale) => void
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.languageRow, rtl ? styles.rtl : styles.ltr]}
    >
      {ALEF_LOCALES.map((value) => {
        const selected = value === locale
        return (
          <Pressable
            key={value}
            accessibilityLabel={ALEF_LOCALE_NATIVE_NAMES[value]}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onSelect(value)}
            style={({ pressed }) => [
              styles.languageChip,
              selected
                ? styles.languageChipActive
                : theme === 'light' ? styles.languageChipIdleLight : styles.languageChipIdleDark,
              pressed ? styles.pressed : null,
            ]}
          >
            <Text
              style={[
                styles.languageChipText,
                selected
                  ? styles.languageChipTextActive
                  : theme === 'light' ? styles.languageChipTextIdleLight : styles.languageChipTextIdleDark,
              ]}
            >
              {ALEF_LOCALE_NATIVE_NAMES[value]}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

function SignedInCard({
  theme,
  profile,
  loggingOut,
  locale,
  onContinue,
  onLogout,
  style,
}: {
  theme: 'light' | 'dark'
  profile: AlefProfile | null
  loggingOut: boolean
  locale: AlefLocale
  onContinue?: (profile: AlefProfile | null) => void
  onLogout?: () => void
  style?: StyleProp<ViewStyle>
}) {
  const copy = messagesFor(locale)
  const rtl = isRtlLocale(locale)
  const name = displayName(profile, copy.alefIdUser)
  const secondary = secondaryName(profile, name)
  const picture = httpsPicture(profile?.picture)
  const textStyle = theme === 'light' ? styles.lightText : styles.darkText
  const metaStyle = theme === 'light' ? styles.metaLight : styles.metaDark
  const writingDirection = rtl ? 'rtl' as const : 'ltr' as const
  return (
    <View
      testID="alef-profile"
      style={[styles.card, theme === 'light' ? styles.cardLight : styles.cardDark, rtl ? styles.rtl : styles.ltr, style]}
    >
      <View style={[styles.identity, rtl ? styles.rtl : styles.ltr]}>
        <View style={[styles.avatar, theme === 'light' ? styles.avatarLight : styles.avatarDark]}>
          {picture === null
            ? <Text style={[styles.avatarText, theme === 'light' ? styles.avatarTextLight : styles.avatarTextDark]}>{initials(name)}</Text>
            : <Image accessibilityIgnoresInvertColors source={{ uri: picture }} style={styles.avatarImage} />}
        </View>
        <View style={styles.details}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, textStyle, { writingDirection }]}>{name}</Text>
            <View style={styles.badge}>
              <Image accessibilityElementsHidden importantForAccessibility="no" source={{ uri: ALEF_MARK_DATA_URI }} style={styles.badgeMark} />
              <Text style={styles.badgeText}>ALEF ID</Text>
            </View>
          </View>
          <Text style={[styles.meta, metaStyle, { writingDirection }]}>
            {secondary === null ? copy.signedInWithAlefId : `${secondary} · ${copy.signedInWithAlefId}`}
          </Text>
        </View>
      </View>
      {(onContinue !== undefined || onLogout !== undefined) && (
        <View style={styles.actions}>
          {onContinue !== undefined && (
            <Pressable
              accessibilityLabel={copy.continueAs(name)}
              accessibilityRole="button"
              onPress={() => onContinue(profile)}
              style={({ pressed }) => [styles.continueButton, pressed ? styles.pressed : null]}
            >
              <Text style={[styles.continueText, { writingDirection }]}>{copy.continueAs(name)}</Text>
            </Pressable>
          )}
          {onLogout !== undefined && (
            <Pressable
              accessibilityLabel={copy.signOut}
              accessibilityRole="button"
              accessibilityState={{ disabled: loggingOut, busy: loggingOut }}
              disabled={loggingOut}
              onPress={onLogout}
              style={({ pressed }) => [
                styles.logoutButton,
                theme === 'light' ? styles.logoutLight : styles.logoutDark,
                pressed ? styles.pressed : null,
                loggingOut ? styles.disabled : null,
              ]}
            >
              <Text style={[theme === 'light' ? styles.logoutTextLight : styles.logoutTextDark, { writingDirection }]}>
                {copy.signOut}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  )
}

export function ContinueWithAlefButton({
  client,
  loginOptions,
  theme = 'light',
  loading = false,
  disabled = false,
  style,
  onSuccess,
  onError,
  onContinue,
  showLogout = false,
  locale,
  onLocaleChange,
  showLanguageSelector = true,
  accessibilityLabel,
  accessibilityHint,
  ...pressableProps
}: ContinueWithAlefButtonProps) {
  const [submitting, setSubmitting] = useState(false)
  const [signedIn, setSignedIn] = useState(() => {
    if (typeof client.getSession !== 'function') return false
    return client.getSession() !== null
  })
  const [profile, setProfile] = useState<AlefProfile | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)
  const [selectedLocale, setSelectedLocale] = useState<AlefLocale>(() => detectAlefLocale(locale ?? clientLocale(client)))
  const submittingRef = useRef(false)
  const mounted = useRef(true)
  const profileRequest = useRef(0)
  const pending = loading || submitting
  const copy = messagesFor(selectedLocale)
  const rtl = isRtlLocale(selectedLocale)
  const resolvedLoginOptions = useMemo<AlefLoginOptions>(() => ({
    ...loginOptions,
    additionalParameters: {
      ...(loginOptions?.additionalParameters ?? {}),
      ...(loginOptions?.additionalParameters?.['ui_locales'] === undefined
        ? { ui_locales: alefUiLocales(selectedLocale) }
        : {}),
    },
  }), [loginOptions, selectedLocale])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (locale !== undefined) setSelectedLocale(detectAlefLocale(locale))
  }, [locale])

  useEffect(() => {
    if (!signedIn || typeof client.getProfile !== 'function') return
    const request = ++profileRequest.current
    void client.getProfile().then(
      (next) => {
        if (mounted.current && request === profileRequest.current) setProfile(next)
      },
      () => {
        // Keep the generic signed-in identity when UserInfo is unavailable.
      },
    )
  }, [client, signedIn])

  const handleLocaleChange = (next: AlefLocale): void => {
    setSelectedLocale(next)
    onLocaleChange?.(next)
  }

  const handlePress = async (): Promise<void> => {
    if (disabled || pending || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    try {
      const session = await client.login(resolvedLoginOptions)
      onSuccess?.(session)
      if (mounted.current) setSignedIn(true)
    } catch (reason: unknown) {
      onError?.(asError(reason))
    } finally {
      submittingRef.current = false
      if (mounted.current) setSubmitting(false)
    }
  }

  const handleLogout = async (): Promise<void> => {
    if (loggingOut || typeof client.logout !== 'function') return
    setLoggingOut(true)
    try {
      await client.logout()
      if (mounted.current) {
        profileRequest.current += 1
        setSignedIn(false)
        setProfile(null)
      }
    } catch (reason: unknown) {
      onError?.(asError(reason))
    } finally {
      if (mounted.current) setLoggingOut(false)
    }
  }

  const selector = showLanguageSelector
    ? (
      <LanguageSelector
        locale={selectedLocale}
        theme={theme}
        rtl={rtl}
        label={copy.language}
        onSelect={handleLocaleChange}
      />
    )
    : null

  if (signedIn) {
    return (
      <View style={styles.wrap}>
        <SignedInCard
          theme={theme}
          profile={profile}
          loggingOut={loggingOut}
          locale={selectedLocale}
          {...(onContinue === undefined ? {} : { onContinue })}
          {...(showLogout ? { onLogout: () => { void handleLogout() } } : {})}
          {...(style === undefined ? {} : { style })}
        />
        {selector}
      </View>
    )
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        {...pressableProps}
        accessibilityHint={accessibilityHint ?? copy.opensSystemBrowser}
        accessibilityLabel={accessibilityLabel ?? copy.continueWithAlef}
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled || pending, busy: pending }}
        disabled={disabled || pending}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.button,
          theme === 'light' ? styles.light : styles.dark,
          rtl ? styles.rtl : styles.ltr,
          pressed && !disabled && !pending ? styles.pressed : null,
          disabled || pending ? styles.disabled : null,
          style,
        ]}
      >
        {pending
          ? <ActivityIndicator color={theme === 'light' ? INK : '#ffffff'} />
          : (
            <Image
              accessibilityElementsHidden
              importantForAccessibility="no"
              source={{ uri: ALEF_MARK_DATA_URI }}
              style={styles.mark}
            />
          )}
        <Text style={[styles.label, theme === 'light' ? styles.lightText : styles.darkText, { writingDirection: rtl ? 'rtl' : 'ltr' }]}>
          {copy.continueWithAlef}
        </Text>
      </Pressable>
      {selector}
    </View>
  )
}
