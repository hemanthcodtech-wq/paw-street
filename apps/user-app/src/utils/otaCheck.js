import * as Updates from 'expo-updates';

let otaChecking = false;

/** Silently check Expo EAS for a newer OTA bundle and apply it without showing any popup. */
export async function checkOtaUpdate() {
  if (__DEV__ || otaChecking || !Updates?.isEnabled) return;
  otaChecking = true;
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check?.isAvailable) return;
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
  } catch (_) {
  } finally {
    otaChecking = false;
  }
}
