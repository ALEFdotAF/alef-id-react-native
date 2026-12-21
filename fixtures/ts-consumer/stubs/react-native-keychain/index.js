let credential = null
export const ACCESSIBLE = { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly' }
export const STORAGE_TYPE = { AES_GCM_NO_AUTH: 'KeystoreAESGCM_NoAuth' }
export async function getGenericPassword() { return credential }
export async function setGenericPassword(username, password, options) {
  credential = { username, password, service: options.service, storage: options.storage }
  return { service: options.service, storage: options.storage }
}
export async function resetGenericPassword() {
  credential = null
  return true
}
