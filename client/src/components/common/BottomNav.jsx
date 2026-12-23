import React from 'react';
import { NavLink } from 'react-router-dom';
import { PawPrint, LayoutGrid, Scissors, Heart, ShoppingCart, User } from 'lucide-react';
import { useCart } from '../../context/CartContext';

export default function BottomNav() {
  const { itemCount, wishlist = [] } = useCart();

  const navItems = [
    { label: 'Home', path: '/', icon: PawPrint },
    { label: 'Shop', path: '/products', icon: LayoutGrid },
    { label: 'Services', path: '/services', icon: Scissors },
    { label: 'Wishlist', path: '/account/wishlist', icon: Heart, badge: wishlist.length },
    { label: 'Cart', path: '/cart', icon: ShoppingCart, badge: itemCount },
    { label: 'Profile', path: '/account', icon: User }
  ];

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_25px_rgba(0,0,0,0.08)] px-1 py-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <nav className="flex items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.label}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center py-1 px-1.5 rounded-2xl transition-all relative select-none min-w-[48px] ${
                  isActive
                    ? 'text-[#D97706] font-black'
                    : 'text-slate-500 hover:text-slate-800 font-medium'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative">
                    <div className={`p-1.5 rounded-xl transition-all duration-200 ${isActive ? 'bg-amber-50 text-[#D97706] scale-105' : 'hover:bg-slate-100'}`}>
                      <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.8px]'}`} />
                    </div>
                    {item.badge > 0 && (
                      <span className="absolute -top-1 -right-1.5 bg-[#FFB703] text-slate-950 text-[9px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center border-2 border-white shadow-xs">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span className={`text-[10px] mt-0.5 tracking-tight ${isActive ? 'font-black text-[#D97706]' : 'font-medium text-slate-500'}`}>
                    {item.label}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
