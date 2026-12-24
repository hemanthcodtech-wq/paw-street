import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import ProtectedRoute from '../components/common/ProtectedRoute';
import LoadingFallback from '../components/common/LoadingFallback';

// 1. Customer Storefront Pages (Lazy Loaded)
const HomePage = lazy(() => import('../pages/Home/HomePage'));
const ProductsPage = lazy(() => import('../pages/Products/ProductsPage'));
const ShopByBreedPage = lazy(() => import('../pages/Shop/ShopByBreedPage'));
const BreedProductsPage = lazy(() => import('../pages/Shop/BreedProductsPage'));
const ProductDetailPage = lazy(() => import('../pages/ProductDetail/ProductDetailPage'));
const ServicesPage = lazy(() => import('../pages/Services/ServicesPage'));
const MobilePetVanPage = lazy(() => import('../pages/Services/MobilePetVanPage'));
const LostPetPage = lazy(() => import('../pages/LostPet/LostPetPage'));
const StoresPage = lazy(() => import('../pages/Stores/StoresPage'));
const CartPage = lazy(() => import('../pages/Cart/CartPage'));
const CheckoutPage = lazy(() => import('../pages/Checkout/CheckoutPage'));
const OrderSuccessPage = lazy(() => import('../pages/OrderSuccess/OrderSuccessPage'));
const LiveTrackingPage = lazy(() => import('../pages/LiveTracking/LiveTrackingPage'));
const AccountPage = lazy(() => import('../pages/Account/AccountPage'));
const SupportPage = lazy(() => import('../pages/Support/SupportPage'));
const LegalPage = lazy(() => import('../pages/Legal/LegalPage'));
const LoginPage = lazy(() => import('../pages/Auth/LoginPage'));
const RegisterPage = lazy(() => import('../pages/Auth/RegisterPage'));
const AuthBridgePage = lazy(() => import('../pages/Auth/AuthBridgePage'));
const NotFoundPage = lazy(() => import('../pages/NotFound/NotFoundPage'));

// 2. Vendor Module Pages & Layout (Lazy Loaded)
const VendorLayout = lazy(() => import('../components/vendor/VendorLayout'));
const VendorLoginPage = lazy(() => import('../pages/Vendor/VendorLoginPage'));
const VendorOnboardingPage = lazy(() => import('../pages/Vendor/VendorOnboardingPage'));
const VendorDashboardPage = lazy(() => import('../pages/Vendor/VendorDashboardPage'));
const VendorProductsPage = lazy(() => import('../pages/Vendor/VendorProductsPage'));
const VendorOrdersPage = lazy(() => import('../pages/Vendor/VendorOrdersPage'));
const VendorDeliveryTeamPage = lazy(() => import('../pages/Vendor/VendorDeliveryTeamPage'));
const VendorPetVanServicesPage = lazy(() => import('../pages/Vendor/VendorPetVanServicesPage'));
const VendorStoreProfilePage = lazy(() => import('../pages/Vendor/VendorStoreProfilePage'));
const VendorSubscriptionsPage = lazy(() => import('../pages/Vendor/VendorSubscriptionsPage'));
const VendorEarningsPage = lazy(() => import('../pages/Vendor/VendorEarningsPage'));

// 3. Admin Module Pages & Layout (Lazy Loaded)
const AdminLayout = lazy(() => import('../components/admin/AdminLayout'));
const AdminLoginPage = lazy(() => import('../pages/Admin/AdminLoginPage'));
const AdminDashboardPage = lazy(() => import('../pages/Admin/AdminDashboardPage'));
const AdminVendorsPage = lazy(() => import('../pages/Admin/AdminVendorsPage'));
const AdminUsersPage = lazy(() => import('../pages/Admin/AdminUsersPage'));
const AdminProductsPage = lazy(() => import('../pages/Admin/AdminProductsPage'));
const AdminRevenuePage = lazy(() => import('../pages/Admin/AdminRevenuePage'));
const AdminWalletPage = lazy(() => import('../pages/Admin/AdminWalletPage'));
const AdminRefundsPage = lazy(() => import('../pages/Admin/AdminRefundsPage'));
const AdminLegalPage = lazy(() => import('../pages/Admin/AdminLegalPage'));
const AdminPayoutsPage = lazy(() => import('../pages/Admin/AdminPayoutsPage'));
const AdminPlatformOrdersPage = lazy(() => import('../pages/Admin/AdminPlatformOrdersPage'));
const AdminCategoriesPage = lazy(() => import('../pages/Admin/AdminCategoriesPage'));
const AdminOnboardingServicesPage = lazy(() => import('../pages/Admin/AdminOnboardingServicesPage'));
const AdminNotificationRequestsPage = lazy(() => import('../pages/Admin/AdminNotificationRequestsPage'));
const AdminPetVanServicesPage = lazy(() => import('../pages/Admin/AdminPetVanServicesPage'));
const AdminPawBotPage = lazy(() => import('../pages/Admin/AdminPawBotPage'));
const AdminSubscriptionsPage = lazy(() => import('../pages/Admin/AdminSubscriptionsPage'));

// 4. Delivery Module Pages & Layout (Lazy Loaded)
const DeliveryLayout = lazy(() => import('../components/delivery/DeliveryLayout'));
const DeliveryLoginPage = lazy(() => import('../pages/Delivery/DeliveryLoginPage'));
const DeliveryDashboardPage = lazy(() => import('../pages/Delivery/DeliveryDashboardPage'));
const DeliveryHistoryPage = lazy(() => import('../pages/Delivery/DeliveryHistoryPage'));
const DeliveryLiveMapPage = lazy(() => import('../pages/Delivery/DeliveryLiveMapPage'));
const DeliveryCodPage = lazy(() => import('../pages/Delivery/DeliveryCodPage'));
const DeliveryProfilePage = lazy(() => import('../pages/Delivery/DeliveryProfilePage'));

export default function AppRouter() {
  const location = useLocation();

  return (
    <div key={location.pathname} className="page-transition">
      <Suspense fallback={<LoadingFallback />}>
        <Routes location={location}>
          {/* Public Discovery & Storefront */}
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/shop-by-breed" element={<ShopByBreedPage />} />
          <Route path="/breed/:breedName" element={<BreedProductsPage />} />
          <Route path="/category/:categoryId" element={<ProductsPage />} />
          <Route path="/product/:id" element={<ProductDetailPage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/services/:tab" element={<ServicesPage />} />
          <Route path="/mobile-pet-van" element={<MobilePetVanPage />} />
          <Route path="/lost-pet" element={<LostPetPage />} />
          <Route path="/stores" element={<StoresPage />} />
          <Route path="/store/:storeId" element={<StoresPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/terms" element={<LegalPage type="terms" />} />
          <Route path="/privacy" element={<LegalPage type="privacy" />} />
          <Route path="/refund-policy" element={<LegalPage type="refund" />} />
          <Route path="/vendor-terms" element={<LegalPage type="vendor_terms" />} />
          <Route path="/vendor-privacy" element={<LegalPage type="vendor_privacy" />} />

          {/* Public Auth Pages */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/signup" element={<RegisterPage />} />
          <Route path="/auth-bridge" element={<AuthBridgePage />} />
          <Route path="/auth/google/callback" element={<AuthBridgePage />} />

          {/* Protected Customer Routes */}
          <Route path="/checkout" element={<ProtectedRoute role="customer"><CheckoutPage /></ProtectedRoute>} />
          <Route path="/order-success/:id" element={<ProtectedRoute role="customer"><OrderSuccessPage /></ProtectedRoute>} />
          <Route path="/track-order/:id" element={<ProtectedRoute role="customer"><LiveTrackingPage /></ProtectedRoute>} />
          <Route path="/account" element={<ProtectedRoute role="customer"><AccountPage /></ProtectedRoute>} />
          <Route path="/account/orders" element={<ProtectedRoute role="customer"><AccountPage /></ProtectedRoute>} />
          <Route path="/account/wishlist" element={<ProtectedRoute role="customer"><AccountPage /></ProtectedRoute>} />
          <Route path="/account/addresses" element={<ProtectedRoute role="customer"><AccountPage /></ProtectedRoute>} />

          {/* 4. Vendor Module Routes */}
          <Route path="/vendor/login" element={<VendorLoginPage />} />
          <Route path="/vendor/onboarding" element={<VendorOnboardingPage />} />
          <Route path="/vendor/register" element={<VendorOnboardingPage />} />
          
          {/* Protected Vendor Management Routes */}
          <Route path="/vendor" element={<ProtectedRoute role="vendor"><VendorLayout><VendorDashboardPage /></VendorLayout></ProtectedRoute>} />
          <Route path="/vendor/dashboard" element={<ProtectedRoute role="vendor"><VendorLayout><VendorDashboardPage /></VendorLayout></ProtectedRoute>} />
          <Route path="/vendor/products" element={<ProtectedRoute role="vendor"><VendorLayout><VendorProductsPage /></VendorLayout></ProtectedRoute>} />
          <Route path="/vendor/orders" element={<ProtectedRoute role="vendor"><VendorLayout><VendorOrdersPage /></VendorLayout></ProtectedRoute>} />
          <Route path="/vendor/delivery-team" element={<ProtectedRoute role="vendor"><VendorLayout><VendorDeliveryTeamPage /></VendorLayout></ProtectedRoute>} />
          <Route path="/vendor/pet-van-services" element={<ProtectedRoute role="vendor"><VendorLayout><VendorPetVanServicesPage /></VendorLayout></ProtectedRoute>} />
          <Route path="/vendor/store-profile" element={<ProtectedRoute role="vendor"><VendorLayout><VendorStoreProfilePage /></VendorLayout></ProtectedRoute>} />
          <Route path="/vendor/subscriptions" element={<ProtectedRoute role="vendor"><VendorLayout><VendorSubscriptionsPage /></VendorLayout></ProtectedRoute>} />
          <Route path="/vendor/wallet" element={<ProtectedRoute role="vendor"><VendorLayout><VendorEarningsPage /></VendorLayout></ProtectedRoute>} />

          {/* 3. Admin Module Routes */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          
          {/* Protected Admin Governance Routes */}
          <Route path="/admin" element={<ProtectedRoute role="admin"><AdminLayout><AdminDashboardPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/dashboard" element={<ProtectedRoute role="admin"><AdminLayout><AdminDashboardPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/vendors" element={<ProtectedRoute role="admin"><AdminLayout><AdminVendorsPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute role="admin"><AdminLayout><AdminUsersPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/products" element={<ProtectedRoute role="admin"><AdminLayout><AdminProductsPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/revenue" element={<ProtectedRoute role="admin"><AdminLayout><AdminRevenuePage initialTab="wallet" /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/vendors-earnings" element={<ProtectedRoute role="admin"><AdminLayout><AdminRevenuePage initialTab="vendors" /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/wallet" element={<ProtectedRoute role="admin"><AdminLayout><AdminRevenuePage initialTab="wallet" /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/refunds" element={<ProtectedRoute role="admin"><AdminLayout><AdminRefundsPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/terms" element={<ProtectedRoute role="admin"><AdminLayout><AdminLegalPage type="terms" /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/privacy" element={<ProtectedRoute role="admin"><AdminLayout><AdminLegalPage type="privacy" /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/refund" element={<ProtectedRoute role="admin"><AdminLayout><AdminLegalPage type="refund" /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/payouts" element={<ProtectedRoute role="admin"><AdminLayout><AdminPayoutsPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/platform-orders" element={<ProtectedRoute role="admin"><AdminLayout><AdminPlatformOrdersPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/vendor-terms" element={<ProtectedRoute role="admin"><AdminLayout><AdminLegalPage type="vendor_terms" /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/vendor-privacy" element={<ProtectedRoute role="admin"><AdminLayout><AdminLegalPage type="vendor_privacy" /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/categories" element={<ProtectedRoute role="admin"><AdminLayout><AdminCategoriesPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/onboarding-config" element={<ProtectedRoute role="admin"><AdminLayout><AdminOnboardingServicesPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/notification-requests" element={<ProtectedRoute role="admin"><AdminLayout><AdminNotificationRequestsPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/pet-van-services" element={<ProtectedRoute role="admin"><AdminLayout><AdminPetVanServicesPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/subscriptions" element={<ProtectedRoute role="admin"><AdminLayout><AdminSubscriptionsPage /></AdminLayout></ProtectedRoute>} />
          <Route path="/admin/pawbot-faqs" element={<ProtectedRoute role="admin"><AdminLayout><AdminPawBotPage /></AdminLayout></ProtectedRoute>} />

          {/* 5. Delivery / Rider Partner Module Routes */}
          <Route path="/delivery/login" element={<DeliveryLoginPage />} />
          <Route path="/delivery-captain" element={<Navigate to="/delivery/login" replace />} />
          <Route path="/rider/login" element={<DeliveryLoginPage />} />
          
          {/* Protected Delivery Operations Routes */}
          <Route path="/delivery" element={<ProtectedRoute role="delivery"><DeliveryLayout><DeliveryDashboardPage /></DeliveryLayout></ProtectedRoute>} />
          <Route path="/delivery/dashboard" element={<ProtectedRoute role="delivery"><DeliveryLayout><DeliveryDashboardPage /></DeliveryLayout></ProtectedRoute>} />
          <Route path="/delivery/history" element={<ProtectedRoute role="delivery"><DeliveryLayout><DeliveryHistoryPage /></DeliveryLayout></ProtectedRoute>} />
          <Route path="/delivery/navigation" element={<ProtectedRoute role="delivery"><DeliveryLayout><DeliveryLiveMapPage /></DeliveryLayout></ProtectedRoute>} />
          <Route path="/delivery/cod" element={<ProtectedRoute role="delivery"><DeliveryLayout><DeliveryCodPage /></DeliveryLayout></ProtectedRoute>} />
          <Route path="/delivery/profile" element={<ProtectedRoute role="delivery"><DeliveryLayout><DeliveryProfilePage /></DeliveryLayout></ProtectedRoute>} />
          <Route path="/rider" element={<ProtectedRoute role="delivery"><DeliveryLayout><DeliveryDashboardPage /></DeliveryLayout></ProtectedRoute>} />
          <Route path="/rider/dashboard" element={<ProtectedRoute role="delivery"><DeliveryLayout><DeliveryDashboardPage /></DeliveryLayout></ProtectedRoute>} />

          {/* 404 Not Found Catch-All Route */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </div>
  );
}
