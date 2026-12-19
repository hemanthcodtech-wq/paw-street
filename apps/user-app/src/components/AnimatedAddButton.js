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
import { colors } from '../theme/colors';

/**
 * AnimatedAddButton
 * Brand Logo Yellow (#FFB703) + Deep Charcoal (#18242B) animations:
 * - On tap: tactile spring bounce + "+1 🐾" spark + 1-shot sheen sweep + brief "Added ✓"
 * - On "cta" checkout state ("Proceed to Checkout • ₹..."): plays a 1-shot
 *   White (#FFFFFF) -> swift Brand Logo Yellow (#FFB703) fill animation on each add!
 */
export default function AnimatedAddButton({
  onPress,
  variant = 'full',
  label = 'Add to Cart',
  addedLabel,
  isAdded = false,
  actionTrigger = 0,
  disabled = false,
  priceText,
  style,
  textStyle,
  showFloatSpark = true,
  confirmOnPress = true,
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const fillProgress = useRef(new Animated.Value(isAdded ? 1 : 0)).current;
  const shimmerAnim = useRef(new Animated.Value(-1)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;
  const floatOpacity = useRef(new Animated.Value(0)).current;
  const arrowAnim = useRef(new Animated.Value(0)).current;

  const [btnWidth, setBtnWidth] = useState(220);
  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef(null);
  const fillSeqRef = useRef(null);
  const prevAddedRef = useRef(isAdded);
  const prevTriggerRef = useRef(actionTrigger);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (fillSeqRef.current) fillSeqRef.current.stop();
    };
  }, []);

  const playOneShotWhiteToYellow = () => {
    if (fillSeqRef.current) fillSeqRef.current.stop();
    fillProgress.setValue(0);
    shimmerAnim.setValue(-1);
    arrowAnim.setValue(0);

    const seq = Animated.sequence([
      Animated.delay(75),
      Animated.parallel([
        Animated.timing(fillProgress, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(160),
          Animated.timing(arrowAnim, {
            toValue: 5,
            duration: 150,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(arrowAnim, {
            toValue: 0,
            duration: 170,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);

    fillSeqRef.current = seq;
    seq.start();
  };

  // Trigger 1-shot White -> Logo Yellow animation on CTA when item added or count incremented
  useEffect(() => {
    const prevAdded = prevAddedRef.current;
    const prevTrig = prevTriggerRef.current;
    prevAddedRef.current = isAdded;
    prevTriggerRef.current = actionTrigger;

    if (variant !== 'cta' || disabled) return;
    if (!isAdded) {
      fillProgress.setValue(0);
      return;
    }

    if (!prevAdded || (actionTrigger > 0 && actionTrigger !== prevTrig)) {
      playOneShotWhiteToYellow();
    }
  }, [variant, isAdded, actionTrigger, disabled]);

  const triggerBounceAndSpark = () => {
    scaleAnim.setValue(0.9);
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 4,
      tension: 210,
      useNativeDriver: true,
    }).start();

    shimmerAnim.setValue(-1);
    Animated.timing(shimmerAnim, {
      toValue: 1,
      duration: 480,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();

    if (showFloatSpark) {
      floatAnim.setValue(0);
      floatOpacity.setValue(1);
      Animated.parallel([
        Animated.timing(floatAnim, {
          toValue: -20,
          duration: 620,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(floatOpacity, {
          toValue: 0,
          duration: 620,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    }

    if (confirmOnPress && !(variant === 'cta' && isAdded)) {
      setJustAdded(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setJustAdded(false), 750);
    }
  };

  const handlePressIn = () => {
    if (disabled) return;
    Animated.spring(scaleAnim, {
      toValue: 0.93,
      friction: 6,
      tension: 260,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 5,
      tension: 220,
      useNativeDriver: true,
    }).start();
  };

  const handlePress = () => {
    if (disabled) return;
    triggerBounceAndSpark();
    onPress?.();
  };

  const shimmerTranslate = shimmerAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: [-140, Math.max(btnWidth + 40, 220)],
  });

  const yellowFillTranslateX = fillProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-Math.max(btnWidth, 200), 0],
  });

  const isSuccessFlash = justAdded && !disabled;
  const isCtaCheckout = variant === 'cta' && isAdded && !disabled;
  const darkContentOnYellow = isCtaCheckout || isSuccessFlash;

  const baseStyle =
    variant === 'compact'
      ? [styles.compactBtn, isSuccessFlash && styles.compactBtnAdded]
      : variant === 'cta'
      ? [
          styles.ctaBtn,
          isCtaCheckout && styles.ctaBtnCheckoutWhiteBase,
          disabled && styles.btnDisabled,
        ]
      : [styles.fullBtn, isSuccessFlash && styles.fullBtnAdded];

  const baseTextStyle =
    variant === 'compact'
      ? [styles.compactText, isSuccessFlash && styles.compactTextAdded]
      : variant === 'cta'
      ? [styles.ctaText, darkContentOnYellow && styles.ctaTextDark]
      : [styles.fullText, isSuccessFlash && styles.fullTextAdded];

  const displayText = isSuccessFlash
    ? addedLabel || (variant === 'compact' ? '✓ Added' : 'Added ✓')
    : label;

  const iconColor =
    variant === 'cta'
      ? darkContentOnYellow
        ? '#18242B'
        : '#FFFFFF'
      : isSuccessFlash
      ? '#18242B'
      : '#FFFFFF';

  return (
    <View style={[variant === 'cta' ? { flex: 1 } : null, { position: 'relative' }]}>
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <Pressable
          disabled={disabled}
          onLayout={(e) => {
            const w = Math.ceil(e.nativeEvent.layout.width);
            if (w > 40 && Math.abs(w - btnWidth) > 2) setBtnWidth(w);
          }}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={handlePress}
          style={[...baseStyle, style, { overflow: 'hidden' }]}
        >
          {/* For CTA checkout mode: start White (#FFFFFF) and sweep quickly into Logo Yellow (#FFB703) once */}
          {isCtaCheckout && (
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
          )}

          {/* Single glossy shimmer streak */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.shimmerOverlay,
              {
                transform: [{ translateX: shimmerTranslate }, { skewX: '-22deg' }],
              },
            ]}
          />

          {variant === 'full' && (
            <Ionicons
              name={isSuccessFlash ? 'checkmark-circle' : 'cart-outline'}
              size={13}
              color={iconColor}
            />
          )}

          {variant === 'cta' && (
            <Animated.View
              style={
                isCtaCheckout
                  ? { transform: [{ translateX: arrowAnim }] }
                  : null
              }
            >
              <Ionicons
                name={
                  disabled
                    ? 'alert-circle-outline'
                    : isSuccessFlash
                    ? 'checkmark-circle'
                    : isCtaCheckout
                    ? 'arrow-forward-circle'
                    : 'bag-add'
                }
                size={18}
                color={iconColor}
              />
            </Animated.View>
          )}

          <Text style={[baseTextStyle, textStyle]} numberOfLines={1}>
            {displayText}
            {priceText ? ` • ${priceText}` : ''}
          </Text>
        </Pressable>
      </Animated.View>

      {showFloatSpark && !disabled && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.floatSpark,
            {
              opacity: floatOpacity,
              transform: [{ translateY: floatAnim }],
            },
          ]}
        >
          <Text style={styles.floatSparkText}>+1 🐾</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#18242B',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 6,
  },
  fullBtnAdded: {
    backgroundColor: '#FFB703',
  },
  fullText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  fullTextAdded: {
    color: '#18242B',
    fontWeight: '900',
  },
  compactBtn: {
    backgroundColor: '#FFF8E7',
    borderWidth: 1,
    borderColor: colors.primaryDark,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactBtnAdded: {
    backgroundColor: '#FFB703',
    borderColor: '#FFB703',
  },
  compactText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  compactTextAdded: {
    color: '#18242B',
    fontWeight: '900',
  },
  ctaBtn: {
    backgroundColor: '#18242B',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  ctaBtnCheckoutWhiteBase: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  btnDisabled: {
    backgroundColor: '#94A3B8',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    flexShrink: 1,
  },
  ctaTextDark: {
    color: '#18242B',
  },
  shimmerOverlay: {
    position: 'absolute',
    top: -10,
    bottom: -10,
    width: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.42)',
  },
  floatSpark: {
    position: 'absolute',
    top: -8,
    right: 6,
    backgroundColor: '#FFB703',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#18242B',
    zIndex: 50,
    elevation: 6,
  },
  floatSparkText: {
    color: '#18242B',
    fontSize: 9.5,
    fontWeight: '900',
  },
});
