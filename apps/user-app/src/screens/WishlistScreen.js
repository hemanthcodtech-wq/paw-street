import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SafeScreen from '../components/SafeScreen';
import HeaderGradient from '../components/HeaderGradient';
import AnimatedAddButton from '../components/AnimatedAddButton';
import { useWishlist } from '../context/WishlistContext';
import { useCart } from '../context/CartContext';
import { colors } from '../theme/colors';

export default function WishlistScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { wishlistItems, removeFromWishlist } = useWishlist();
  const { addToCart } = useCart();

  const handleAddToCart = (item) => {
    const isPetSale = String(item?.category || '').toLowerCase().includes('pet');
    if (isPetSale && String(item?.category || '').toLowerCase().includes('sale')) {
      navigation.navigate('ProductDetail', { product: item });
      return;
    }
    const variants = Array.isArray(item.variants) ? item.variants : [];
    if (variants.length > 0) {
      navigation.navigate('ProductDetail', { product: item });
      return;
    }
    addToCart({
      id: item.id,
      name: item.name,
      brand: item.brand,
      price: item.price,
      mrp: item.mrp || item.price,
      image: item.image,
      weight: item.weight || '',
      storeName: item.storeName || '',
      vendorId: item.vendorId || '',
      quantity: 1,
    });
  };

  return (
    <SafeScreen backgroundColor={colors.background} rawTop>
      <HeaderGradient style={styles.topHeaderBand}>
        <Text style={styles.topHeaderTitle}>My Wishlist</Text>
        <Text style={styles.topHeaderSubtitle}>
          {wishlistItems.length > 0
            ? `${wishlistItems.length} saved item${wishlistItems.length === 1 ? '' : 's'} — stays until you remove`
            : 'Save your favorite pet products here'}
        </Text>
      </HeaderGradient>

      {wishlistItems.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="heart-outline" size={40} color="#F43F5E" />
          </View>
          <Text style={styles.emptyTitle}>Your Wishlist is Empty</Text>
          <Text style={styles.emptySub}>
            Tap the heart icon on any product in the Shop page to save it here. It will stay until you remove it!
          </Text>
          <TouchableOpacity
            style={styles.browseBtn}
            onPress={() => navigation.navigate('CatalogTab')}
            activeOpacity={0.85}
          >
            <Ionicons name="grid-outline" size={16} color="#0F172A" />
            <Text style={styles.browseBtnText}>Explore Shop</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={wishlistItems}
          keyExtractor={(item, idx) => `${item.id || idx}`}
          numColumns={2}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 12,
            paddingBottom: 110 + insets.bottom,
          }}
          columnWrapperStyle={{ justifyContent: 'space-between', marginBottom: 12 }}
          renderItem={({ item }) => {
            const discountPct =
              item.mrp && Number(item.mrp) > Number(item.price)
                ? Math.round(((Number(item.mrp) - Number(item.price)) / Number(item.mrp)) * 100)
                : 0;
            const isPetSale = String(item?.category || '').toLowerCase().includes('pets for sale');
            return (
              <TouchableOpacity
                style={styles.card}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('ProductDetail', { product: item })}
              >
                <View style={styles.cardImgBox}>
                  {discountPct > 0 && (
                    <View style={styles.offerBadge}>
                      <Text style={styles.offerBadgeText}>{discountPct}% OFF</Text>
                    </View>
                  )}
                  <TouchableOpacity
                    style={styles.heartBtn}
                    onPress={() => removeFromWishlist(item.id)}
                    hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="heart" size={18} color="#F43F5E" />
                  </TouchableOpacity>
                  {item.image ? (
                    <Image source={{ uri: item.image }} style={styles.cardImg} />
                  ) : (
                    <Ionicons name="paw-outline" size={28} color="#CBD5E1" />
                  )}
                </View>

                <Text style={styles.cardBrand} numberOfLines={1}>
                  {item.brand || item.storeName || 'PAWS NEAR'}
                </Text>
                <Text style={styles.cardName} numberOfLines={2}>
                  {item.name}
                </Text>

                <View style={styles.priceRow}>
                  <Text style={styles.price}>₹{item.price}</Text>
                  {discountPct > 0 && <Text style={styles.mrp}>₹{item.mrp}</Text>}
                </View>

                {isPetSale ? (
                  <TouchableOpacity
                    style={styles.viewBtn}
                    onPress={() => navigation.navigate('ProductDetail', { product: item })}
                  >
                    <Ionicons name="paw" size={12} color="#FFF" />
                    <Text style={styles.viewBtnText}>View Details</Text>
                  </TouchableOpacity>
                ) : (
                  <AnimatedAddButton
                    variant="full"
                    label="Add to Cart"
                    addedLabel="Added ✓"
                    onPress={() => handleAddToCart(item)}
                  />
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  topHeaderBand: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 16,
  },
  topHeaderTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  topHeaderSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginTop: 2,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 90,
  },
  emptyIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#FFE4E6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  browseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 14,
  },
  browseBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
  },
  card: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardImgBox: {
    width: '100%',
    height: 128,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  cardImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  offerBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#16A34A',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    zIndex: 2,
  },
  offerBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  heartBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  cardBrand: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  cardName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
    minHeight: 33,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    marginBottom: 6,
  },
  price: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  mrp: {
    fontSize: 11,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  viewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingVertical: 9,
    borderRadius: 10,
    marginTop: 4,
  },
  viewBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
});
