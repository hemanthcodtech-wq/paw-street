import React, { useEffect, useRef } from 'react';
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
 * Floating pop-up cart summary bar that springs up from the bottom when items
 * are added, pulses when item count increases, and features an eye-catching
 * shimmering "Proceed to Checkout" CTA button with a nudging arrow.
 */
export default function AnimatedStickyCartBar({
  totalItemCount,
  subtotal,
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
  const shimmerX = useRef(new Animated.Value(-1)).current;
  const arrowX = useRef(new Animated.Value(0)).current;
  const prevCountRef = useRef(0);

  // Slide-in on appear & pop pulse whenever count rises
  useEffect(() => {
    const prev = prevCountRef.current;
    prevCountRef.current = totalItemCount;

    if (totalItemCount <= 0) {
      slideY.setValue(70);
      opacity.setValue(0);
      barScale.setValue(0.92);
      return;
    }

    if (prev === 0) {
      slideY.setValue(70);
      opacity.setValue(0);
      barScale.setValue(0.92);
      Animated.parallel([
        Animated.spring(slideY, {
          toValue: 0,
          friction: 6,
          tension: 110,
          useNativeDriver: true,
        }),
        Animated.spring(barScale, {
          toValue: 1,
          friction: 6,
          tension: 120,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (totalItemCount > prev) {
      // Happy pulse & bag wiggle on every additional Add to Cart tap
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

    if (totalItemCount > prev) {
      countScale.setValue(1.32);
      Animated.spring(countScale, {
        toValue: 1,
        friction: 4,
        tension: 200,
        useNativeDriver: true,
      }).start();

      bagRotate.setValue(0);
      Animated.sequence([
        Animated.timing(bagRotate, { toValue: -1, duration: 75, useNativeDriver: true }),
        Animated.timing(bagRotate, { toValue: 1, duration: 90, useNativeDriver: true }),
        Animated.timing(bagRotate, { toValue: -0.5, duration: 75, useNativeDriver: true }),
        Animated.timing(bagRotate, { toValue: 0, duration: 75, useNativeDriver: true }),
      ]).start();
    }
  }, [totalItemCount, slideY, opacity, barScale, bagRotate, countScale]);

  // Continuous attractive shimmer & subtle arrow glide on the Checkout CTA
  useEffect(() => {
    if (totalItemCount <= 0) return undefined;

    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1800),
        Animated.timing(shimmerX, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerX, {
          toValue: -1,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );

    const arrowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(arrowX, {
          toValue: 4,
          duration: 520,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(arrowX, {
          toValue: 0,
          duration: 520,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    shimmerLoop.start();
    arrowLoop.start();

    return () => {
      shimmerLoop.stop();
      arrowLoop.stop();
    };
  }, [totalItemCount, shimmerX, arrowX]);

  if (totalItemCount <= 0) return null;

  const bagSpin = bagRotate.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-14deg', '14deg'],
  });

  const shimmerTranslate = shimmerX.interpolate({
    inputRange: [-1, 1],
    outputRange: [-110, 210],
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
          <Animated.View
            pointerEvents="none"
            style={[
              styles.shimmer,
              { transform: [{ translateX: shimmerTranslate }, { skewX: '-22deg' }] },
            ]}
          />
          <Text style={styles.checkoutBtnText}>{buttonLabel}</Text>
          <Animated.View style={{ transform: [{ translateX: arrowX }] }}>
            <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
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
    backgroundColor: '#16A34A',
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
    width: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.30)',
  },
  checkoutBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
});
