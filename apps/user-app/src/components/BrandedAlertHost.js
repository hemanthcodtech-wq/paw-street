import React, { useEffect, useState } from 'react';
import { Alert, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

let showAlertHandler = null;
const originalAlert = Alert.alert.bind(Alert);
let isPatched = false;

export function installBrandedAlert() {
  if (isPatched) return;
  try {
    Alert.alert = (title, message, buttons, options) => {
      if (showAlertHandler) {
        showAlertHandler({ title, message, buttons, options });
      } else {
        originalAlert(title, message, buttons, options);
      }
    };
    isPatched = true;
  } catch (_) {}
}

installBrandedAlert();

function resolveVisualMeta(title = '', message = '', buttons = []) {
  const text = `${title} ${message}`.toLowerCase();
  const hasDestructive = Array.isArray(buttons) && buttons.some((b) => b?.style === 'destructive');

  if (text.includes('pending') || text.includes('approval') || text.includes('review')) {
    return {
      icon: 'hourglass-outline',
      iconColor: '#D97706',
      badgeBg: '#FEF3C7',
      accentBg: '#0F172A',
      accentText: '#FFFFFF',
    };
  }
  if (hasDestructive || text.includes('delete') || text.includes('remove')) {
    return {
      icon: 'trash-outline',
      iconColor: '#DC2626',
      badgeBg: '#FEE2E2',
      accentBg: '#DC2626',
      accentText: '#FFFFFF',
    };
  }
  if (
    text.includes('error') ||
    text.includes('failed') ||
    text.includes('invalid') ||
    text.includes('mismatch') ||
    text.includes('cannot') ||
    text.includes('could not') ||
    text.includes('not found') ||
    text.includes('rejected')
  ) {
    return {
      icon: 'alert-circle-outline',
      iconColor: '#DC2626',
      badgeBg: '#FEE2E2',
      accentBg: '#0F172A',
      accentText: '#FFFFFF',
    };
  }
  if (
    text.includes('gps') ||
    text.includes('location') ||
    text.includes('pinned') ||
    text.includes('geocoded')
  ) {
    return {
      icon: 'location-outline',
      iconColor: '#0284C7',
      badgeBg: '#E0F2FE',
      accentBg: '#0F172A',
      accentText: '#FFFFFF',
    };
  }
  if (
    text.includes('success') ||
    text.includes('saved') ||
    text.includes('updated') ||
    text.includes('submitted') ||
    text.includes('created') ||
    text.includes('added') ||
    text.includes('booked') ||
    text.includes('confirmed') ||
    text.includes('found') ||
    text.includes('welcome')
  ) {
    return {
      icon: 'checkmark-circle-outline',
      iconColor: '#16A34A',
      badgeBg: '#DCFCE7',
      accentBg: '#FFB703',
      accentText: '#0F172A',
    };
  }
  return {
    icon: 'information-circle-outline',
    iconColor: '#D97706',
    badgeBg: '#FFFBEB',
    accentBg: '#0F172A',
    accentText: '#FFFFFF',
  };
}

function cleanTitle(raw = '') {
  return String(raw || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function BrandedAlertHost() {
  const [queue, setQueue] = useState([]);

  useEffect(() => {
    installBrandedAlert();
    showAlertHandler = (payload) => {
      setQueue((prev) => [...prev, payload]);
    };
    return () => {
      showAlertHandler = null;
    };
  }, []);

  const current = queue[0] || null;
  if (!current) return null;

  const rawButtons =
    Array.isArray(current.buttons) && current.buttons.length > 0
      ? current.buttons
      : [{ text: 'OK' }];

  const meta = resolveVisualMeta(current.title, current.message, rawButtons);
  const displayTitle = cleanTitle(current.title) || 'Notice';
  const displayMessage = current.message ? String(current.message) : '';

  const dismissAndRun = (onPress) => {
    setQueue((prev) => prev.slice(1));
    if (typeof onPress === 'function') {
      setTimeout(() => {
        try {
          onPress();
        } catch (_) {}
      }, 60);
    }
  };

  const isHorizontalTwo = rawButtons.length === 2;

  return (
    <Modal
      visible={true}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (current.options?.cancelable !== false) {
          const cancelBtn = rawButtons.find((b) => b?.style === 'cancel');
          dismissAndRun(cancelBtn?.onPress || current.options?.onDismiss);
        }
      }}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={[styles.iconBadge, { backgroundColor: meta.badgeBg }]}>
            <Ionicons name={meta.icon} size={28} color={meta.iconColor} />
          </View>

          <Text style={styles.title}>{displayTitle}</Text>
          {!!displayMessage && <Text style={styles.message}>{displayMessage}</Text>}

          <View style={[styles.btnContainer, isHorizontalTwo && styles.btnRow]}>
            {rawButtons.map((btn, idx) => {
              const isCancel = btn?.style === 'cancel';
              const isDestructive = btn?.style === 'destructive';
              return (
                <TouchableOpacity
                  key={`${btn?.text || 'btn'}-${idx}`}
                  activeOpacity={0.85}
                  onPress={() => dismissAndRun(btn?.onPress)}
                  style={[
                    styles.btn,
                    isHorizontalTwo && { flex: 1 },
                    isCancel
                      ? styles.btnCancel
                      : isDestructive
                        ? styles.btnDestructive
                        : { backgroundColor: meta.accentBg },
                  ]}
                >
                  <Text
                    style={[
                      styles.btnText,
                      isCancel
                        ? styles.btnCancelText
                        : isDestructive
                          ? styles.btnWhiteText
                          : { color: meta.accentText },
                    ]}
                  >
                    {btn?.text || 'OK'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 345,
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 18,
  },
  iconBadge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 20,
  },
  btnContainer: {
    width: '100%',
    gap: 10,
  },
  btnRow: {
    flexDirection: 'row',
  },
  btn: {
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  btnCancel: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  btnDestructive: {
    backgroundColor: '#DC2626',
  },
  btnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  btnCancelText: {
    color: '#334155',
  },
  btnWhiteText: {
    color: '#FFFFFF',
  },
});
