import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, ScrollView, TouchableOpacity, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '../context/CartContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';

export default function ProductDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { product } = route.params;
  const { cartItems, addToCart, updateQuantity, totalItemCount } = useCart();
  const hasVariants = Array.isArray(product?.variants) && product.variants.length > 0;
  const [selectedVariant, setSelectedVariant] = useState(() => {
    if (!hasVariants) return null;
    return product.variants.find((v) => v.stock === undefined || Number(v.stock) > 0) || product.variants[0];
  });
  const activeCartId = selectedVariant ? `${product.id}__${selectedVariant.label}` : product.id;
  const activeCartItem = cartItems.find((i) => i.id === activeCartId);
  const qtyInCart = Number(activeCartItem?.quantity || 0);
  const activePrice = selectedVariant ? Number(selectedVariant.price) : Number(product.price || 0);
  const activeMrp = selectedVariant
    ? Number(selectedVariant.mrp || selectedVariant.price || 0)
    : Number(product.mrp || product.originalPrice || product.price || 0);
  const discountPct =
    activeMrp > activePrice ? Math.round(((activeMrp - activePrice) / activeMrp) * 100) : 0;
  const isOutOfStock = hasVariants
    ? selectedVariant?.stock !== undefined && Number(selectedVariant.stock) <= 0
    : product?.stock !== undefined && Number(product.stock) <= 0;
  const isPetSale = (product?.category || '').toLowerCase().includes('pet-sale') || (product?.category || '').toLowerCase().includes('pets for sale');

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.container}>
      {/* Floating Top Header Buttons */}
      <View style={styles.header} pointerEvents="box-none">
        <TouchableOpacity style={styles.circleBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={() => navigation.navigate('MainTabs', { screen: 'CartTab' })}
        >
          <Ionicons name="bag-handle-outline" size={20} color={colors.textPrimary} />
          {totalItemCount > 0 && (
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{totalItemCount > 99 ? '99+' : totalItemCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Product Image */}
        <Image source={{ uri: product.image }} style={styles.productImage} />

        <View style={styles.detailsCard}>
          <Text style={styles.brand}>{product.brand}</Text>
          <Text style={styles.title}>{product.name}</Text>

          <View style={styles.ratingRow}>
            <View style={styles.stars}>
              <Ionicons name="star" size={14} color={colors.star} />
              <Text style={styles.ratingVal}>{product.rating || 4.8}</Text>
            </View>
            <Text style={styles.reviewsText}>({product.reviewsCount || 150} reviews)</Text>
            <View style={[styles.stockBadge, isOutOfStock && { backgroundColor: '#FEE2E2' }]}>
              <Text style={[styles.stockText, isOutOfStock && { color: '#DC2626' }]}>
                {isOutOfStock ? 'OUT OF STOCK' : 'IN STOCK'}
              </Text>
            </View>
          </View>

          <View style={styles.priceRow}>
            <Text style={styles.price}>₹{activePrice}</Text>
            {activeMrp > activePrice && (
              <Text style={styles.oldPrice}>₹{activeMrp}</Text>
            )}
            {discountPct > 0 ? (
              <View style={styles.discountBadge}>
                <Text style={styles.discountText}>{discountPct}% OFF</Text>
              </View>
            ) : !!product.discount ? (
              <View style={styles.discountBadge}>
                <Text style={styles.discountText}>{product.discount}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.divider} />

          {/* Store Info */}
          <View style={styles.infoBox}>
            <View style={styles.infoRow}>
              <Ionicons name="storefront" size={18} color={colors.primaryDark} />
              <Text style={styles.infoText}>
                Sold by: {product.vendorName || product.storeName || 'Paw Street Verified Store'}
              </Text>
            </View>
            {isPetSale && (
              <>
                {!!product.petType && (
                  <View style={styles.infoRow}>
                    <Ionicons name="paw" size={18} color={colors.primaryDark} />
                    <Text style={styles.infoText}>Pet Type: {product.petType}</Text>
                  </View>
                )}
                {!!product.breed && (
                  <View style={styles.infoRow}>
                    <Ionicons name="ribbon" size={18} color={colors.primaryDark} />
                    <Text style={styles.infoText}>Breed: {product.breed}</Text>
                  </View>
                )}
                {(product.age || product.ageYears) ? (
                  <View style={styles.infoRow}>
                    <Ionicons name="calendar" size={18} color={colors.primaryDark} />
                    <Text style={styles.infoText}>Age: {product.age || product.ageYears} years</Text>
                  </View>
                ) : null}
              </>
            )}
          </View>

          {/* Description */}
          {hasVariants && (
            <View style={{ marginBottom: 16 }}>
              <Text style={styles.sectionHeading}>Select Pack Size / Quantity</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                {product.variants.map((v, idx) => {
                  const active = selectedVariant?.label === v.label;
                  const varOos = v.stock !== undefined && Number(v.stock) <= 0;
                  return (
                    <TouchableOpacity
                      key={`${v.label}-${idx}`}
                      onPress={() => setSelectedVariant(v)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderRadius: 12,
                        borderWidth: 1.5,
                        borderColor: varOos ? '#FECACA' : active ? '#F59E0B' : '#E2E8F0',
                        backgroundColor: varOos ? '#FEF2F2' : active ? '#FFFBEB' : '#FFFFFF',
                        opacity: varOos ? 0.75 : 1,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A' }}>{v.label}</Text>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: varOos ? '#DC2626' : '#D97706', marginTop: 2 }}>
                        {varOos
                          ? `₹${v.price} • Out of Stock`
                          : v.mrp && Number(v.mrp) > Number(v.price)
                            ? `₹${v.price} (${Math.round(((Number(v.mrp) - Number(v.price)) / Number(v.mrp)) * 100)}% OFF)`
                            : `₹${v.price}`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {!!product.description && (
            <>
              <Text style={styles.sectionHeading}>About this item</Text>
              <View style={{ gap: 6 }}>
                {String(product.description).split(/\r?\n/).map((rawLine, idx) => {
                  const line = rawLine.trim();
                  if (!line) return <View key={idx} style={{ height: 4 }} />;
                  const numMatch = /^(\d+[.)])\s+(.+)$/.exec(line);
                  if (numMatch) {
                    return (
                      <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                        <Text style={[styles.description, { fontWeight: '800', color: '#0F172A', minWidth: 20 }]}>
                          {numMatch[1]}
                        </Text>
                        <Text style={[styles.description, { flex: 1 }]}>{numMatch[2]}</Text>
                      </View>
                    );
                  }
                  const bulletMatch = /^[•●▪◦\-*]\s*(.+)$/.exec(line);
                  if (bulletMatch) {
                    return (
                      <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                        <Text style={[styles.description, { fontWeight: '900', color: '#D97706' }]}>•</Text>
                        <Text style={[styles.description, { flex: 1 }]}>{bulletMatch[1]}</Text>
                      </View>
                    );
                  }
                  return <Text key={idx} style={styles.description}>{line}</Text>;
                })}
              </View>
            </>
          )}

          {/* Nutrition / Highlights */}
          {product.nutrition && (
            <>
              <Text style={styles.sectionHeading}>Key Ingredients & Nutrition</Text>
              <View style={styles.nutritionBox}>
                {product.nutrition.map((item, index) => (
                  <View key={index} style={styles.nutritionItem}>
                    <Ionicons name="checkmark-circle" size={14} color={colors.accent} />
                    <Text style={styles.nutritionText}>{item}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* Sticky Bottom Bar */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={styles.qtySelector}>
          <TouchableOpacity
            style={styles.qtyBtn}
            onPress={() => {
              if (qtyInCart > 0) updateQuantity(activeCartId, -1);
            }}
          >
            <Ionicons name="remove" size={16} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.qtyValue}>{qtyInCart}</Text>
          <TouchableOpacity
            style={styles.qtyBtn}
            disabled={isOutOfStock}
            onPress={() => {
              if (isOutOfStock) return;
              if (selectedVariant) {
                addToCart(
                  {
                    ...product,
                    id: `${product.id}__${selectedVariant.label}`,
                    name: `${product.name} (${selectedVariant.label})`,
                    price: Number(selectedVariant.price),
                    mrp: Number(selectedVariant.mrp) || Number(selectedVariant.price),
                    weight: selectedVariant.label,
                  },
                  1
                );
              } else {
                addToCart(product, 1);
              }
            }}
          >
            <Ionicons name="add" size={16} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[
            styles.addToCartButton,
            qtyInCart > 0 && !isOutOfStock && { backgroundColor: '#16A34A' },
            isOutOfStock && { backgroundColor: '#94A3B8' }
          ]}
          disabled={isOutOfStock}
          onPress={() => {
            if (isOutOfStock) return;
            if (qtyInCart > 0) {
              navigation.navigate('Checkout');
              return;
            }
            if (selectedVariant) {
              addToCart(
                {
                  ...product,
                  id: `${product.id}__${selectedVariant.label}`,
                  name: `${product.name} (${selectedVariant.label})`,
                  price: Number(selectedVariant.price),
                  mrp: Number(selectedVariant.mrp) || Number(selectedVariant.price),
                  weight: selectedVariant.label,
                },
                1
              );
            } else {
              addToCart(product, 1);
            }
          }}
        >
          <Ionicons name={qtyInCart > 0 && !isOutOfStock ? 'arrow-forward-circle' : 'bag-add'} size={18} color="#FFF" />
          <Text style={styles.addToCartText} numberOfLines={1}>
            {isOutOfStock
              ? 'Out of Stock'
              : qtyInCart > 0
                ? `Proceed to Checkout • ₹${activePrice * qtyInCart}`
                : `Add to Cart • ₹${activePrice}`}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: 120,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    elevation: 10,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  productImage: {
    width: '100%',
    height: 300,
    backgroundColor: '#FFFFFF',
    resizeMode: 'contain',
  },
  detailsCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -24,
    padding: 20,
  },
  brand: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primaryDark,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.textPrimary,
    lineHeight: 26,
    marginBottom: 8,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  stars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingVal: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  reviewsText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  stockBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginLeft: 'auto',
  },
  stockText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803D',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  price: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
  },
  oldPrice: {
    fontSize: 14,
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  discountBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  discountText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: 14,
  },
  infoBox: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 8,
    marginBottom: 6,
  },
  description: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    marginBottom: 12,
  },
  nutritionBox: {
    backgroundColor: colors.surfaceSecondary,
    padding: 12,
    borderRadius: 12,
    gap: 8,
  },
  nutritionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nutritionText: {
    fontSize: 12,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  qtySelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 8,
  },
  qtyBtn: {
    padding: 4,
  },
  qtyValue: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
    minWidth: 16,
    textAlign: 'center',
  },
  addToCartButton: {
    flex: 1,
    backgroundColor: colors.primaryDark,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  addToCartText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 1,
  },
});

