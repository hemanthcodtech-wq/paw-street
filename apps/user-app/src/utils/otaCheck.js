import { Alert } from 'react-native';
import * as Updates from 'expo-updates';

let otaPromptOpen = false;

/** Check Expo EAS for a newer OTA bundle and prompt to reload when ready. */
export async function checkOtaUpdate() {
  if (__DEV__ || otaPromptOpen || !Updates?.isEnabled) return;
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check?.isAvailable) return;
    await Updates.fetchUpdateAsync();
    otaPromptOpen = true;
    Alert.alert(
      'App Update Ready',
      'A new update has been downloaded. Reload now to apply it?',
      [
        {
          text: 'Later',
          style: 'cancel',
          onPress: () => {
            otaPromptOpen = false;
          },
        },
        {
          text: 'Reload Now',
          onPress: () => {
            otaPromptOpen = false;
            Updates.reloadAsync().catch(() => {});
          },
        },
      ]
    );
  } catch (_) {}
}
