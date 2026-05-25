import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ShoppingCart, User, Menu, Package, LogOut, ChevronDown, Bell, Heart, Search, Settings, Sun, Moon, Check, Trash2, ExternalLink, ShoppingBag, Percent, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationContext';
import api from '../lib/api';
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetBody } from './ui/Sheet';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';

const NAV_CATEGORIES = [
  { label: 'Electronics', category: 'electronics' },
  { label: 'Fashion', category: 'clothing' },
  { label: 'Books', category: 'books' },
  { label: 'Home & Kitchen', category: 'home' },
  { label: 'Sports', category: 'sports' },
  { label: 'Beauty', category: 'beauty' },
];

const getNotifIcon = (type) => {
  switch (type) {
    case 'order_confirmation':
    case 'order_shipped':
    case 'order_delivered':
      return <ShoppingBag className="w-4 h-4 text-blue-500" />;
    case 'payment_success':
      return <Check className="w-4 h-4 text-emerald-500" />;
    case 'payment_failed':
      return <ShieldCheck className="w-4 h-4 text-red-500" />;
    case 'offer':
      return <Percent className="w-4 h-4 text-amber-500" />;
    default:
      return <Bell className="w-4 h-4 text-purple-500" />;
  }
};

const timeAgo = (date) => {
  const diff = Date.now() - new Date(date).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, logout, isAuthenticated, isAdmin } = useAuth();
  const { cart, fetchCart } = useCart();
  const { items: wishlistItems } = useWishlist();
  const { dark, toggle: toggleTheme } = useTheme();
  const { notifications, unreadCount, markAsRead, markAllAsRead, deleteNotification } = useNotifications();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const searchRef = useRef(null);
  const dropdownRef = useRef(null);
  const bellRef = useRef(null);

  useEffect(() => {
    if (isAuthenticated) fetchCart();
  }, [isAuthenticated, fetchCart]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => { setMobileOpen(false); setDropdownOpen(false); setBellOpen(false); }, [location.pathname]);

  useEffect(() => {
    const handleClick = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setShowSuggestions(false);
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setDropdownOpen(false);
      if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) { setSuggestions([]); return; }
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/products?q=${encodeURIComponent(searchQuery)}&limit=5`);
        setSuggestions(res?.data?.products?.slice(0, 5) || []);
      } catch {
        setSuggestions([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const go = (path) => { navigate(path); setMobileOpen(false); setDropdownOpen(false); setBellOpen(false); setShowSuggestions(false); };
  const handleLogout = async () => { await logout(); go('/'); };

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) go(`/products?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const isActive = (path) => location.pathname === path;

  // Last 5 notifications for the dropdown
  const recentNotifs = notifications.slice(0, 5);

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${scrolled ? 'bg-white/97 dark:bg-surface-900/97 backdrop-blur-lg shadow-nav-scrolled' : 'bg-white dark:bg-surface-900 shadow-nav'}`}>
      {/* Top row: Logo + Search + Actions */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 gap-3">
          {/* Logo */}
          <button onClick={() => go(isAdmin ? '/admin' : '/')} className="flex items-center gap-1.5 text-lg font-bold text-surface-900 dark:text-white hover:text-brand-600 dark:hover:text-brand-400 transition-colors flex-shrink-0">
            <motion.div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center" whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
              <Package className="w-4.5 h-4.5 text-white" />
            </motion.div>
            <span className="hidden sm:inline tracking-tight">EShop</span>
          </button>

          {/* Search bar */}
          {!isAdmin ? (
            <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-2xl" ref={searchRef}>
              <button type="button" onClick={() => go('/search')} className="md:hidden p-2 rounded-lg text-surface-500 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors">
                <Search className="w-5 h-5" />
              </button>
              <div className="relative w-full flex">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setShowSuggestions(true); }}
                    onFocus={() => searchQuery && setShowSuggestions(true)}
                    placeholder="Search EShop.in"
                    className="w-full pl-10 pr-4 py-2.5 bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-l-xl text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white dark:focus:bg-surface-800 focus:border-brand-300 dark:focus:border-brand-600 transition-all"
                  />
                </div>
                <button type="submit" className="px-5 bg-brand-600 hover:bg-brand-700 text-white rounded-r-xl text-sm font-medium transition-colors flex-shrink-0">
                  <Search className="w-4 h-4" />
                </button>
                <AnimatePresence>
                  {showSuggestions && suggestions.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.15 }}
                      className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-surface-800 rounded-xl shadow-dropdown border border-surface-100 dark:border-surface-700 py-1 z-50"
                    >
                      {suggestions.map((s) => (
                        <button key={s._id || s.id} type="button" onClick={() => { go(`/product/${s._id || s.id}`); setSearchQuery(''); }} className="w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-brand-50 dark:hover:bg-brand-900/30 hover:text-brand-700 dark:hover:text-brand-300 flex items-center gap-2.5 transition-colors">
                          <Search className="w-3.5 h-3.5 text-surface-400" />
                          <span className="truncate">{s.name}</span>
                          <Badge variant="outline" className="ml-auto capitalize text-[10px]">{s.category}</Badge>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </form>
          ) : (
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-brand-500/10 border border-brand-500/20 text-brand-600 dark:text-brand-400 text-xs font-bold uppercase tracking-wider rounded-lg">
              <ShieldCheck className="w-4 h-4" />
              Admin Portal
            </div>
          )}

          {/* Right actions */}
          <div className="flex items-center gap-0.5">
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={toggleTheme}
              className="p-2 rounded-lg text-surface-500 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
            >
              {dark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </motion.button>

            {isAuthenticated && !isAdmin && (
              <>
                <motion.button whileTap={{ scale: 0.9 }} onClick={() => go('/wishlist')} className={`relative p-2 rounded-lg transition-all duration-200 ${isActive('/wishlist') ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400' : 'text-surface-500 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800'}`}>
                  <Heart className="w-5 h-5" />
                  {wishlistItems.length > 0 && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -top-0.5 -right-0.5 bg-pink-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">{wishlistItems.length > 9 ? '9+' : wishlistItems.length}</motion.span>}
                </motion.button>

                <motion.button whileTap={{ scale: 0.9 }} onClick={() => go('/cart')} className={`relative p-2 rounded-lg transition-all duration-200 ${isActive('/cart') ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400' : 'text-surface-500 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800'}`}>
                  <ShoppingCart className="w-5 h-5" />
                  {cart.totalItems > 0 && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -top-0.5 -right-0.5 bg-brand-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">{cart.totalItems > 99 ? '99+' : cart.totalItems}</motion.span>}
                </motion.button>

                {/* ── Bell Dropdown ──────────────────────────────────────────── */}
                <div className="relative" ref={bellRef}>
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setBellOpen((o) => !o)}
                    className={`relative p-2 rounded-lg transition-all duration-200 ${bellOpen ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400' : 'text-surface-500 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800'}`}
                    id="notification-bell-btn"
                  >
                    <Bell className="w-5 h-5" />
                    {unreadCount > 0 && (
                      <motion.span
                        key={unreadCount}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="absolute -top-0.5 -right-0.5 bg-danger-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center"
                      >
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </motion.span>
                    )}
                  </motion.button>

                  <AnimatePresence>
                    {bellOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -4, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.95 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 mt-1.5 w-80 bg-white dark:bg-surface-800 rounded-2xl shadow-dropdown border border-surface-100 dark:border-surface-700 z-50 overflow-hidden"
                      >
                        {/* Dropdown Header */}
                        <div className="flex items-center justify-between px-4 py-3 border-b border-surface-100 dark:border-surface-700">
                          <div className="flex items-center gap-2">
                            <Bell className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                            <span className="text-sm font-bold text-surface-900 dark:text-surface-100">Notifications</span>
                            {unreadCount > 0 && (
                              <span className="bg-brand-600 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">{unreadCount}</span>
                            )}
                          </div>
                          {unreadCount > 0 && (
                            <button
                              onClick={markAllAsRead}
                              className="text-xs text-brand-600 dark:text-brand-400 hover:underline font-medium"
                            >
                              Mark all read
                            </button>
                          )}
                        </div>

                        {/* Notification List */}
                        <div className="max-h-80 overflow-y-auto divide-y divide-surface-50 dark:divide-surface-700/50">
                          {recentNotifs.length === 0 ? (
                            <div className="py-10 text-center">
                              <Bell className="w-8 h-8 text-surface-300 dark:text-surface-600 mx-auto mb-2" />
                              <p className="text-sm text-surface-500 dark:text-surface-400 font-medium">All caught up!</p>
                              <p className="text-xs text-surface-400 dark:text-surface-500 mt-0.5">No notifications yet</p>
                            </div>
                          ) : (
                            recentNotifs.map((notif) => (
                              <div
                                key={notif._id}
                                className={`flex gap-3 px-4 py-3 hover:bg-surface-50 dark:hover:bg-surface-700/30 transition-colors cursor-pointer group ${!notif.isRead ? 'bg-brand-50/30 dark:bg-brand-950/10' : ''}`}
                                onClick={() => { markAsRead(notif._id); setBellOpen(false); go('/notifications'); }}
                              >
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${!notif.isRead ? 'bg-brand-100 dark:bg-brand-900/30' : 'bg-surface-100 dark:bg-surface-700'}`}>
                                  {getNotifIcon(notif.type)}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className={`text-xs font-semibold truncate ${!notif.isRead ? 'text-surface-900 dark:text-white' : 'text-surface-600 dark:text-surface-300'}`}>
                                    {notif.title}
                                    {!notif.isRead && <span className="ml-1.5 inline-block w-1.5 h-1.5 bg-brand-500 rounded-full align-middle" />}
                                  </p>
                                  <p className="text-[11px] text-surface-500 dark:text-surface-400 truncate mt-0.5">{notif.message}</p>
                                  <p className="text-[10px] text-surface-400 dark:text-surface-500 mt-1">{timeAgo(notif.createdAt)}</p>
                                </div>
                                <button
                                  onClick={(e) => { e.stopPropagation(); deleteNotification(notif._id); }}
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-surface-400 hover:text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/20 transition-all self-start flex-shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>

                        {/* Dropdown Footer */}
                        <div className="border-t border-surface-100 dark:border-surface-700 p-2">
                          <button
                            onClick={() => { setBellOpen(false); go('/notifications'); }}
                            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-xl transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            View all notifications
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            )}

            {isAuthenticated ? (
              <div className="relative" ref={dropdownRef}>
                <button onClick={() => setDropdownOpen(!dropdownOpen)} className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-sm font-medium text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors ml-1">
                  <div className="w-7 h-7 bg-gradient-to-br from-brand-600 to-brand-700 rounded-full flex items-center justify-center text-white text-xs font-bold shadow-sm">{profile?.name?.[0]?.toUpperCase()}</div>
                  <span className="max-w-[80px] truncate hidden sm:block text-xs">{profile?.name}</span>
                  <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {dropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.95 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-1.5 w-52 bg-white dark:bg-surface-800 rounded-xl shadow-dropdown border border-surface-100 dark:border-surface-700 py-1.5 z-50"
                    >
                      <div className="px-4 py-2.5 border-b border-surface-100 dark:border-surface-700">
                        <p className="text-sm font-semibold text-surface-900 dark:text-surface-100 truncate">Hello, {profile?.name?.split(' ')[0]}</p>
                        <p className="text-xs text-surface-500 dark:text-surface-400 truncate">{profile?.email}</p>
                      </div>
                      {!isAdmin && (
                        <>
                          <button onClick={() => go('/profile')} className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-brand-50 dark:hover:bg-brand-900/30 hover:text-brand-700 dark:hover:text-brand-300 transition-colors"><User className="w-4 h-4" /> My Profile</button>
                          <button onClick={() => go('/orders')} className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-brand-50 dark:hover:bg-brand-900/30 hover:text-brand-700 dark:hover:text-brand-300 transition-colors"><Package className="w-4 h-4" /> My Orders</button>
                          <button onClick={() => go('/wishlist')} className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-brand-50 dark:hover:bg-brand-900/30 hover:text-brand-700 dark:hover:text-brand-300 transition-colors"><Heart className="w-4 h-4" /> Wishlist</button>
                        </>
                      )}
                      <button onClick={() => go('/settings')} className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-brand-50 dark:hover:bg-brand-900/30 hover:text-brand-700 dark:hover:text-brand-300 transition-colors"><Settings className="w-4 h-4" /> Settings</button>
                      {isAdmin && <button onClick={() => go('/admin')} className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/30 transition-colors"><ShieldCheck className="w-4 h-4" /> Admin Dashboard</button>}
                      <hr className="my-1 border-surface-100 dark:border-surface-700" />
                      <button onClick={handleLogout} className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-danger-600 dark:text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/20 transition-colors"><LogOut className="w-4 h-4" /> Logout</button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 ml-1">
                <Button variant="ghost" size="sm" onClick={() => go('/login')}>Login</Button>
                <Button size="sm" onClick={() => go('/register')}>Register</Button>
              </div>
            )}

            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <button className="md:hidden p-2 rounded-lg text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors ml-1">
                  <Menu className="w-5 h-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="left">
                <SheetHeader>
                  <SheetTitle>
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center">
                        <Package className="w-4 h-4 text-white" />
                      </div>
                      EShop
                    </div>
                  </SheetTitle>
                </SheetHeader>
                <SheetBody className="space-y-1">
                  {isAdmin ? (
                    <>
                      <button onClick={() => go('/admin')} className="block w-full text-left px-4 py-2.5 text-sm text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/30 rounded-lg font-medium transition-colors">Admin Dashboard</button>
                      <button onClick={() => go('/settings')} className="block w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors">Settings</button>
                      <hr className="my-2 border-surface-200 dark:border-surface-700" />
                      <button onClick={handleLogout} className="block w-full text-left px-4 py-2.5 text-sm text-danger-600 dark:text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/20 rounded-lg transition-colors">Logout</button>
                    </>
                  ) : (
                    <>
                      <form onSubmit={handleSearch} className="mb-4">
                        <div className="relative flex">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
                          <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search EShop.in" className="w-full pl-9 pr-4 py-2.5 bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl text-sm text-surface-900 dark:text-surface-100 focus:outline-none focus:ring-2 focus:ring-brand-500" autoFocus />
                        </div>
                      </form>
                      <button onClick={() => go('/')} className="block w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors font-medium">Home</button>
                      <button onClick={() => go('/products')} className="block w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors font-medium">All Products</button>
                      {NAV_CATEGORIES.map(({ label, category }) => (
                        <button key={category} onClick={() => go(`/products?category=${category}`)} className="block w-full text-left px-8 py-2 text-sm text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors">{label}</button>
                      ))}
                      {isAuthenticated ? (
                        <>
                          <hr className="my-2 border-surface-200 dark:border-surface-700" />
                          <button onClick={() => go('/profile')} className="block w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors">My Profile</button>
                          <button onClick={() => go('/orders')} className="block w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors">My Orders</button>
                          <button onClick={() => go('/wishlist')} className="block w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors">Wishlist</button>
                          <button onClick={() => go('/settings')} className="block w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors">Settings</button>
                          <button onClick={() => go('/notifications')} className="block w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors">
                            Notifications {unreadCount > 0 && <span className="text-brand-600 dark:text-brand-400 font-medium">({unreadCount})</span>}
                          </button>
                          <hr className="my-2 border-surface-200 dark:border-surface-700" />
                          <button onClick={handleLogout} className="block w-full text-left px-4 py-2.5 text-sm text-danger-600 dark:text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/20 rounded-lg transition-colors">Logout</button>
                        </>
                      ) : (
                        <>
                          <hr className="my-2 border-surface-200 dark:border-surface-700" />
                          <button onClick={() => go('/login')} className="block w-full text-left px-4 py-2.5 text-sm text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-colors">Login</button>
                          <button onClick={() => go('/register')} className="block w-full text-left px-4 py-2.5 text-sm text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/30 rounded-lg font-medium transition-colors">Register</button>
                        </>
                      )}
                    </>
                  )}
                </SheetBody>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>

      {/* Bottom row: Category nav */}
      {!isAdmin && (
        <div className="border-t border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="hidden lg:flex items-center gap-0.5 h-10 overflow-x-auto scrollbar-hide">
              {NAV_CATEGORIES.map(({ label, category }) => (
                <button
                  key={category}
                  onClick={() => go(`/products?category=${category}`)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium text-surface-600 dark:text-surface-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20 transition-colors whitespace-nowrap"
                >
                  {label}
                </button>
              ))}
              <div className="w-px h-4 bg-surface-200 dark:bg-surface-700 mx-1" />
              <button onClick={() => go('/products')} className="px-3 py-1.5 rounded-md text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20 transition-colors whitespace-nowrap">
                View All
              </button>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
