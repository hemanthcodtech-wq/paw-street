import { NativeModules, Platform, Linking } from 'react-native';

const NativeOverlay = Platform.OS === 'android' ? NativeModules?.FloatingOverlay : null;

export function hasFloatingOverlaySupport() {
  return Boolean(NativeOverlay && typeof NativeOverlay.showOverlay === 'function');
}

export async function canDrawOverlays() {
  if (Platform.OS !== 'android') return false;
  if (!NativeOverlay || typeof NativeOverlay.canDrawOverlays !== 'function') {
    return null; // Unknown on older native binary without module
  }
  try {
    return Boolean(await NativeOverlay.canDrawOverlays());
  } catch (_) {
    return false;
  }
}

export async function requestOverlayPermission() {
  if (Platform.OS !== 'android') return false;
  if (NativeOverlay && typeof NativeOverlay.requestOverlayPermission === 'function') {
    try {
      await NativeOverlay.requestOverlayPermission();
      return true;
    } catch (_) {}
  }
  try {
    await Linking.sendIntent('android.settings.action.MANAGE_OVERLAY_PERMISSION');
    return true;
  } catch (_) {
    return false;
  }
}

export async function showFloatingTripOverlay({
  apiBaseUrl = 'https://pawsnear.com/api',
  authToken = '',
  targetOrderId = '',
  orderCode = 'ACTIVE TRIP',
  customerName = 'Pet Parent',
  dropAddress = 'Delivery Location',
  paymentLabel = '',
  isArrived = false,
} = {}) {
  if (!NativeOverlay || typeof NativeOverlay.showOverlay !== 'function') return false;
  try {
    return Boolean(
      await NativeOverlay.showOverlay(
        String(apiBaseUrl || 'https://pawsnear.com/api'),
        String(authToken || ''),
        String(targetOrderId || ''),
        String(orderCode || 'ACTIVE TRIP'),
        String(customerName || 'Pet Parent'),
        String(dropAddress || 'Delivery Location'),
        String(paymentLabel || ''),
        Boolean(isArrived)
      )
    );
  } catch (_) {
    return false;
  }
}

export async function hideFloatingTripOverlay() {
  if (!NativeOverlay || typeof NativeOverlay.hideOverlay !== 'function') return false;
  try {
    await NativeOverlay.hideOverlay();
    return true;
  } catch (_) {
    return false;
  }
}
