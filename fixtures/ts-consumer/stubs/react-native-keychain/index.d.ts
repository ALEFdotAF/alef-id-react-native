export declare const ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: string }
export declare const STORAGE_TYPE: { AES_GCM_NO_AUTH: string }
export declare function getGenericPassword(options?: unknown): Promise<false | {
  username: string
  password: string
  service: string
  storage: string
}>
export declare function setGenericPassword(username: string, password: string, options?: unknown): Promise<false | {
  service: string
  storage: string
}>
export declare function resetGenericPassword(options?: unknown): Promise<boolean>
