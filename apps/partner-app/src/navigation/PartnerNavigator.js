import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, StatusBar as RNStatusBar } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePartnerAuth } from '../context/PartnerAuthContext';
import { colors } from '../theme/colors';

let Notifications = null;
try {
  Notifications = require('expo-notifications');
} catch (_) {}

// Screens
import SplashScreen from '../screens/SplashScreen';
import PartnerWelcomeScreen from '../screens/auth/PartnerWelcomeScreen';
import VendorAuthScreen from '../screens/auth/VendorAuthScreen';
import DeliveryAuthScreen from '../screens/auth/DeliveryAuthScreen';
import VendorDashboardScreen from '../screens/vendor/VendorDashboardScreen';
import VendorOrdersScreen from '../screens/vendor/VendorOrdersScreen';
import VendorProductsScreen from '../screens/vendor/VendorProductsScreen';
import VendorEarningsScreen from '../screens/vendor/VendorEarningsScreen';
import VendorProfileScreen from '../screens/vendor/VendorProfileScreen';
import VendorLegalScreen from '../screens/vendor/VendorLegalScreen';
import VendorDeliveryFleetScreen from '../screens/vendor/VendorDeliveryFleetScreen';
import AssignDeliveryFleetScreen from '../screens/vendor/AssignDeliveryFleetScreen';
import VendorAddProductScreen from '../screens/vendor/VendorAddProductScreen';
import VendorPetVanScreen from '../screens/vendor/VendorPetVanScreen';
import PetSaleSubscriptionScreen from '../screens/vendor/PetSaleSubscriptionScreen';
import VendorSubscriptionsScreen from '../screens/vendor/VendorSubscriptionsScreen';

import DeliveryDashboardScreen from '../screens/delivery/DeliveryDashboardScreen';
import ActiveDeliveryScreen from '../screens/delivery/ActiveDeliveryScreen';
import DeliveryHistoryScreen from '../screens/delivery/DeliveryHistoryScreen';
import DeliveryWalletScreen from '../screens/delivery/DeliveryWalletScreen';
import DeliveryProfileScreen from '../screens/delivery/DeliveryProfileScreen';
import PartnerNotificationsScreen from '../screens/PartnerNotificationsScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
export const partnerNavRef = createNavigationContainerRef();

function CustomPartnerTabBar({ state, descriptors, navigation, activeThemeColor }) {
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const bottomPadding = Math.max(insets.bottom, isWeb ? 8 : (Platform.OS === 'android' ? 16 : 10)) + (insets.bottom > 0 ? 4 : 8);

  return (
    <View style={styles.tabContainer}>
      <View style={[styles.tabBar, { paddingBottom: bottomPadding }]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = options.tabBarLabel !== undefined ? options.tabBarLabel : route.name;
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
          if (route.name === 'VendorHomeTab' || route.name === 'DutyTab') iconName = isFocused ? 'grid' : 'grid-outline';
          else if (route.name === 'OrdersTab') iconName = isFocused ? 'receipt' : 'receipt-outline';
          else if (route.name === 'ProductsTab') iconName = isFocused ? 'cube' : 'cube-outline';
          else if (route.name === 'ActiveDeliveryTab') iconName = isFocused ? 'bicycle' : 'bicycle-outline';
          else if (route.name === 'HistoryTab') iconName = isFocused ? 'time' : 'time-outline';
          else if (route.name === 'EarningsTab' || route.name === 'WalletTab') iconName = isFocused ? 'wallet' : 'wallet-outline';
          else if (route.name === 'VendorProfileTab' || route.name === 'RiderProfileTab') iconName = isFocused ? 'person' : 'person-outline';

          const color = isFocused ? activeThemeColor : colors.tabBarInactive;

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              onPress={onPress}
              style={styles.tabItem}
              activeOpacity={0.7}
            >
              <Ionicons name={iconName} size={20} color={color} style={{ marginBottom: 3 }} />
              <Text style={[styles.tabLabel, { color, fontWeight: isFocused ? '800' : '600' }]} numberOfLines={1}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function VendorTabNavigator() {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? 0 : Math.max(insets.top, Platform.OS === 'android' ? ((RNStatusBar.currentHeight || 28) + 6) : 0);

  return (
    <Tab.Navigator
      tabBar={(props) => <CustomPartnerTabBar {...props} activeThemeColor={colors.tabBarActive} />}
      screenOptions={{ headerShown: false }}
      sceneContainerStyle={{ backgroundColor: '#FFFFFF' }}
      backBehavior="history"
    >
      <Tab.Screen name="VendorHomeTab" component={VendorDashboardScreen} options={{ tabBarLabel: 'Dashboard' }} />
      <Tab.Screen name="OrdersTab" component={VendorOrdersScreen} options={{ tabBarLabel: 'Orders' }} />
      <Tab.Screen name="ProductsTab" component={VendorProductsScreen} options={{ tabBarLabel: 'Catalog' }} />
      <Tab.Screen name="EarningsTab" component={VendorEarningsScreen} options={{ tabBarLabel: 'Payouts' }} />
      <Tab.Screen name="VendorProfileTab" component={VendorProfileScreen} options={{ tabBarLabel: 'Store' }} />
    </Tab.Navigator>
  );
}

function DeliveryTabNavigator() {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? 0 : Math.max(insets.top, Platform.OS === 'android' ? ((RNStatusBar.currentHeight || 28) + 6) : 0);

  return (
    <Tab.Navigator
      tabBar={(props) => <CustomPartnerTabBar {...props} activeThemeColor={colors.tabBarActiveDelivery} />}
      screenOptions={{ headerShown: false }}
      sceneContainerStyle={{ backgroundColor: '#FFFFFF' }}
      backBehavior="history"
    >
      <Tab.Screen name="DutyTab" component={DeliveryDashboardScreen} options={{ tabBarLabel: 'Assigned Deliveries' }} />
      <Tab.Screen name="HistoryTab" component={DeliveryHistoryScreen} options={{ tabBarLabel: 'Delivered Orders' }} />
      <Tab.Screen name="RiderProfileTab" component={DeliveryProfileScreen} options={{ tabBarLabel: 'Profile' }} />
    </Tab.Navigator>
  );
}

function MainRoleTabs() {
  const { partnerRole } = usePartnerAuth();
  return partnerRole === 'vendor' ? <VendorTabNavigator /> : <DeliveryTabNavigator />;
}

export default function PartnerNavigator() {
  const { isLoggedIn, loading } = usePartnerAuth();
  const [navReady, setNavReady] = useState(false);
  const pendingOpenNotificationsRef = useRef(false);

  const flushPendingNotifNavigation = useCallback(() => {
    if (!pendingOpenNotificationsRef.current || !navReady || loading || !isLoggedIn || !partnerNavRef.isReady()) {
      return;
    }
    const routeName = partnerNavRef.getCurrentRoute()?.name;
    if (!routeName || ['Splash', 'PartnerWelcome', 'VendorAuth', 'DeliveryAuth'].includes(routeName)) {
      return;
    }
    pendingOpenNotificationsRef.current = false;
    if (routeName !== 'PartnerNotifications') {
      partnerNavRef.navigate('PartnerNotifications');
    }
  }, [navReady, loading, isLoggedIn]);

  useEffect(() => {
    if (Platform.OS === 'web' || !Notifications) return;

    if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
      Notifications.getLastNotificationResponseAsync()
        .then((res) => {
          if (res) {
            pendingOpenNotificationsRef.current = true;
            flushPendingNotifNavigation();
          }
        })
        .catch(() => {});
    }

    let sub = null;
    if (typeof Notifications.addNotificationResponseReceivedListener === 'function') {
      try {
        sub = Notifications.addNotificationResponseReceivedListener(() => {
          pendingOpenNotificationsRef.current = true;
          flushPendingNotifNavigation();
        });
      } catch (_) {}
    }

    return () => {
      if (sub && typeof sub.remove === 'function') sub.remove();
    };
  }, [flushPendingNotifNavigation]);

  useEffect(() => {
    flushPendingNotifNavigation();
  }, [flushPendingNotifNavigation]);

  return (
    <NavigationContainer
      ref={partnerNavRef}
      onReady={() => {
        setNavReady(true);
        flushPendingNotifNavigation();
      }}
      onStateChange={flushPendingNotifNavigation}
    >
      <Stack.Navigator initialRouteName="Splash" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="PartnerWelcome" component={PartnerWelcomeScreen} />
        <Stack.Screen name="VendorAuth" component={VendorAuthScreen} />
        <Stack.Screen name="DeliveryAuth" component={DeliveryAuthScreen} />
        <Stack.Screen name="MainTabs" component={MainRoleTabs} />
        <Stack.Screen name="VendorLegal" component={VendorLegalScreen} />
        <Stack.Screen name="VendorDeliveryFleet" component={VendorDeliveryFleetScreen} />
        <Stack.Screen name="AssignDeliveryFleet" component={AssignDeliveryFleetScreen} />
        <Stack.Screen name="VendorAddProduct" component={VendorAddProductScreen} />
        <Stack.Screen name="VendorPetVan" component={VendorPetVanScreen} />
        <Stack.Screen name="PetSaleSubscription" component={PetSaleSubscriptionScreen} />
        <Stack.Screen name="VendorSubscriptions" component={VendorSubscriptionsScreen} />
        <Stack.Screen name="ActiveDelivery" component={ActiveDeliveryScreen} />
        <Stack.Screen name="DeliveryWallet" component={DeliveryWalletScreen} />
        <Stack.Screen name="PartnerNotifications" component={PartnerNotificationsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  tabContainer: {
    backgroundColor: colors.tabBarBg,
    borderTopWidth: 1,
    borderTopColor: colors.tabBarBorder,
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 8,
    paddingBottom: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  tabLabel: {
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
  },
});

