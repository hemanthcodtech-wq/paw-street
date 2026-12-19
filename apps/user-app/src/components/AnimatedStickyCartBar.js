import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/**
 * AnimatedStickyCartBar
 * Floating pop-up checkout bar when items are in cart.
 * Every Add-to-Cart action triggers a single crisp animation on the
 * "Proceed to Checkout" button: starts Pure White (#FFFFFF) and swiftly
 * sweeps/fills into Brand Logo Yellow (#FFB703) once per add, with spring pop
 * and a single arrow nudge (no infinite loop).
 */
export default function AnimatedStickyCartBar({
  totalItemCount,
  subtotal,
  lastAddedAt = 0,
  onPressCheckout,
  buttonLabel = 'Proceed to Checkout',
  style,
}) {
  const slideY = useRef(new Animated.Value(70)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const barScale = useRef(new Animated.Value(0.92)).current;
  const bagRotate = useRef(new Animated.Value(0)).current;
  const countScale = useRef(new Animated.Value(1)).current;
  const btnScale = useRef(new Animated.Value(1)).current;
  const fillProgress = useRef(new Animated.Value(1)).current;
  const shimmerX = useRef(new Animated.Value(-1)).current;
  const arrowX = useRef(new Animated.Value(0)).current;

  const [btnWidth, setBtnWidth] = useState(180);
  const prevCountRef = useRef(0);
  const prevAddedAtRef = useRef(0);
  const animRef = useRef(null);

  const playOneShotWhiteToYellow = () => {
    if (animRef.current) {
      animRef.current.stop();
    }

    // Start crisp White (#FFFFFF), hold briefly, then swiftly sweep into #FFB703 Logo Yellow once
    fillProgress.setValue(0);
    shimmerX.setValue(-1);
    arrowX.setValue(0);
    btnScale.setValue(0.96);

    const sequence = Animated.sequence([
      Animated.delay(85),
      Animated.parallel([
        Animated.timing(fillProgress, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.spring(btnScale, {
            toValue: 1.05,
            friction: 5,
            tension: 230,
            useNativeDriver: true,
          }),
          Animated.spring(btnScale, {
            toValue: 1,
            friction: 5,
            tension: 200,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(shimmerX, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(180),
          Animated.timing(arrowX, {
            toValue: 5,
            duration: 160,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(arrowX, {
            toValue: 0,
            duration: 180,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);

    animRef.current = sequence;
    sequence.start();
  };

  useEffect(() => {
    const prevCount = prevCountRef.current;
    const prevAddedAt = prevAddedAtRef.current;
    prevCountRef.current = totalItemCount;
    prevAddedAtRef.current = lastAddedAt;

    if (totalItemCount <= 0) {
      slideY.setValue(70);
      opacity.setValue(0);
      barScale.setValue(0.92);
      fillProgress.setValue(1);
      return;
    }

    const didJustAppear = prevCount === 0 && totalItemCount > 0;
    const didAddAgain =
      (lastAddedAt > 0 && lastAddedAt !== prevAddedAt) ||
      totalItemCount > prevCount;

    if (didJustAppear) {
      slideY.setValue(70);
      opacity.setValue(0);
      barScale.setValue(0.92);
      Animated.parallel([
        Animated.spring(slideY, {
          toValue: 0,
          friction: 6,
          tension: 120,
          useNativeDriver: true,
        }),
        Animated.spring(barScale, {
          toValue: 1,
          friction: 6,
          tension: 125,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (didAddAgain) {
      Animated.sequence([
        Animated.spring(barScale, {
          toValue: 1.03,
          friction: 5,
          tension: 240,
          useNativeDriver: true,
        }),
        Animated.spring(barScale, {
          toValue: 1,
          friction: 5,
          tension: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }

    if (didJustAppear || didAddAgain) {
      countScale.setValue(1.3);
      Animated.spring(countScale, {
        toValue: 1,
        friction: 4,
        tension: 200,
        useNativeDriver: true,
      }).start();

      bagRotate.setValue(0);
      Animated.sequence([
        Animated.timing(bagRotate, { toValue: -1, duration: 70, useNativeDriver: true }),
        Animated.timing(bagRotate, { toValue: 1, duration: 85, useNativeDriver: true }),
        Animated.timing(bagRotate, { toValue: -0.5, duration: 70, useNativeDriver: true }),
        Animated.timing(bagRotate, { toValue: 0, duration: 70, useNativeDriver: true }),
      ]).start();

      playOneShotWhiteToYellow();
    }
  }, [totalItemCount, lastAddedAt]);

  if (totalItemCount <= 0) return null;

  const bagSpin = bagRotate.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-14deg', '14deg'],
  });

  const yellowFillTranslateX = fillProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-Math.max(btnWidth, 160), 0],
  });

  const shimmerTranslate = shimmerX.interpolate({
    inputRange: [-1, 1],
    outputRange: [-100, Math.max(btnWidth + 40, 210)],
  });

  return (
    <Animated.View
      style={[
        styles.bar,
        {
          opacity,
          transform: [{ translateY: slideY }, { scale: barScale }],
        },
        style,
      ]}
    >
      <View style={styles.leftRow}>
        <Animated.View style={[styles.bagBadge, { transform: [{ rotate: bagSpin }] }]}>
          <Ionicons name="bag-check" size={18} color="#18242B" />
        </Animated.View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Animated.Text
            style={[styles.countText, { transform: [{ scale: countScale }] }]}
            numberOfLines={1}
          >
            {totalItemCount} item{totalItemCount > 1 ? 's' : ''} added
          </Animated.Text>
          <Text style={styles.amtText} numberOfLines={1}>
            Product Amount: ₹{subtotal}
          </Text>
        </View>
      </View>

      <Animated.View style={{ transform: [{ scale: btnScale }] }}>
        <Pressable
          onLayout={(e) => {
            const w = Math.ceil(e.nativeEvent.layout.width);
            if (w > 40 && Math.abs(w - btnWidth) > 2) {
              setBtnWidth(w);
            }
          }}
          onPressIn={() =>
            Animated.spring(btnScale, {
              toValue: 0.94,
              friction: 6,
              tension: 250,
              useNativeDriver: true,
            }).start()
          }
          onPressOut={() =>
            Animated.spring(btnScale, {
              toValue: 1,
              friction: 5,
              tension: 220,
              useNativeDriver: true,
            }).start()
          }
          onPress={onPressCheckout}
          style={styles.checkoutBtn}
        >
          {/* Rapid Left-to-Right Logo Yellow (#FFB703) Fill over White (#FFFFFF) Base */}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: '#FFB703',
                transform: [{ translateX: yellowFillTranslateX }],
              },
            ]}
          />

          {/* Single crisp glossy highlight streak during transition */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.shimmer,
              { transform: [{ translateX: shimmerTranslate }, { skewX: '-22deg' }] },
            ]}
          />

          <Text style={styles.checkoutBtnText}>{buttonLabel}</Text>
          <Animated.View style={{ transform: [{ translateX: arrowX }] }}>
            <Ionicons name="arrow-forward" size={15} color="#18242B" />
          </Animated.View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#18242B',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: '#253640',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 8,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  bagBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#FFB703',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  countText: {
    color: '#FFB703',
    fontSize: 11,
    fontWeight: '900',
  },
  amtText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    marginTop: 1,
  },
  checkoutBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    overflow: 'hidden',
  },
  shimmer: {
    position: 'absolute',
    top: -10,
    bottom: -10,
    width: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
  checkoutBtnText: {
    color: '#18242B',
    fontSize: 12,
    fontWeight: '900',
  },
});
