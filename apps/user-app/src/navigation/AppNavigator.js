import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';

// Screens
import SplashScreen from '../screens/SplashScreen';
import AuthScreen from '../screens/AuthScreen';
import HomeScreen from '../screens/HomeScreen';
import CatalogScreen from '../screens/CatalogScreen';
import ProductDetailScreen from '../screens/ProductDetailScreen';
import ServicesScreen from '../screens/ServicesScreen';
import MyOrdersScreen from '../screens/MyOrdersScreen';
import CartScreen from '../screens/CartScreen';
import CheckoutScreen from '../screens/CheckoutScreen';
import OrderSuccessScreen from '../screens/OrderSuccessScreen';
import OrderTrackingScreen from '../screens/OrderTrackingScreen';
import CancelOrderScreen from '../screens/CancelOrderScreen';
import AccountScreen from '../screens/AccountScreen';
import ChatBotScreen from '../screens/ChatBotScreen';
import MobilePetVanStoresScreen from '../screens/MobilePetVanStoresScreen';
import VendorPetVanDetailScreen from '../screens/VendorPetVanDetailScreen';
import LostPetScreen from '../screens/LostPetScreen';
import ServiceDetailScreen from '../screens/ServiceDetailScreen';
import ServiceCategoryScreen from '../screens/ServiceCategoryScreen';
import LegalScreen from '../screens/LegalScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import WalletScreen from '../screens/WalletScreen';
import RefundOrdersScreen from '../screens/RefundOrdersScreen';
import WishlistScreen from '../screens/WishlistScreen';
import ShopByBreedScreen from '../screens/ShopByBreedScreen';
import BreedProductsScreen from '../screens/BreedProductsScreen';
import FloatingNotificationBell from '../components/FloatingNotificationBell';
import HeaderGradient from '../components/HeaderGradient';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
export const userNavRef = createNavigationContainerRef();

function CustomBottomTabBar({ state, descriptors, navigation }) {
  const { totalItemCount } = useCart();
  const { wishlistCount } = useWishlist();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const bottomPadding = Math.max(insets.bottom, isWeb ? 8 : (Platform.OS === 'android' ? 16 : 10)) + (insets.bottom > 0 ? 4 : 8);

  return (
    <View style={styles.customTabBarContainer}>
      <View style={[styles.customTabBar, { paddingBottom: bottomPadding }]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = options.tabBarLabel !== undefined
            ? options.tabBarLabel
            : options.title !== undefined
            ? options.title
            : route.name;

          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          let iconName;
          if (route.name === 'HomeTab') iconName = isFocused ? 'paw' : 'paw-outline';
          else if (route.name === 'CatalogTab') iconName = isFocused ? 'grid' : 'grid-outline';
          else if (route.name === 'ServicesTab') iconName = isFocused ? 'cut' : 'cut-outline';
          else if (route.name === 'WishlistTab') iconName = isFocused ? 'heart' : 'heart-outline';
          else if (route.name === 'OrdersTab') iconName = isFocused ? 'receipt' : 'receipt-outline';
          else if (route.name === 'CartTab') iconName = isFocused ? 'bag-handle' : 'bag-handle-outline';
          else if (route.name === 'AccountTab') iconName = isFocused ? 'person' : 'person-outline';

          const color = isFocused ? colors.tabBarActive : colors.tabBarInactive;

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              onPress={onPress}
              style={styles.customTabItem}
              activeOpacity={0.7}
            >
              <View style={styles.tabIconWrapper}>
                <Ionicons name={iconName} size={22} color={color} />
                {route.name === 'CartTab' && totalItemCount > 0 && (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{totalItemCount}</Text>
                  </View>
                )}
                {route.name === 'WishlistTab' && wishlistCount > 0 && (
                  <View style={[styles.tabBadge, { backgroundColor: '#F43F5E' }]}>
                    <Text style={styles.tabBadgeText}>{wishlistCount}</Text>
                  </View>
                )}
              </View>
              <Text
                style={[
                  styles.customTabLabel,
                  { color, fontWeight: isFocused ? '800' : '600' }
                ]}
                numberOfLines={1}
              >
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function MainTabNavigator({ navigation }) {
  const [activeTab, setActiveTab] = useState('HomeTab');

  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
        tabBar={(props) => <CustomBottomTabBar {...props} />}
        screenOptions={{ headerShown: false }}
        backBehavior="history"
        screenListeners={{
          state: (e) => {
            const st = e?.data?.state;
            const current = st?.routes?.[st.index]?.name;
            if (current) setActiveTab(current);
          },
        }}
      >
        <Tab.Screen name="HomeTab" component={HomeScreen} options={{ tabBarLabel: 'Home' }} />
        <Tab.Screen name="CatalogTab" component={CatalogScreen} options={{ tabBarLabel: 'Shop' }} />
        <Tab.Screen name="ServicesTab" component={ServicesScreen} options={{ tabBarLabel: 'Services' }} />
        <Tab.Screen name="WishlistTab" component={WishlistScreen} options={{ tabBarLabel: 'Wishlist' }} />
        <Tab.Screen name="OrdersTab" component={MyOrdersScreen} options={{ tabBarLabel: 'My Orders' }} />
        <Tab.Screen name="CartTab" component={CartScreen} options={{ tabBarLabel: 'Cart' }} />
        <Tab.Screen name="AccountTab" component={AccountScreen} options={{ tabBarLabel: 'Profile' }} />
      </Tab.Navigator>
      <FloatingNotificationBell
        visible={activeTab === 'HomeTab'}
        onOpenNotifications={() => navigation.navigate('Notifications')}
      />
    </View>
  );
}

export default function AppNavigator() {
  const { isLoggedIn, loading } = useAuth();
  const [navReady, setNavReady] = useState(false);
  const pendingOpenNotificationsRef = useRef(false);

  const flushPendingNotifNavigation = useCallback(() => {
    if (!pendingOpenNotificationsRef.current || !navReady || loading || !isLoggedIn || !userNavRef.isReady()) {
      return;
    }
    const routeName = userNavRef.getCurrentRoute()?.name;
    if (!routeName || routeName === 'Splash' || routeName === 'Auth') {
      return;
    }
    pendingOpenNotificationsRef.current = false;
    if (routeName !== 'Notifications') {
      userNavRef.navigate('Notifications');
    }
  }, [navReady, loading, isLoggedIn]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    Notifications.getLastNotificationResponseAsync()
      .then((res) => {
        if (res) {
          pendingOpenNotificationsRef.current = true;
          flushPendingNotifNavigation();
        }
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      pendingOpenNotificationsRef.current = true;
      flushPendingNotifNavigation();
    });

    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [flushPendingNotifNavigation]);

  useEffect(() => {
    flushPendingNotifNavigation();
  }, [flushPendingNotifNavigation]);

  return (
    <NavigationContainer
      ref={userNavRef}
      onReady={() => {
        setNavReady(true);
        flushPendingNotifNavigation();
      }}
      onStateChange={flushPendingNotifNavigation}
    >
      <Stack.Navigator initialRouteName="Splash" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Auth" component={AuthScreen} />
        <Stack.Screen name="MainTabs" component={MainTabNavigator} />
        <Stack.Screen
          name="ProductDetail"
          component={ProductDetailScreen}
          options={{ presentation: 'card' }}
        />
        <Stack.Screen
          name="Checkout"
          component={CheckoutScreen}
          options={{
            headerShown: true,
            title: 'Order Checkout',
            headerBackground: () => <HeaderGradient fill />,
            headerStyle: { backgroundColor: 'transparent' },
            headerTintColor: colors.headerText,
            headerTitleStyle: { fontWeight: '900', color: colors.headerText },
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen name="OrderSuccess" component={OrderSuccessScreen} />
        <Stack.Screen
          name="OrderTracking"
          component={OrderTrackingScreen}
          options={{
            headerShown: true,
            title: 'Live Order Tracker',
            headerBackground: () => <HeaderGradient fill />,
            headerStyle: { backgroundColor: 'transparent' },
            headerTintColor: colors.headerText,
            headerTitleStyle: { fontWeight: '900', color: colors.headerText },
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="CancelOrder"
          component={CancelOrderScreen}
          options={{
            headerShown: true,
            title: 'Cancel & Refund Order',
            headerBackground: () => <HeaderGradient fill />,
            headerStyle: { backgroundColor: 'transparent' },
            headerTintColor: colors.headerText,
            headerTitleStyle: { fontWeight: '900', color: colors.headerText },
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen name="ChatBot" component={ChatBotScreen} />
        <Stack.Screen name="MobilePetVanStores" component={MobilePetVanStoresScreen} />
        <Stack.Screen name="VendorPetVanDetail" component={VendorPetVanDetailScreen} />
        <Stack.Screen name="LostPet" component={LostPetScreen} />
        <Stack.Screen name="ServiceDetail" component={ServiceDetailScreen} />
        <Stack.Screen name="ServiceCategory" component={ServiceCategoryScreen} />
        <Stack.Screen name="Legal" component={LegalScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="Wallet" component={WalletScreen} />
        <Stack.Screen name="RefundOrders" component={RefundOrdersScreen} />
        <Stack.Screen name="ShopByBreed" component={ShopByBreedScreen} />
        <Stack.Screen name="BreedProducts" component={BreedProductsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  customTabBarContainer: {
    backgroundColor: colors.tabBarBg,
    borderTopWidth: 1,
    borderTopColor: colors.tabBarBorder,
  },
  customTabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 8,
    paddingBottom: 8,
  },
  customTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  tabIconWrapper: {
    position: 'relative',
    marginBottom: 4,
  },
  customTabLabel: {
    fontSize: 9,
    lineHeight: 13,
    textAlign: 'center',
  },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: colors.primaryDark,
    borderWidth: 1.5,
    borderColor: colors.tabBarBg,
    borderRadius: 9,
    minWidth: 17,
    height: 17,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  tabBadgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
  },
});

