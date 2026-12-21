import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, Image, ScrollView, TouchableOpacity, Platform, Linking, Alert, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '../context/CartContext';
import { colors } from '../theme/colors';
import SafeScreen from '../components/SafeScreen';
import AnimatedAddButton from '../components/AnimatedAddButton';
import { formatDistanceLabel } from '../services/geocoding';

export default function ProductDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { product } = route.params;
  const { cartItems, addToCart, updateQuantity, totalItemCount, lastAddedAt } = useCart();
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
  const screenWidth = Dimensions.get('window').width;
  const [activeImgIdx, setActiveImgIdx] = useState(0);

  const galleryImages = useMemo(() => {
    const raw = [];
    if (Array.isArray(product?.images)) {
      product.images.forEach((u) => {
        if (typeof u === 'string' && u.trim()) raw.push(u.trim());
      });
    }
    if (typeof product?.image === 'string' && product.image.trim() && !raw.includes(product.image.trim())) {
      raw.unshift(product.image.trim());
    }
    if (typeof product?.primaryImage === 'string' && product.primaryImage.trim() && !raw.includes(product.primaryImage.trim())) {
      raw.unshift(product.primaryImage.trim());
    }
    return raw.length > 0 ? raw : [];
  }, [product?.images, product?.image, product?.primaryImage]);

  const sellerPhone = String(
    product?.consultationContact?.phone ||
    product?.vendor?.phone ||
    product?.vendorPhone ||
    product?.storePhone ||
    ''
  ).trim();
  const sellerName = String(
    product?.consultationContact?.name ||
    product?.vendorName ||
    product?.storeName ||
    product?.vendor?.storeName ||
    'PAWS NEAR Verified Seller'
  ).trim();

  const petLocation = useMemo(() => {
    const sl = product?.serviceLocation;
    if (sl && (sl.address || sl.mapLink || (Number(sl.lat) && Number(sl.lng)))) return sl;
    const vl = product?.vendorLocation || product?.vendor?.location || product?.effectiveLocation;
    if (vl && (vl.address || vl.mapLink || (Number(vl.lat) && Number(vl.lng)))) return vl;
    return null;
  }, [product?.serviceLocation, product?.vendorLocation, product?.vendor, product?.effectiveLocation]);

  const petMapUrl = useMemo(() => {
    if (!petLocation) return '';
    if (typeof petLocation.mapLink === 'string' && /^https?:\/\//i.test(petLocation.mapLink.trim())) {
      return petLocation.mapLink.trim();
    }
    const lat = Number(petLocation.lat);
    const lng = Number(petLocation.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
      return `https://www.google.com/maps?q=${lat},${lng}`;
    }
    const addr = [petLocation.address, petLocation.city].filter(Boolean).join(', ');
    if (addr) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;
    }
    return '';
  }, [petLocation]);

  const handleCallSeller = () => {
    const cleanPhone = sellerPhone.replace(/[^+\d]/g, '');
    if (!cleanPhone) {
      Alert.alert('Phone Unavailable', 'Seller phone number has not been added yet.');
      return;
    }
    Linking.openURL(`tel:${cleanPhone}`).catch(() => {
      Alert.alert('Call Error', 'Could not open the phone dialer on this device.');
    });
  };

  const handleOpenPetMap = () => {
    if (!petMapUrl) {
      Alert.alert('Location Unavailable', 'Store location map is not available for this pet yet.');
      return;
    }
    Linking.openURL(petMapUrl).catch(() => {
      Alert.alert('Map Error', 'Could not open Google Maps on this device.');
    });
  };

  return (
    <SafeScreen backgroundColor={colors.background}>
      <View style={styles.container}>
      {/* Floating Top Header Buttons */}
      <View style={styles.header} pointerEvents="box-none">
        <TouchableOpacity style={styles.circleBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        {!isPetSale ? (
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
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Product / Pet Image Gallery (Scrollable, Uncropped) */}
        <View style={{ width: '100%', height: 320, backgroundColor: '#F8FAFC', position: 'relative' }}>
          {galleryImages.length > 1 ? (
            <>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / screenWidth);
                  setActiveImgIdx(idx);
                }}
              >
                {galleryImages.map((imgUri, idx) => (
                  <View key={`gallery-${idx}`} style={{ width: screenWidth, height: 320, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFC' }}>
                    <Image
                      source={{ uri: imgUri }}
                      style={{ width: '100%', height: '100%' }}
                      resizeMode="contain"
                    />
                  </View>
                ))}
              </ScrollView>
              <View style={styles.imgCounterPill}>
                <Text style={styles.imgCounterText}>
                  {activeImgIdx + 1} / {galleryImages.length}
                </Text>
              </View>
              <View style={styles.dotsRow}>
                {galleryImages.map((_, idx) => (
                  <View
                    key={`dot-${idx}`}
                    style={[styles.dot, idx === activeImgIdx && styles.dotActive]}
                  />
                ))}
              </View>
            </>
          ) : galleryImages.length === 1 ? (
            <Image source={{ uri: galleryImages[0] }} style={styles.productImage} />
          ) : (
            <View style={[styles.productImage, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFBEB' }]}>
              <Ionicons name={isPetSale ? 'paw' : 'cube-outline'} size={52} color="#F59E0B" />
            </View>
          )}
        </View>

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
                {Number.isFinite(product._distanceKm) && product._distanceKm < 200 && (
                  <View style={styles.infoRow}>
                    <Ionicons name="navigate" size={18} color={colors.primaryDark} />
                    <Text style={styles.infoText}>Distance: {formatDistanceLabel(product._distanceKm)} away</Text>
                  </View>
                )}
              </>
            )}
          </View>

          {/* Direct Contact Seller & Location Cards (Pets for Sale — no online payment) */}
          {isPetSale && (
            <View style={{ gap: 10, marginBottom: 16 }}>
              <View style={styles.petContactCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                  <View style={styles.petIconCircle}>
                    <Ionicons name="call" size={18} color="#16A34A" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.petCardLabel}>Seller Contact</Text>
                    <Text style={styles.petCardValue} numberOfLines={1}>{sellerName}</Text>
                    {!!sellerPhone && (
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#475569', marginTop: 1 }}>
                        {sellerPhone}
                      </Text>
                    )}
                  </View>
                </View>
                <TouchableOpacity
                  onPress={handleCallSeller}
                  activeOpacity={0.85}
                  style={styles.petCallBtn}
                >
                  <Ionicons name="call" size={14} color="#FFFFFF" />
                  <Text style={styles.petCallBtnText}>Call</Text>
                </TouchableOpacity>
              </View>

              {petLocation && (
                <View style={styles.petLocCard}>
                  {!!petLocation.storeImage && (
                    <Image
                      source={{ uri: petLocation.storeImage }}
                      style={{ width: '100%', height: 140, borderRadius: 10, marginBottom: 10, backgroundColor: '#F1F5F9' }}
                      resizeMode="cover"
                    />
                  )}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.petCardLabel}>📍 Store / Pickup Location</Text>
                      <Text style={styles.petCardValue} numberOfLines={2}>
                        {[petLocation.address, petLocation.city].filter(Boolean).join(', ') || 'Tap View Map to navigate'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={handleOpenPetMap}
                      activeOpacity={0.85}
                      style={styles.petMapBtn}
                    >
                      <Ionicons name="map-outline" size={14} color="#15803D" />
                      <Text style={styles.petMapBtnText}>View Map</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 10 }}>
                <Ionicons name="information-circle-outline" size={18} color="#B45309" />
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#92400E', flex: 1 }}>
                  No online payment for Pets for Sale. Call the seller directly and visit the store location to inspect &amp; buy.
                </Text>
              </View>
            </View>
          )}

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
      {isPetSale ? (
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
          <TouchableOpacity
            onPress={handleCallSeller}
            activeOpacity={0.85}
            style={[styles.petBottomBtn, { backgroundColor: '#16A34A', flex: 1 }]}
          >
            <Ionicons name="call" size={17} color="#FFFFFF" />
            <Text style={styles.petBottomBtnText}>Call Seller</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleOpenPetMap}
            activeOpacity={0.85}
            style={[styles.petBottomBtn, { backgroundColor: '#0F172A', flex: 1 }]}
          >
            <Ionicons name="map-outline" size={17} color="#FBBF24" />
            <Text style={[styles.petBottomBtnText, { color: '#FBBF24' }]}>View Map</Text>
          </TouchableOpacity>
        </View>
      ) : (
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

        <AnimatedAddButton
          variant="cta"
          disabled={isOutOfStock}
          isAdded={qtyInCart > 0}
          actionTrigger={lastAddedAt}
          label={
            isOutOfStock
              ? 'Out of Stock'
              : qtyInCart > 0
                ? `Proceed to Checkout • ₹${activePrice * qtyInCart}`
                : `Add to Cart • ₹${activePrice}`
          }
          addedLabel={`Added ✓ • ₹${activePrice}`}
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
        />
      </View>
      )}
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
    height: 320,
    backgroundColor: '#F8FAFC',
    resizeMode: 'contain',
  },
  imgCounterPill: {
    position: 'absolute',
    right: 14,
    bottom: 36,
    backgroundColor: 'rgba(15,23,42,0.72)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  imgCounterText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  dotsRow: {
    position: 'absolute',
    bottom: 36,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(15,23,42,0.22)',
  },
  dotActive: {
    width: 18,
    backgroundColor: '#F59E0B',
  },
  petContactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    padding: 12,
  },
  petIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  petCardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
    marginBottom: 1,
  },
  petCardValue: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  petCallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#16A34A',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  petCallBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  petLocCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
  },
  petMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  petMapBtnText: {
    color: '#15803D',
    fontSize: 12,
    fontWeight: '800',
  },
  petBottomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 14,
    borderRadius: 14,
  },
  petBottomBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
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

