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
 * Tactile spring bounce + shimmer sheen + brief "Added ✓" burst & "+1" float.
 * Variants:
 *  - "full": Card full-width button (CatalogScreen)
 *  - "compact": Small "+ ADD" pill button (HomeScreen / StoreDetailScreen)
 *  - "cta": Full-width bottom CTA ("Add to Cart • ₹..." / "Proceed to Checkout • ₹...")
 */
export default function AnimatedAddButton({
  onPress,
  variant = 'full',
  label = 'Add to Cart',
  addedLabel,
  isAdded = false,
  disabled = false,
  priceText,
  style,
  textStyle,
  showFloatSpark = true,
  confirmOnPress = true,
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const shimmerAnim = useRef(new Animated.Value(-1)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;
  const floatOpacity = useRef(new Animated.Value(0)).current;
  const arrowAnim = useRef(new Animated.Value(0)).current;

  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Subtle periodic sheen & arrow nudge on CTA / checkout state
  useEffect(() => {
    if (disabled) return undefined;
    if (variant !== 'cta' && !isAdded) return undefined;

    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(2000),
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: -1,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    shimmerLoop.start();

    let arrowLoop;
    if (variant === 'cta' && isAdded) {
      arrowLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(arrowAnim, {
            toValue: 4,
            duration: 500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(arrowAnim, {
            toValue: 0,
            duration: 500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      arrowLoop.start();
    }

    return () => {
      shimmerLoop.stop();
      if (arrowLoop) arrowLoop.stop();
    };
  }, [variant, isAdded, disabled, shimmerAnim, arrowAnim]);

  const triggerBounceAndSpark = () => {
    scaleAnim.setValue(0.88);
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 4,
      tension: 210,
      useNativeDriver: true,
    }).start();

    shimmerAnim.setValue(-1);
    Animated.timing(shimmerAnim, {
      toValue: 1,
      duration: 550,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();

    if (showFloatSpark) {
      floatAnim.setValue(0);
      floatOpacity.setValue(1);
      Animated.parallel([
        Animated.timing(floatAnim, {
          toValue: -20,
          duration: 650,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(floatOpacity, {
          toValue: 0,
          duration: 650,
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
      toValue: 0.92,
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
    outputRange: [-160, 220],
  });

  const isSuccessFlash = justAdded && !disabled;

  const baseStyle =
    variant === 'compact'
      ? [
          styles.compactBtn,
          isSuccessFlash && styles.compactBtnAdded,
        ]
      : variant === 'cta'
      ? [
          styles.ctaBtn,
          (isAdded || isSuccessFlash) && !disabled && styles.ctaBtnSuccess,
          disabled && styles.btnDisabled,
        ]
      : [
          styles.fullBtn,
          isSuccessFlash && styles.fullBtnAdded,
        ];

  const baseTextStyle =
    variant === 'compact'
      ? [styles.compactText, isSuccessFlash && styles.compactTextAdded]
      : variant === 'cta'
      ? styles.ctaText
      : styles.fullText;

  const displayText = isSuccessFlash
    ? addedLabel || (variant === 'compact' ? '✓ Added' : 'Added ✓')
    : label;

  return (
    <View style={[variant === 'cta' ? { flex: 1 } : null, { position: 'relative' }]}>
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <Pressable
          disabled={disabled}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={handlePress}
          style={[...baseStyle, style, { overflow: 'hidden' }]}
        >
          {/* Glossy shimmer sweep */}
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
              color="#FFFFFF"
            />
          )}

          {variant === 'cta' && (
            <Animated.View
              style={
                isAdded && !disabled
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
                    : isAdded
                    ? 'arrow-forward-circle'
                    : 'bag-add'
                }
                size={18}
                color="#FFFFFF"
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
    backgroundColor: '#023047',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 6,
  },
  fullBtnAdded: {
    backgroundColor: '#16A34A',
  },
  fullText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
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
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
  compactText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  compactTextAdded: {
    color: '#FFFFFF',
  },
  ctaBtn: {
    backgroundColor: colors.primaryDark,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  ctaBtnSuccess: {
    backgroundColor: '#16A34A',
  },
  btnDisabled: {
    backgroundColor: '#94A3B8',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 1,
  },
  shimmerOverlay: {
    position: 'absolute',
    top: -10,
    bottom: -10,
    width: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  floatSpark: {
    position: 'absolute',
    top: -8,
    right: 6,
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    zIndex: 50,
    elevation: 6,
  },
  floatSparkText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
  },
});
