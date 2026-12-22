# Changelog

All notable changes to `@alefdotaf/react-native-id` are documented here. The project uses semantic versioning; before 1.0.0, minor releases may contain breaking changes.

## 0.1.1 - 2026-12-22

### Changed

- Redesigned `ContinueWithAlefButton` with the bundled ALEF logo mark and brand palette.
- The component checks `client.getSession()` / `client.getProfile()` and shows a signed-in ALEF ID profile card after login.
- Android App Link examples now register HTTPS redirects on AppAuth `RedirectUriReceiverActivity` with exact paths.
- iOS examples forward Universal Link callbacks to AppAuth and include a SceneDelegate path for React Native 0.88.
- A mismatched `handleCallback()` state no longer clears a session that native AppAuth already accepted.
- Authorization now requires an ID token, and a missing native refresh credential is treated as absent.
- Discovery and UserInfo reject HTTPS responses whose final URL leaves the requested origin.

### Added

- `onContinue` and `showLogout` props for the signed-in profile card.
- Bundled `assets/alef-mark.png` logo asset.
- Five-language UI for `ContinueWithAlefButton`: English, Pashto, Dari, Russian, and Simplified Chinese, with device detection, explicit `locale`, user selection, English fallback, and RTL for Pashto and Dari.

## 0.1.0 — 2026-11-29

### Added

- Initial official React Native SDK with TypeScript declarations.
- Authorization Code flow with mandatory S256 PKCE and nonce through `react-native-app-auth` 9.1 and the system browser.
- Typed login, interrupted Android authorization recovery, callback validation, profile, refresh, restore, revocation, and logout APIs.
- Stable `AlefIdError` codes for cancellation, state/callback failures, token operations, discovery, UserInfo, and secure storage.
- Refresh-credential persistence through `react-native-keychain` using non-syncing iOS Keychain and Android Keystore-backed AES-GCM storage. Access and ID tokens remain in memory.
- Accessible light/dark **Continue with ALEF** button with busy and duplicate-press protection.
- Android App Link, iOS Universal Link, custom-scheme, association-hosting, entitlement, and Android process-recovery examples.
- Vitest unit coverage, declaration build, npm package contents, and clean-install consumer fixture.

### Verification boundaries

- Live integration was not run.
- Android/iOS emulator, simulator, and physical-device builds and flows were not run in the JavaScript-only verification environment. Unit tests and consumer fixtures do not prove native interoperability or OIDC certification.
