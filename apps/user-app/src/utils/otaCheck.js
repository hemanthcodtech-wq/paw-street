import * as Updates from 'expo-updates';

let otaChecking = false;
let pendingOtaReload = false;

/**
 * Check Expo EAS for an OTA bundle.
 * By default (`reloadImmediately: false`) downloads silently in the background so it applies on next launch
 * without interrupting startup or re-triggering the Splash screen.
 * Pass `{ reloadImmediately: true }` on explicit pull-to-refresh to apply updates immediately.
 */
export async function checkOtaUpdate({ reloadImmediately = false } = {}) {
  if (__DEV__ || !Updates?.isEnabled) return false;
  if (reloadImmediately && pendingOtaReload) {
    pendingOtaReload = false;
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
    if (!check?.isAvailable) return false;
    await Updates.fetchUpdateAsync();
    if (reloadImmediately) {
      pendingOtaReload = false;
      await Updates.reloadAsync();
    } else {
      pendingOtaReload = true;
    }
    return true;
  } catch (_) {
    return false;
  } finally {
    otaChecking = false;
  }
}
