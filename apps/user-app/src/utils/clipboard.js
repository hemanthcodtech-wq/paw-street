import { Clipboard, Platform } from 'react-native';

export async function copyToClipboard(text) {
  const value = String(text || '').trim();
  if (!value) return false;
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
    if (Clipboard && typeof Clipboard.setString === 'function') {
      Clipboard.setString(value);
      return true;
    }
  } catch (_) {}
  return false;
}

export async function readFromClipboard() {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      return await navigator.clipboard.readText();
    }
    if (Clipboard && typeof Clipboard.getString === 'function') {
      return await Clipboard.getString();
    }
  } catch (_) {}
  return '';
}
