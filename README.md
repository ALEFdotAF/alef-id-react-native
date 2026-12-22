# ALEF ID React Native SDK — `@alefdotaf/react-native-id` (0.1.0)

**Package:** `@alefdotaf/react-native-id` · **Version:** `0.1.0` · **Runtime:** React Native 0.86+, React 19.1.1+ · **License:** MIT

> **Status:** Local source and unit-test deliverable. Live ALEF ID interoperability, OIDC certification, and public package-registry publication are not claimed; see the verification and live-integration sections below.

## Package details

| Field | Value |
| --- | --- |
| Package | `@alefdotaf/react-native-id` |
| Version | `0.1.0` |
| Runtime | React Native 0.86+, React 19.1.1+ |
| Product | ALEF ID OAuth 2.0 / OpenID Connect |
| Repository | `https://github.com/ALEFdotAF/alef-id-react-native` |
| Brand and login elements | [`BRAND.md`](https://github.com/ALEFdotAF/alef-id-react-native/blob/main/BRAND.md) |
| License | MIT |

## Contents

- [Requirements](#requirements)
- [Install](#install)
- [Configure and sign in](#configure-and-sign-in)
  - [Authorization security](#authorization-security)
- [Callback setup](#callback-setup)
  - [Android interrupted authorization recovery](#android-interrupted-authorization-recovery)
  - [Android App Links](#android-app-links)
  - [iOS Universal Links](#ios-universal-links)
- [Session, profile, refresh, and restore](#session-profile-refresh-and-restore)
- [Revoke and logout](#revoke-and-logout)
- [Errors](#errors)
- [Continue with ALEF component](#continue-with-alef-component)
  - [Signed-in profile card](#signed-in-profile-card)
- [Custom native boundaries](#custom-native-boundaries)
- [Upgrade](#upgrade)
- [Development and package verification](#development-and-package-verification)
- [Explicit live and native gates](#explicit-live-and-native-gates)

## Requirements

- React Native **0.86 or later** and React **19.1.1 or later**, with the New Architecture.
- `react-native-app-auth` **9.1.x** and `react-native-keychain` **11.x**.
- Android API 24+; iOS 15.1+.
- Node.js 20.19.4+ for package development. Use the JDK/Xcode versions required by your React Native release.
- An ALEF ID **public native client** and exactly registered callback and post-logout URLs.

These version floors follow the native peer requirements of AppAuth 9.1 and Keychain 11. Do not force-install this release into an older React Native app; upgrade the app or select a separately supported SDK release.

## Install

```sh
npm install @alefdotaf/react-native-id@^0.1.0 react-native-app-auth@^9.1.0 react-native-keychain@^11.0.0
npx pod-install ios
```

`react` and `react-native` are application peer dependencies and should already be installed. React Native autolinking links both native modules. Rebuild the Android and iOS applications after installation; a JavaScript-only reload is not enough. No changes to the repository's existing Capacitor app are required or made by this package.

## Configure and sign in

```tsx
import {
  AlefIdClient,
  ContinueWithAlefButton,
  type AlefAuthSession,
} from '@alefdotaf/react-native-id'

const alef = new AlefIdClient({
  issuer: 'https://id.api.alef.af',
  clientId: 'your-public-native-client-id',
  redirectUrl: 'https://alef.af/oauth/callback',
  postLogoutRedirectUrl: 'https://alef.af/signed-out',
  scopes: ['openid', 'profile', 'email', 'offline_access'],
  keychainService: 'com.example.app.alef.refresh',
  locale: 'en',
})

export function SignIn() {
  const onSession = (session: AlefAuthSession): void => {
    // Update application state. Do not log or persist the access/ID token.
    console.log('Signed in; granted scopes:', session.scopes)
  }

  return (
    <ContinueWithAlefButton
      client={alef}
      theme="dark"
      loginOptions={{ prefersEphemeralSession: false }}
      onSuccess={onSession}
      onError={(error) => {
        // Show a safe, localized message. Do not log native callback/token details.
      }}
    />
  )
}
```

Or call `const session = await alef.login()` directly. Only one interactive login can be in flight; concurrent callers share it. User cancellation rejects with `AlefIdError` code `cancelled`.

`openid` is required. The default scopes are `openid profile email`; request `offline_access` only when refresh credentials are needed. `prefersEphemeralSession` is forwarded to both platforms. Browser selection options are exposed without enabling an embedded WebView.

### Authorization security

Every authorization uses `usePKCE: true`, `useNonce: true`, and `skipCodeExchange: false`. The SDK does not expose switches to disable them. AppAuth generates and checks state, creates the S256 challenge, performs code exchange, and handles nonce/ID-token validation in its native implementation. The SDK rejects attempts to supply `state`, `nonce`, PKCE parameters, redirect/client parameters, or `client_secret` through `additionalParameters`.

`handleCallback()` additionally checks that a delivered URL has the exact configured callback base and exactly one state. If AppAuth exposes the returned state in `authorizeAdditionalParameters`, the SDK compares it with the delivered callback and rejects a mismatch. A mismatched Linking URL does not clear a session that native AppAuth already accepted, because custom-scheme callbacks can be delivered by another app. This is defense in depth, not a replacement for AppAuth's native state check. The SDK never decodes or verifies a JWT itself. Authorization responses must include an ID token.

Only HTTPS issuers/endpoints are accepted. Callbacks may use HTTPS App/Universal Links or an application-private custom scheme; insecure HTTP, dangerous schemes, credentials, fragments, and query-bearing configured redirects are rejected.

## Callback setup

For a normal login, `await alef.login()` is sufficient: AppAuth receives the native callback, validates it, exchanges the code, and resolves the session. **Do not exchange the authorization code yourself.**

`examples/App.tsx` also shows an optional React Native `Linking` listener. When a login is active, this call validates the URL and awaits the same native result:

```ts
const subscription = Linking.addEventListener('url', ({ url }) => {
  void alef.handleCallback(url).catch(() => {
    // Show a generic sign-in failure; retry from the application.
  })
})
```

Always register the exact callback with ALEF ID. Allowlist any application return destination separately; this SDK does not navigate to untrusted callback parameters.

### Android interrupted authorization recovery

Android can terminate the app process while the user is in the browser. Merge `examples/android/MainActivity.kt` into the host activity so the raw AppAuth result is stashed before React Native can drop it. Then call `handleCallback()` once during startup, before starting another login:

```ts
const recovered = await alef.handleCallback()
if (recovered !== null) {
  // Authorization completed after process recreation.
}
```

This delegates to AppAuth 9.1's `resumePendingAuthorize`. It resolves `null` when there is no interrupted result and on iOS. A result is claimed once. When resuming needs the original optional authorization parameters, pass the equivalent public `AlefLoginOptions` as the second argument. Client secrets and custom token-exchange behavior are not supported.

### Android App Links

1. Use an HTTPS callback such as `https://alef.af/oauth/callback`.
2. Merge `examples/android/AndroidManifest.xml` into the host manifest. Register the HTTPS callback and post-logout paths on `net.openid.appauth.RedirectUriReceiverActivity`, not on `MainActivity`. Each intent filter has `android:autoVerify="true"`, `VIEW`, `DEFAULT`, and `BROWSABLE` with the exact scheme, host, and path. Claiming the same URL on `MainActivity` makes Android show a disambiguation dialog and can prevent AppAuth from receiving the redirect.
3. Publish `examples/association-hosting/.well-known/assetlinks.json` at `https://alef.af/.well-known/assetlinks.json`. Replace the example package name and SHA-256 signing-certificate fingerprint; include each release signing identity used by users.
4. Serve the file over HTTPS with a JSON content type, without authentication or redirects. Rebuild after manifest changes and test verification on the actual signed app.

For a private-scheme fallback, set `redirectUrl` to a value such as `com.example.app:/oauth2redirect` and merge `examples/android/build.gradle`. Private schemes do not provide the same verified ownership as App Links; use a scheme unique to the app.

### iOS Universal Links

1. Add the Associated Domains entitlement from `examples/ios/App.entitlements` to the host target, replacing `alef.af` with the callback domain.
2. Publish `examples/association-hosting/.well-known/apple-app-site-association` at `https://alef.af/.well-known/apple-app-site-association`. Replace `TEAMID.com.example.app` with the real team and bundle identifiers.
3. Serve the extensionless file over HTTPS as `application/json`, without authentication or redirects. Keep the path rules limited to the registered callback and post-logout paths.
4. Merge the AppAuth and Linking forwarding methods from `examples/ios/AppDelegate.swift` into the host app's existing delegate, including `continue userActivity` so Universal Link callbacks resume the AppAuth session. Do not replace React Native's other lifecycle/setup code.
5. On React Native 0.88 scene-based apps, also merge `examples/ios/SceneDelegate.swift`. Scene apps deliver custom-scheme and Universal Link redirects to the scene delegate; AppDelegate URL methods are not called.
6. Rebuild with the entitlement installed by the real signing profile and test on device.

For a private-scheme fallback, merge `CFBundleURLTypes` from `examples/ios/Info.plist`, use the matching `redirectUrl`, and retain the AppAuth `open url` forwarding. Universal Links do not need a custom URL scheme entry.

## Session, profile, refresh, and restore

```ts
const current = alef.getSession() // AlefAuthSession | null; a defensive copy
const profile = await alef.getProfile() // validated UserInfo with sub and typed standard claims
const refreshed = await alef.refresh()
const restored = await alef.restoreSession() // null when no refresh credential exists
```

`getProfile({ signal })` supports cancellation. Discovery requires the metadata issuer to match exactly and a secure `userinfo_endpoint`; the endpoint response must contain a non-empty `sub`. Standard OIDC profile fields are typed and extension claims remain available as `unknown`. Provider response bodies are not included in thrown errors.

Refresh calls are deduplicated. An unrotated refresh credential is retained; a rotated credential replaces the old secure value before the new session is exposed. An `invalid_grant` clears local credentials, while a transient network failure leaves them available for retry.

`restoreSession()` reads only the refresh credential, then performs a native refresh. Access tokens, ID tokens, profiles, and authorization codes are never persisted by the default store. An app restart therefore needs either an in-flight recovered callback or a refresh credential.

## Revoke and logout

```ts
await alef.revoke() // Refresh credential when available, otherwise the in-memory access token.
await alef.revoke({ token: session.accessToken }) // Explicit token revocation.

await alef.logout() // Revoke when possible and always clear local state.
await alef.logout({ revoke: false }) // Local-only logout.
await alef.logout({ endSession: true }) // Also open native RP-initiated logout.
```

Central logout requires the current ID token and a registered `postLogoutRedirectUrl`, either in the constructor or logout options. Revocation uses the public client ID without Basic authentication. Logout attempts requested revocation and central logout, then clears memory and secure storage even when a remote operation fails; it rejects with the first stable error so the app can report that remote cleanup failed. UI state must still transition to signed out in a `finally` block.

`revoke()` alone does not clear the session. Local logout alone does not clear the central ALEF SSO browser session. Neither behavior should be substituted for server-side API authorization.

## Errors

```ts
import { AlefIdError } from '@alefdotaf/react-native-id'

try {
  await alef.login()
} catch (error) {
  if (error instanceof AlefIdError && error.code === 'cancelled') return
  // Render a generic message. Inspect the code, not untrusted provider text.
}
```

Stable codes are `configuration_error`, `cancelled`, `authorization_denied`, `authentication_failed`, `invalid_callback`, `invalid_state`, `invalid_token_response`, `missing_token`, `missing_refresh_token`, `discovery_error`, `invalid_metadata`, `userinfo_failed`, `refresh_failed`, `revocation_failed`, `logout_failed`, and `storage_error`. `status` is present for HTTP failures when available; `providerError` is restricted to a short protocol-safe token. `cause` is available for controlled diagnostics, but must not be sent to analytics if it can contain native response data.

## Continue with ALEF component

`ContinueWithAlefButton` uses React Native `Pressable`, an accessibility button role, the default accessible name **Continue with ALEF**, a system-browser hint, disabled/busy accessibility state, and a 48-point minimum touch target. It supports light/dark themes, custom styles and labels, native pressable accessibility props, `loading`, `disabled`, `onSuccess`, and `onError`. A synchronous lock prevents duplicate taps before React rerenders. The decorative mark is hidden from screen readers; pending state replaces it with an activity indicator without changing the accessible name.

The button and signed-in card are localized in the five ALEF languages: English (`en`), Pashto (`ps`), Dari (`da`), Russian (`ru`), and Simplified Chinese (`zh-CN`). The component uses `locale` when the app or user selects one, otherwise the client `locale`, otherwise the device language when it is one of those five. Any other language falls back to English. Device tag `da` is Danish and therefore English; pass `da` explicitly for Dari, or use a Dari device tag such as `fa-AF` or `prs`. Pashto and Dari render right-to-left. A language selector is shown by default so the user can choose; set `showLanguageSelector={false}` to hide it. Login sends the matching `ui_locales` value to ALEF ID.

### Signed-in profile card

When a session already exists (`client.getSession()`), or after `login()` succeeds, the component loads `client.getProfile()` and replaces the sign-in button with a profile card:

- the new ALEF logo (bundled PNG mark, no `react-native-svg` dependency) and an **ALEF ID** badge;
- the profile avatar (`picture`) or initials;
- the display name (`name` → `preferred_username` → `email` → `sub`);
- the email/username line and **Signed in with ALEF ID**;
- an optional **Continue as {name}** button (`onContinue`) and an optional **Sign out** button (`showLogout`).

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `onContinue` | `(profile: AlefProfile \| null) => void` | none | Adds the **Continue as {name}** action in the signed-in card. |
| `showLogout` | `boolean` | `false` | Adds **Sign out**, which calls `client.logout()` and returns to the branded sign-in button. |
| `locale` | `string` | device / client / `en` | ALEF display locale. `da` is Dari. Unsupported values use English. |
| `showLanguageSelector` | `boolean` | `true` | Lets the user choose among the five ALEF languages. |
| `onLocaleChange` | `(locale: AlefLocale) => void` | none | Called when the user picks a language. |

If UserInfo is unavailable, the card falls back to "ALEF ID user" with **Signed in with ALEF ID**.

## Custom native boundaries

Advanced users can supply `AlefIdClientDependencies` as the constructor's second argument to replace `AppAuthAdapter`, `RefreshTokenStore`, or `fetch`. This exists for native integration tests and reviewed platform wrappers. A custom refresh store must provide equivalent Keychain/Keystore-backed protection, rotation consistency, deletion, and non-syncing behavior. Never substitute AsyncStorage, MMKV, ordinary files, cookies, or JavaScript local storage.

## Upgrade

`0.1.0` is the initial React Native release; there is no earlier SDK migration. Within the compatible line:

```sh
npm install @alefdotaf/react-native-id@^0.1.0 react-native-app-auth@^9.1.0 react-native-keychain@^11.0.0
npx pod-install ios
```

Review `CHANGELOG.md` before upgrades. Before 1.0, minor versions may be breaking. After changing this SDK, either native peer, issuer/client, redirect, signing identity, association files, or storage service:

1. Run strict TypeScript checks and unit tests.
2. Clean and rebuild both native apps; do not rely on hot reload.
3. Reinstall the app when Keychain service or access options changed, and test upgrade behavior with an existing refresh credential.
4. Retest login, cancellation, exact callback, callback replay/substitution rejection, process recreation, refresh rotation, revocation, local logout, and central logout on physical devices.
5. Pin exact versions for reproducible releases.

## Development and package verification

This package has package-local dependencies and does not require root workspace changes:

```sh
npm install --workspaces=false --ignore-scripts --legacy-peer-deps
npm run typecheck --workspaces=false
npm test --workspaces=false
npm run test:coverage --workspaces=false
npm run build --workspaces=false
npm pack --workspaces=false
```

`--legacy-peer-deps` avoids an npm 10.9.2 Arborist peer-resolution crash in this isolated package. The published peer ranges are unchanged. Unit tests mock only native/React Native and HTTP boundaries; the client logic is real. `react-test-renderer` emits its upstream deprecation warning during component tests.

`fixtures/ts-consumer` is a clean-install TypeScript fixture. Its local native stub packages only make Node-based package verification possible; they are not native implementations and are never used by an application unless explicitly installed from that fixture. Copy the fixture to an empty directory, install the packed SDK tarball, then run its build and runtime check. The runtime performs login/logout against the fixture boundaries without network access and verifies that refresh credentials are not exposed in the public session.

## Explicit live and native gates

- **Live integration: NOT RUN.** No live login, callback, refresh, revocation, logout, or OIDC certification is claimed.
- **NOT RUN — Android build/emulator/device flow.** The verification environment has no `adb` or standalone Gradle. The package has no host Android app to build.
- **NOT RUN — iOS build/simulator/device flow.** The environment is Windows and has no Xcode or CocoaPods.
- **NOT RUN — verified App Link/Universal Link hosting.** Association files contain documented example identifiers and must be replaced and deployed by the host app.

JavaScript tests, declaration builds, native-source inspection, npm packing, and a clean consumer fixture do not substitute for these gates.
