import * as Updates from 'expo-updates';

let otaChecking = false;
let pendingOtaReload = false;
let reloadRequested = false;

/**
 * Check Expo EAS for an OTA bundle.
 * Pass `{ reloadImmediately: true }` (used on app open, foreground resume & pull-to-refresh)
 * to download and immediately auto-reload the app without requiring manual close/reopen.
 */
export async function checkOtaUpdate({ reloadImmediately = false } = {}) {
  if (__DEV__ || !Updates?.isEnabled) return false;
  if (reloadImmediately) reloadRequested = true;
  if (reloadImmediately && pendingOtaReload) {
    pendingOtaReload = false;
    reloadRequested = false;
    try {
      await Updates.reloadAsync();
      return true;
    } catch (_) {
      return false;
    }
  }
  if (otaChecking) return false;
  otaChecking = true;
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check?.isAvailable) {
      reloadRequested = false;
      return false;
    }
    await Updates.fetchUpdateAsync();
    if (reloadImmediately || reloadRequested) {
      pendingOtaReload = false;
      reloadRequested = false;
      await Updates.reloadAsync();
    } else {
      pendingOtaReload = true;
    }
    return true;
  } catch (_) {
    reloadRequested = false;
    return false;
  } finally {
    otaChecking = false;
  }
}
