import React, { useEffect, useRef, useState } from 'react';
import { View, Platform, StatusBar as RNStatusBar, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function useKeyboardInset(enabled = true) {
  const insets = useSafeAreaInsets();
  const [kbBottom, setKbBottom] = useState(0);
  const maxHeightRef = useRef(0);
  const currentHeightRef = useRef(0);
  const kbHeightRef = useRef(0);

  const recomputePadding = (kbHeight, curHeight) => {
    if (!enabled || Platform.OS === 'web' || kbHeight <= 0) {
      setKbBottom(0);
      return;
    }
    const baseHeight = maxHeightRef.current;
    // Only apply manual bottom padding if OS did not already shrink the window (adjustPan / edge-to-edge)
    const osAlreadyResized = baseHeight > 0 && curHeight > 0 && (baseHeight - curHeight) >= kbHeight * 0.55;
    if (osAlreadyResized) {
      setKbBottom(0);
    } else {
      setKbBottom(kbHeight + Math.max(insets.bottom, 16) + 12);
    }
  };

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return undefined;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const h = Number(e?.endCoordinates?.height || 0);
      kbHeightRef.current = h;
      recomputePadding(h, currentHeightRef.current);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      kbHeightRef.current = 0;
      setKbBottom(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [enabled, insets.bottom]);

  const onContainerLayout = (e) => {
    const h = Number(e?.nativeEvent?.layout?.height || 0);
    if (h <= 0) return;
    currentHeightRef.current = h;
    if (kbHeightRef.current === 0 && h > maxHeightRef.current) {
      maxHeightRef.current = h;
    }
    if (kbHeightRef.current > 0) {
      recomputePadding(kbHeightRef.current, h);
    }
  };

  return { kbBottom, onContainerLayout };
}

export default function SafeScreen({ children, style, backgroundColor, topColor, rawTop = false, keyboardAware = true }) {
  const insets = useSafeAreaInsets();
  const { kbBottom, onContainerLayout } = useKeyboardInset(keyboardAware);
  const top = Platform.OS === 'web'
    ? 0
    : Math.max(insets.top, Platform.OS === 'android' ? ((RNStatusBar.currentHeight || 28) + 6) : 0);

  if (rawTop) {
    return (
      <View
        onLayout={onContainerLayout}
        style={[{ flex: 1, paddingBottom: kbBottom }, backgroundColor ? { backgroundColor } : null, style]}
      >
        {children}
      </View>
    );
  }

  if (topColor) {
    return (
      <View
        onLayout={onContainerLayout}
        style={[{ flex: 1, paddingBottom: kbBottom }, backgroundColor ? { backgroundColor } : null, style]}
      >
        {top > 0 && <View style={{ height: top, backgroundColor: topColor }} />}
        <View style={{ flex: 1 }}>
          {children}
        </View>
      </View>
    );
  }

  return (
    <View
      onLayout={onContainerLayout}
      style={[{ flex: 1, paddingTop: top, paddingBottom: kbBottom }, backgroundColor ? { backgroundColor } : null, style]}
    >
      {children}
    </View>
  );
}
