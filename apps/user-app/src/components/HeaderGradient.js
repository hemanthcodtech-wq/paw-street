import React from 'react';
import { View, StyleSheet, Platform, StatusBar as RNStatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Smooth vertical pastel-yellow gradient matching the brand header reference:
// Top (#FFE373) -> Mid (#FFF1B0) -> Bottom (#FFFDF2)
const GRADIENT_STOPS = [
  [255, 227, 115], // #FFE373
  [255, 241, 176], // #FFF1B0
  [255, 253, 242], // #FFFDF2
];

function lerpChannel(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function buildGradientBands(count = 24) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0 : i / (count - 1);
    const [c0, c1, localT] =
      t < 0.5
        ? [GRADIENT_STOPS[0], GRADIENT_STOPS[1], t * 2]
        : [GRADIENT_STOPS[1], GRADIENT_STOPS[2], (t - 0.5) * 2];
    const r = lerpChannel(c0[0], c1[0], localT);
    const g = lerpChannel(c0[1], c1[1], localT);
    const b = lerpChannel(c0[2], c1[2], localT);
    out.push(`rgb(${r},${g},${b})`);
  }
  return out;
}

const GRADIENT_BANDS = buildGradientBands(24);

export default function HeaderGradient({
  children,
  style,
  safeTop = true,
  fill = false,
  topOffset = 8,
}) {
  const insets = useSafeAreaInsets();
  const statusTop =
    Platform.OS === 'web'
      ? 0
      : Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 0);

  const gradientLayer =
    Platform.OS === 'web' ? (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundImage:
              'linear-gradient(180deg, #FFE373 0%, #FFF1B0 55%, #FFFDF2 100%)',
          },
        ]}
      />
    ) : (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {GRADIENT_BANDS.map((bg, idx) => (
          <View key={idx} style={{ flex: 1, backgroundColor: bg }} />
        ))}
      </View>
    );

  if (fill) {
    return (
      <View style={[{ flex: 1, overflow: 'hidden', backgroundColor: '#FFE373' }, style]}>
        {gradientLayer}
        {children}
      </View>
    );
  }

  return (
    <View
      style={[
        { overflow: 'hidden', backgroundColor: '#FFF1B0' },
        style,
        safeTop ? { paddingTop: statusTop + topOffset } : null,
      ]}
    >
      {gradientLayer}
      {children}
    </View>
  );
}
