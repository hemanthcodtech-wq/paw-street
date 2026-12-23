import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { 
  MapPin, 
  ChevronDown, 
  Search, 
  ShoppingCart, 
  Heart, 
  User, 
  Bell, 
  Menu, 
  X,
  Sparkles,
  Zap,
  PhoneCall,
  LogOut,
  Package,
  ShieldCheck
} from 'lucide-react';
import Logo from './Logo';
import { useCart } from '../../context/CartContext';
import { useLocationContext } from '../../context/LocationContext';
import { useAuth } from '../../context/AuthContext';

export default function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const { itemCount, wishlist, liveCoupons = [] } = useCart();
  const { selectedLocation, setIsLocationModalOpen } = useLocationContext();
  const { user, logout, setIsAuthModalOpen } = useAuth();
  
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userNotifs, setUserNotifs] = useState([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const apiBase = import.meta.env.VITE_API_URL || '/api';

  const fetchUserNotifications = useCallback(async () => {
    const tok = localStorage.getItem('paw_token');
    if (!tok || !user) return;
    try {
      const res = await fetch(`${apiBase}/notifications?role=customer`, {
        headers: { Authorization: `Bearer ${tok}` }
      });
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.notifications)) {
        setUserNotifs(data.notifications);
        setUnreadNotifCount(Number(data.unreadCount ?? data.notifications.filter((n) => !n.read).length));
      }
    } catch (_) {}
  }, [apiBase, user]);

  useEffect(() => {
    if (!user) {
      setUserNotifs([]);
      setUnreadNotifCount(0);
      return;
    }
    fetchUserNotifications();
    const timer = setInterval(fetchUserNotifications, 20000);
    return () => clearInterval(timer);
  }, [user, fetchUserNotifications]);

  const openNotifModal = async () => {
    setNotifOpen(true);
    await fetchUserNotifications();
    const tok = localStorage.getItem('paw_token');
    if (tok && unreadNotifCount > 0) {
      setUnreadNotifCount(0);
      setUserNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
      fetch(`${apiBase}/notifications/read-all?role=customer`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${tok}` }
      }).catch(() => {});
    }
  };

  const isHomePage = location.pathname === '/';

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleLogout = async () => {
    await logout();
    setIsUserDropdownOpen(false);
    setIsMobileMenuOpen(false);
    navigate('/login');
  };

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'Pet Store', path: '/products' },
    { name: 'Veterinary Clinic', path: '/services?tab=clinic' },
    { name: 'Pet Grooming', path: '/services?tab=grooming' },
    { name: 'Pet Boarding', path: '/services?tab=boarding' },
    { name: 'Mobile Pet Van', path: '/mobile-pet-van' },
    { name: 'Lost Pet Alert', path: '/lost-pet' }
  ];

  const isNavLinkActive = (linkPath) => {
    if (linkPath === '/') return location.pathname === '/';
    if (linkPath === '/products') {
      return location.pathname === '/products' || location.pathname.startsWith('/category/');
    }
    if (linkPath.startsWith('/services')) {
      if (location.pathname !== '/services') return false;
      const currentTab = new URLSearchParams(location.search).get('tab') || 'grooming';
      const targetTab = new URLSearchParams(linkPath.split('?')[1] || '').get('tab') || 'grooming';
      return currentTab === targetTab;
    }
    return location.pathname === linkPath;
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-amber-100/80 shadow-xs">
      {/* Main Navigation Header */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 md:h-18 gap-2 sm:gap-4 md:gap-8">
          
          {/* Mobile Menu Icon (Left) */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-1.5 text-slate-800 hover:bg-amber-50 rounded-xl transition-colors"
              aria-label="Toggle Menu"
            >
              {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

          {/* Brand Logo & Desktop Location Switcher */}
          <div className="flex items-center justify-center md:justify-start flex-1 md:flex-none gap-3 sm:gap-6">
            <Logo size="md" />

            {/* Desktop Location Selector */}
            <button
              onClick={() => setIsLocationModalOpen(true)}
              className="hidden md:flex items-center gap-2 text-left p-2 rounded-xl hover:bg-amber-50/80 transition-all border border-transparent hover:border-amber-200 group max-w-[280px]"
              title="Change Delivery Location"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-600 shrink-0 group-hover:scale-105 transition-transform">
                <MapPin className="w-4 h-4 fill-amber-500/20" />
              </div>
              <div className="min-w-0 flex-1 truncate">
                <div className="flex items-center gap-1 text-[11px] font-bold text-amber-700 uppercase tracking-wider">
                  <span>Deliver to</span>
                  <ChevronDown className="w-3 h-3 text-amber-600 group-hover:translate-y-0.5 transition-transform" />
                </div>
                <div className="text-sm font-semibold text-slate-800 truncate">
                  {selectedLocation.shortDisplay}
                </div>
              </div>
            </button>
          </div>

          {/* Search Bar (Desktop & Tablet) */}
          <form 
            onSubmit={handleSearchSubmit} 
            className="hidden md:flex flex-1 max-w-xl relative items-center"
          >
            <div className="relative w-full">
              <input
                type="text"
                placeholder="Search dog food, collars, toys, shampoos, vet clinics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-24 py-2.5 bg-slate-50 hover:bg-slate-100/80 focus:bg-white text-sm text-slate-800 placeholder-slate-400 rounded-full border border-slate-200 focus:border-amber-500 focus:ring-3 focus:ring-amber-100 transition-all outline-none shadow-inner"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-full transition-colors shadow-xs"
              >
                Search
              </button>
            </div>
          </form>

          {/* Right Action Icons */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop PawBot Button */}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('open-pawbot'))}
              className="hidden md:inline-flex items-center gap-1.5 bg-[#023047] hover:bg-slate-800 text-white px-3 py-2 rounded-xl text-xs font-extrabold transition-colors shadow-2xs"
              title="Open PawBot Support"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FFB703]" />
              <span>PawBot</span>
            </button>

            {/* Quick Search Button (Desktop/Tablet) */}
            <Link
              to="/products"
              className="hidden md:inline-flex p-1.5 sm:p-2 text-slate-800 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-colors"
              title="Search Products"
            >
              <Search className="w-5 h-5 sm:w-5 sm:h-5" />
            </Link>

            {/* Wishlist Link (Desktop) */}
            <Link
              to="/account/wishlist"
              className="relative p-1.5 sm:p-2 text-slate-700 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-colors hidden sm:flex items-center justify-center"
              title="My Wishlist"
            >
              <Heart className={`w-5 h-5 ${wishlist.length > 0 ? 'text-rose-500 fill-rose-500' : ''}`} />
              {wishlist.length > 0 && (
                <span className="absolute top-0.5 right-0.5 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {wishlist.length}
                </span>
              )}
            </Link>

            {/* Notifications Bell with Live Badge (Desktop & Mobile when logged in) */}
            {user && (
              <button
                type="button"
                onClick={openNotifModal}
                className="relative p-1.5 sm:p-2 text-slate-800 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-colors flex items-center justify-center"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white text-[9px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center border-2 border-white shadow-xs">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </button>
            )}

            {/* Cart Button with Dynamic Badge */}
            <Link
              to="/cart"
              className="relative p-1.5 sm:p-2 text-slate-800 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-colors flex items-center justify-center"
              title="Shopping Cart"
            >
              <div className="relative">
                <ShoppingCart className="w-5 h-5 sm:w-6 sm:h-6" />
                {itemCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-amber-500 text-slate-950 text-[10px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center shadow-xs">
                    {itemCount}
                  </span>
                )}
              </div>
            </Link>

            {/* User Account with Dropdown (Desktop) */}
            {user ? (
              <div className="relative hidden sm:block">
                <button
                  onClick={() => setIsUserDropdownOpen(!isUserDropdownOpen)}
                  className="flex items-center gap-2 p-1.5 hover:bg-slate-100 rounded-xl transition-colors border border-slate-200 group"
                  aria-label="User Account Menu"
                >
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-8 h-8 rounded-lg object-cover border border-amber-300"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-amber-500 to-orange-400 text-white font-black text-xs flex items-center justify-center border border-amber-300 shadow-xs">
                      {(user.name || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-800 transition-transform" />
                </button>

                {/* Dropdown Menu */}
                {isUserDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="p-2.5 border-b border-slate-100">
                      <p className="font-bold text-xs text-slate-900 truncate">{user.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                      <span className="inline-block mt-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                        {user.role || 'customer'}
                      </span>
                    </div>

                    <div className="py-1 space-y-0.5 text-xs font-semibold text-slate-700">
                      <Link
                        to="/account"
                        onClick={() => setIsUserDropdownOpen(false)}
                        className="flex items-center gap-2 p-2 rounded-xl hover:bg-amber-50 hover:text-amber-900 transition-colors"
                      >
                        <User className="w-4 h-4 text-amber-600" />
                        <span>My Pet Profiles</span>
                      </Link>
                      <Link
                        to="/account/orders"
                        onClick={() => setIsUserDropdownOpen(false)}
                        className="flex items-center gap-2 p-2 rounded-xl hover:bg-amber-50 hover:text-amber-900 transition-colors"
                      >
                        <Package className="w-4 h-4 text-amber-600" />
                        <span>Orders & History</span>
                      </Link>
                    </div>

                    <div className="pt-1 border-t border-slate-100">
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2 p-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 hover:text-white bg-slate-100 hover:bg-amber-500 rounded-xl transition-all duration-200 shadow-2xs hover:shadow-xs group"
              >
                <User className="w-4 h-4 text-slate-500 group-hover:text-white transition-colors" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>

        {/* Mobile App-Style Deliver To + Search Bar (shown on Home matching User App HomeScreen) */}
        {isHomePage && (
          <div className="md:hidden py-2 border-t border-slate-100/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                onClick={() => setIsLocationModalOpen(true)}
                className="flex items-center gap-2 text-left group flex-1 min-w-0 overflow-hidden"
              >
                <div className="w-7 h-7 rounded-full bg-amber-100 flex items-center justify-center text-[#D97706] shrink-0">
                  <MapPin className="w-4 h-4 fill-amber-500/20 text-[#D97706]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 text-xs font-extrabold text-slate-900 truncate">
                    <span className="truncate">{selectedLocation.area || selectedLocation.shortDisplay || 'Select Location'}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  </div>
                  <p className="text-[10px] text-slate-500 truncate">
                    {selectedLocation.formattedAddress || selectedLocation.city || 'Tap to pin delivery location'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-pawbot'))}
                className="shrink-0 bg-[#023047] text-white px-3 py-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FFB703]" />
                <span>PawBot</span>
              </button>
            </div>

            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search food, treats, toys, meds..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:border-[#E5A015]"
              />
            </form>
          </div>
        )}

        {/* Secondary Category Navigation (Desktop) */}
        <nav className="hidden lg:flex items-center gap-4 xl:gap-5 py-2.5 border-t border-slate-100 text-xs font-semibold text-slate-600 overflow-x-auto">
          {navLinks.map((link) => {
            const isActive = isNavLinkActive(link.path);
            return (
              <Link
                key={link.name}
                to={link.path}
                className={`whitespace-nowrap transition-colors hover:text-amber-600 pb-1 border-b-2 ${
                  isActive ? 'text-amber-600 border-amber-500 font-bold' : 'border-transparent'
                }`}
              >
                {link.name}
              </Link>
            );
          })}
          {liveCoupons.length > 0 && (
            <div className="ml-auto flex items-center gap-3 text-slate-500">
              <Link
                to="/cart"
                className="flex items-center gap-1 text-[11px] text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-0.5 rounded-md font-bold transition-colors"
              >
                <Sparkles className="w-3 h-3 text-amber-500" />
                Special Offer: Code {liveCoupons[0].code} for {liveCoupons[0].discountPercent}% OFF
              </Link>
            </div>
          )}
        </nav>
      </div>

      {/* Mobile Drawer Menu */}
      {isMobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 px-4 py-4 space-y-3 shadow-xl">
          {/* Mobile Search input */}
          <form onSubmit={handleSearchSubmit} className="relative">
            <input
              type="text"
              placeholder="Search products, stores & services..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 text-sm rounded-xl border border-slate-200 focus:outline-amber-500"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          </form>

          <div className="grid grid-cols-2 gap-2 pt-2">
            {navLinks.map((link) => (
              <Link
                key={link.name}
                to={link.path}
                onClick={() => setIsMobileMenuOpen(false)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    isNavLinkActive(link.path)
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-50 hover:bg-amber-50 text-slate-700 hover:text-amber-700'
                  }`}
              >
                {link.name}
              </Link>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            {user ? (
              <div className="flex items-center justify-between w-full">
                <Link 
                  to="/account" 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="text-slate-700 font-semibold hover:text-amber-600 flex items-center gap-2"
                >
                  {user.avatar ? (
                    <img src={user.avatar} alt="" className="w-6 h-6 rounded-full object-cover" />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-amber-500 to-orange-400 text-white font-black text-[10px] flex items-center justify-center">
                      {(user.name || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span>{user.name}</span>
                </Link>
                <button
                  onClick={handleLogout}
                  className="text-rose-600 font-bold flex items-center gap-1 hover:underline"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log Out</span>
                </button>
              </div>
            ) : (
              <>
                <Link 
                  to="/login" 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="text-amber-600 font-bold hover:underline"
                >
                  Sign In
                </Link>
                <Link 
                  to="/support" 
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="text-slate-600 font-semibold"
                >
                  Need Help?
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {/* Customer Notifications Modal (Web) */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#FFB703]" />
                <h3 className="font-heading font-black text-sm">Notifications</h3>
              </div>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
                aria-label="Close notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
              {userNotifs.length === 0 ? (
                <div className="text-center py-10 text-xs text-slate-500 space-y-1">
                  <p className="font-bold text-slate-700">No Notifications Yet</p>
                  <p>Order updates, refunds &amp; offers appear here.</p>
                </div>
              ) : (
                userNotifs.map((n, idx) => (
                  <div
                    key={n._id || n.id || idx}
                    className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
                      !n.read
                        ? 'bg-amber-50/70 border-amber-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-black text-slate-900">{n.title}</p>
                      {n.createdAt && (
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {new Date(n.createdAt).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true,
                            timeZone: 'Asia/Kolkata'
                          })}
                        </span>
                      )}
                    </div>
                    {(n.body || n.message) && (
                      <p className="text-slate-600 whitespace-pre-line">{n.body || n.message}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
