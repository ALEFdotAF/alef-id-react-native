import {
  authorize,
  logout,
  refresh,
  resumePendingAuthorize,
  revoke,
} from 'react-native-app-auth'
import type { AppAuthAdapter } from './types.js'

export const defaultAppAuthAdapter: AppAuthAdapter = {
  authorize,
  resumePendingAuthorize,
  refresh,
  revoke,
  logout,
}
