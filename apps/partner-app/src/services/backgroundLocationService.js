import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const BACKGROUND_GPS_TASK = 'PAWNEAR_BACKGROUND_GPS';
const ACTIVE_ORDERS_KEY = 'paw_active_delivery_order_ids';
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://pawsnear.com/api';

TaskManager.defineTask(BACKGROUND_GPS_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const { locations } = data;
  if (!locations || locations.length === 0) return;

  const latest = locations[locations.length - 1];
  const { latitude, longitude, heading, speed } = latest.coords;
  const speedKmh = speed && speed > 0 ? Math.round(speed * 3.6) : 0;

  try {
    const raw = await AsyncStorage.getItem(ACTIVE_ORDERS_KEY);
    const orderIds = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(orderIds) || orderIds.length === 0) return;

    await Promise.all(
      orderIds.map((id) =>
        fetch(`${API_BASE_URL}/orders/${id}/location`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lat: latitude,
            lon: longitude,
            heading: heading || 0,
            speed: speedKmh
          })
        }).catch(() => {})
      )
    );
  } catch (e) {
    // Ignore background storage errors
  }
});

export async function hasLocationPermissionsGranted() {
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    const bg = await Location.getBackgroundPermissionsAsync();
    return {
      foreground: fg.status === 'granted',
      background: bg.status === 'granted',
      allGranted: fg.status === 'granted' && bg.status === 'granted',
    };
  } catch (_) {
    return { foreground: false, background: false, allGranted: false };
  }
}

export async function requestBackgroundLocationPermissions() {
  try {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== 'granted') return false;
    const bg = await Location.requestBackgroundPermissionsAsync();
    return bg.status === 'granted';
  } catch (_) {
    return false;
  }
}

export async function startBackgroundLocationTracking(orderIds = [], { requestIfMissing = false } = {}) {
  try {
    await AsyncStorage.setItem(ACTIVE_ORDERS_KEY, JSON.stringify(orderIds));
    const fg = requestIfMissing
      ? await Location.requestForegroundPermissionsAsync()
      : await Location.getForegroundPermissionsAsync();
    if (fg.status !== 'granted') return false;

    const bg = requestIfMissing
      ? await Location.requestBackgroundPermissionsAsync()
      : await Location.getBackgroundPermissionsAsync();
    if (bg.status !== 'granted') return false;

    const isStarted = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_GPS_TASK);
    if (!isStarted) {
      await Location.startLocationUpdatesAsync(BACKGROUND_GPS_TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 1500,
        distanceInterval: 4,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Paws Near Partner • Live Delivery Active',
          notificationBody: 'Sharing live GPS with customer while navigating',
          notificationColor: '#FFB703'
        }
      });
    }
    return true;
  } catch (e) {
    console.warn('Background GPS start error:', e);
    return false;
  }
}

export async function stopBackgroundLocationTracking() {
  try {
    await AsyncStorage.removeItem(ACTIVE_ORDERS_KEY);
    const isStarted = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_GPS_TASK);
    if (isStarted) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_GPS_TASK);
    }
  } catch (e) {
    console.warn('Background GPS stop error:', e);
  }
}
