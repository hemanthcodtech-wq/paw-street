import React, { useEffect, useRef, useState } from 'react';
import { View, Platform, StatusBar as RNStatusBar, Keyboard, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function useKeyboardInset(enabled = true, containerRef = null) {
  const insets = useSafeAreaInsets();
  const [kbBottom, setKbBottom] = useState(0);
  const maxHeightRef = useRef(0);
  const currentHeightRef = useRef(0);
  const kbMetricsRef = useRef({ height: 0, screenY: 0 });

  const recomputePadding = (kbHeight, screenY, curHeight) => {
    if (!enabled || Platform.OS === 'web' || kbHeight <= 0) {
      setKbBottom(0);
      return;
    }

    const baseHeight = maxHeightRef.current;
    const osAlreadyResized =
      baseHeight > 0 && curHeight > 0 && baseHeight - curHeight >= kbHeight * 0.55;

    if (
      containerRef?.current &&
      typeof containerRef.current.measureInWindow === 'function'
    ) {
      containerRef.current.measureInWindow((_x, y, _w, h) => {
        if (h > 0 && screenY > 0) {
          const overlap = Math.max(0, Math.round(y + h - screenY));
          setKbBottom(overlap);
          return;
        }
        const winH = Dimensions.get('window').height;
        const bottomChrome = baseHeight > 0 ? Math.max(0, winH - baseHeight) : 0;
        if (osAlreadyResized) {
          setKbBottom(0);
        } else {
          setKbBottom(Math.max(0, Math.round(kbHeight - bottomChrome)));
        }
      });
      return;
    }

    if (osAlreadyResized) {
      setKbBottom(0);
    } else {
      setKbBottom(Math.max(0, Math.round(kbHeight)));
    }
  };

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return undefined;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const h = Number(e?.endCoordinates?.height || 0);
      const screenY = Number(e?.endCoordinates?.screenY || 0);
      kbMetricsRef.current = { height: h, screenY };
      recomputePadding(h, screenY, currentHeightRef.current);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      kbMetricsRef.current = { height: 0, screenY: 0 };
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
    if (kbMetricsRef.current.height === 0 && h > maxHeightRef.current) {
      maxHeightRef.current = h;
    }
    if (kbMetricsRef.current.height > 0) {
      recomputePadding(
        kbMetricsRef.current.height,
        kbMetricsRef.current.screenY,
        h
      );
    }
  };

  return { kbBottom, onContainerLayout };
}

export default function SafeScreen({
  children,
  style,
  backgroundColor,
  topColor,
  rawTop = false,
  keyboardAware = true,
}) {
  const insets = useSafeAreaInsets();
  const containerRef = useRef(null);
  const { kbBottom, onContainerLayout } = useKeyboardInset(keyboardAware, containerRef);
  const top = Platform.OS === 'web'
    ? 0
    : Math.max(insets.top, Platform.OS === 'android' ? ((RNStatusBar.currentHeight || 28) + 6) : 0);

  if (rawTop) {
    return (
      <View
        ref={containerRef}
        collapsable={false}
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
        ref={containerRef}
        collapsable={false}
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
      ref={containerRef}
      collapsable={false}
      onLayout={onContainerLayout}
      style={[{ flex: 1, paddingTop: top, paddingBottom: kbBottom }, backgroundColor ? { backgroundColor } : null, style]}
    >
      {children}
    </View>
  );
}
