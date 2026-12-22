import type { ReactNode } from 'react'

export interface GestureResponderEvent {
  nativeEvent: unknown
}
export type ViewStyle = Record<string, unknown>
export type StyleProp<T> = T | false | null | undefined | readonly StyleProp<T>[]
export interface PressableProps {
  accessibilityLabel?: string
  accessibilityHint?: string
  accessibilityState?: {
    disabled?: boolean
    busy?: boolean
    expanded?: boolean
    checked?: boolean | 'mixed'
    selected?: boolean
  }
  testID?: string
}
export declare function ActivityIndicator(props: Record<string, unknown>): ReactNode
export declare function Image(props: Record<string, unknown>): ReactNode
export declare function Pressable(props: PressableProps): ReactNode
export declare function Text(props: Record<string, unknown>): ReactNode
export declare function View(props: Record<string, unknown>): ReactNode
export declare const StyleSheet: {
  create<T>(styles: T): T
}
export declare const Platform: { OS: string }
export declare const NativeModules: Record<string, unknown>
export declare const I18nManager: { localeIdentifier?: string, isRTL: boolean }
