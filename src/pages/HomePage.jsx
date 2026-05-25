import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Zap, Shield, Truck, RotateCcw, ShoppingCart, Tag, ChevronRight, ChevronLeft, Clock, Star, Headphones } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../context/CartContext';
import ProductCard from '../components/ProductCard';
import { ProductCardSkeleton } from '../components/Skeleton';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import api from '../lib/api';
import RecommendationCarousel from '../components/RecommendationCarousel';

const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'electronics', label: 'Electronics' },
  { key: 'clothing', label: 'Fashion' },
  { key: 'books', label: 'Books' },
  { key: 'home', label: 'Home' },
  { key: 'sports', label: 'Sports' },
  { key: 'beauty', label: 'Beauty' },
  { key: 'food', label: 'Food' },
];

const CATEGORY_CARDS = [
  { key: 'electronics', label: 'Electronics', icon: '📱', color: 'from-blue-500 to-blue-600', img: 'https://images.pexels.com/photos/3560564/pexels-photo-3560564.jpeg?w=300' },
  { key: 'clothing', label: 'Fashion', icon: '👗', color: 'from-rose-500 to-rose-600', img: 'https://images.pexels.com/photos/5632397/pexels-photo-5632397.jpeg?w=300' },
  { key: 'home', label: 'Home & Kitchen', icon: '🏠', color: 'from-emerald-500 to-emerald-600', img: 'https://images.pexels.com/photos/1123262/pexels-photo-1123262.jpeg?w=300' },
  { key: 'beauty', label: 'Beauty', icon: '✨', color: 'from-amber-500 to-amber-600', img: 'https://images.pexels.com/photos/3641056/pexels-photo-3641056.jpeg?w=300' },
  { key: 'books', label: 'Books', icon: '📚', color: 'from-teal-500 to-teal-600', img: 'https://images.pexels.com/photos/1741230/pexels-photo-1741230.jpeg?w=300' },
  { key: 'sports', label: 'Sports', icon: '⚽', color: 'from-orange-500 to-orange-600', img: 'https://images.pexels.com/photos/4679841/pexels-photo-4679841.jpeg?w=300' },
];

const BANNERS = [
  { title: 'Mega Electronics Sale', subtitle: 'Up to 70% off on top brands', cta: 'Shop Now', bg: 'from-blue-900 to-blue-700', img: 'https://images.pexels.com/photos/3560564/pexels-photo-3560564.jpeg?w=1200' },
  { title: 'Fashion Fiesta', subtitle: 'Trending styles starting Rs.299', cta: 'Explore Fashion', bg: 'from-rose-900 to-rose-700', img: 'https://images.pexels.com/photos/5632397/pexels-photo-5632397.jpeg?w=1200' },
  { title: 'Home Makeover Days', subtitle: 'Appliances & decor from Rs.199', cta: 'Shop Home', bg: 'from-emerald-900 to-emerald-700', img: 'https://images.pexels.com/photos/1123262/pexels-photo-1123262.jpeg?w=1200' },
];

function useCountdown(targetHours = 24) {
  const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const endRef = useRef(Date.now() + targetHours * 60 * 60 * 1000);

  useEffect(() => {
    const tick = () => {
      const diff = Math.max(0, endRef.current - Date.now());
      setTimeLeft({
        hours: Math.floor(diff / 3600000),
        minutes: Math.floor((diff % 3600000) / 60000),
        seconds: Math.floor((diff % 60000) / 1000),
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return timeLeft;
}

const sectionVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.4, 0, 0.2, 1] } },
};

export default function HomePage({ onNavigate }) {
  const [products, setProducts] = useState([]);
  const [deals, setDeals] = useState([]);
  const [trending, setTrending] = useState([]);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [bannerIdx, setBannerIdx] = useState(0);
  const { isAuthenticated } = useAuth();
  const trendingRef = useRef(null);
  const timeLeft = useCountdown();

  useEffect(() => {
    const timer = setInterval(() => setBannerIdx((i) => (i + 1) % BANNERS.length), 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const fetchProducts = async () => {
      setLoading(true);
      try {
        let url = `/products?limit=8`;
        if (category !== 'all') url += `&category=${category}`;
        const res = await api.get(url);
        if (res.success && res.data?.products) {
          setProducts(res.data.products);
        } else {
          setProducts([]);
        }
      } catch (err) {
        console.error('Failed to load homepage products:', err);
        setProducts([]);
      } finally {
        setLoading(false);
      }
    };
    fetchProducts();
  }, [category]);

  useEffect(() => {
    const fetchDeals = async () => {
      try {
        // Fetch products and filter/sort deals on the client side
        const res = await api.get('/products?limit=100');
        if (res.success && res.data?.products) {
          const filtered = res.data.products
            .filter((p) => p.discount_price > 0)
            .sort((a, b) => b.discount_price - a.discount_price)
            .slice(0, 6);
          setDeals(filtered);
        }
      } catch (err) {
        console.error('Failed to load homepage deals:', err);
        setDeals([]);
      }
    };
    fetchDeals();
  }, []);

  useEffect(() => {
    const fetchTrending = async () => {
      try {
        const res = await api.get('/recommendations/trending?limit=10');
        if (res.success && res.data) {
          setTrending(res.data);
        } else {
          throw new Error('No data returned');
        }
      } catch (err) {
        console.error('[Home] Failed to fetch trending products:', err);
        // Fallback to supabase if API Gateway / recommendation-service is offline
        try {
          const { data } = await supabase.from('products').select('*').eq('is_active', true).gte('ratings_average', 4).order('ratings_count', { ascending: false }).limit(10);
          setTrending(data || []);
        } catch { /* ignore */ }
      }
    };
    fetchTrending();
  }, []);

  useEffect(() => {
    const fetchUserRecommendations = async () => {
      setRecommendationsLoading(true);
      try {
        let guestId = localStorage.getItem('guest_id');
        if (!guestId) {
          guestId = 'guest_' + Math.random().toString(36).substring(2, 15);
          localStorage.setItem('guest_id', guestId);
        }
        
        const res = await api.get(`/recommendations/user?guestId=${guestId}`);
        if (res.success && res.data) {
          setRecentlyViewed(res.data.recentlyViewed || []);
          setRecommended(res.data.recommended || []);
        }
      } catch (err) {
        console.error('[Home] Failed to fetch user recommendations:', err);
      } finally {
        setRecommendationsLoading(false);
      }
    };
    fetchUserRecommendations();
  }, [isAuthenticated]);

  const navigate = (path) => onNavigate(path);
  const banner = BANNERS[bannerIdx];
  const pad = (n) => String(n).padStart(2, '0');

  const scrollTrending = (dir) => {
    if (!trendingRef.current) return;
    const scroll = dir === 'left' ? -280 : 280;
    trendingRef.current.scrollBy({ left: scroll, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950">
      {/* Hero Banner */}
      <section className={`relative bg-gradient-to-br ${banner.bg} overflow-hidden transition-all duration-700`} style={{ minHeight: '400px' }}>
        <AnimatePresence mode="wait">
          <motion.img
            key={bannerIdx}
            src={banner.img}
            alt=""
            initial={{ opacity: 0, scale: 1.1 }}
            animate={{ opacity: 0.2, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7 }}
            className="absolute inset-0 w-full h-full object-cover"
          />
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-r from-black/50 via-black/25 to-transparent" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center" style={{ minHeight: '400px' }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={bannerIdx}
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 30 }}
              transition={{ duration: 0.5 }}
              className="max-w-lg py-16"
            >
              <Badge className="inline-flex items-center gap-1.5 bg-yellow-400/20 text-yellow-300 text-sm font-bold px-3 py-1 rounded-full mb-4 border border-yellow-400/30">
                <Tag className="w-3.5 h-3.5" /> MEGA SALE
              </Badge>
              <h1 className="text-4xl sm:text-5xl font-extrabold text-white leading-tight mb-3 tracking-tight">{banner.title}</h1>
              <p className="text-white/80 text-lg mb-8">{banner.subtitle}</p>
              <div className="flex gap-3 flex-wrap">
                <Button
                  className="bg-yellow-400 text-surface-900 hover:bg-yellow-300 font-bold shadow-lg shadow-yellow-400/20"
                  onClick={() => onNavigate('/products')}
                >
                  {banner.cta} <ArrowRight className="w-4 h-4" />
                </Button>
                {isAuthenticated ? (
                  <Button variant="outline" className="border-white/20 text-white hover:bg-white/10 backdrop-blur-sm" onClick={() => onNavigate('/cart')}>
                    <ShoppingCart className="w-4 h-4" /> My Cart
                  </Button>
                ) : (
                  <Button variant="outline" className="border-white/20 text-white hover:bg-white/10 backdrop-blur-sm" onClick={() => onNavigate('/register')}>
                    Create Account
                  </Button>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
          {BANNERS.map((_, i) => (
            <button key={i} onClick={() => setBannerIdx(i)} className={`h-1.5 rounded-full transition-all duration-300 ${i === bannerIdx ? 'bg-yellow-400 w-6' : 'bg-white/40 w-1.5 hover:bg-white/60'}`} />
          ))}
        </div>
      </section>

      {/* Trust Bar */}
      <motion.section
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: '-50px' }}
        variants={sectionVariants}
        className="bg-white dark:bg-surface-900 border-b border-surface-100 dark:border-surface-800"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { icon: Truck, title: 'Free Delivery', desc: 'Orders above Rs.500' },
              { icon: Shield, title: 'Secure Payments', desc: 'UPI, Card & COD' },
              { icon: RotateCcw, title: '7-Day Returns', desc: 'Easy return policy' },
              { icon: Zap, title: 'Fast Delivery', desc: '2-3 business days' },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-center gap-3 group">
                <div className="w-10 h-10 bg-brand-50 dark:bg-brand-900/30 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:bg-brand-100 dark:group-hover:bg-brand-900/50 transition-colors">
                  <Icon className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                </div>
                <div>
                  <p className="font-semibold text-surface-900 dark:text-surface-100 text-sm">{title}</p>
                  <p className="text-xs text-surface-500 dark:text-surface-400">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* Category Cards */}
      <motion.section
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: '-50px' }}
        variants={sectionVariants}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-6"
      >
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100 tracking-tight">Shop by Category</h2>
            <p className="text-surface-500 dark:text-surface-400 text-xs mt-0.5">Find what you need</p>
          </div>
          <button onClick={() => onNavigate('/products')} className="flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 font-semibold text-sm transition-colors">
            View All <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {CATEGORY_CARDS.map((cat) => (
            <motion.button
              key={cat.key}
              whileHover={{ scale: 1.04, y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onNavigate(`/products?category=${cat.key}`)}
              className="group relative overflow-hidden rounded-2xl aspect-[4/3] sm:aspect-square shadow-card hover:shadow-card-hover transition-shadow duration-300"
            >
              <img src={cat.img} alt={cat.label} className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" loading="lazy" />
              <div className={`absolute inset-0 bg-gradient-to-t ${cat.color} opacity-70 group-hover:opacity-80 transition-opacity`} />
              <div className="relative h-full flex flex-col items-center justify-center text-white p-2">
                <span className="text-2xl sm:text-3xl mb-1">{cat.icon}</span>
                <span className="text-xs sm:text-sm font-bold text-center leading-tight">{cat.label}</span>
              </div>
            </motion.button>
          ))}
        </div>
      </motion.section>

      {/* Deal of the Day with Countdown */}
      {deals.length > 0 && (
        <motion.section
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-50px' }}
          variants={sectionVariants}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6"
        >
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100 tracking-tight">Deal of the Day</h2>
              <p className="text-surface-500 dark:text-surface-400 text-xs mt-0.5">Grab before they're gone!</p>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-danger-500" />
              <div className="flex items-center gap-1">
                {[
                  { val: pad(timeLeft.hours), label: 'H' },
                  { val: pad(timeLeft.minutes), label: 'M' },
                  { val: pad(timeLeft.seconds), label: 'S' },
                ].map(({ val, label }, i) => (
                  <span key={i} className="flex items-center gap-0.5">
                    <motion.span
                      key={val}
                      initial={{ y: 10, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      className="bg-surface-900 dark:bg-surface-100 text-white dark:text-surface-900 text-sm font-bold px-2 py-1 rounded-lg min-w-[32px] text-center"
                    >{val}</motion.span>
                    <span className="text-[10px] text-surface-400 dark:text-surface-500 font-medium">{label}</span>
                    {i < 2 && <span className="text-surface-300 dark:text-surface-600 mx-0.5">:</span>}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {deals.map((product, idx) => {
              const discount = product.mrp > 0 ? Math.round(((product.mrp - (product.discount_price || product.price)) / product.mrp) * 100) : 0;
              return (
                <motion.button
                  key={product.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05, duration: 0.3 }}
                  onClick={() => onNavigate(`/product/${product.id}`)}
                  className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 overflow-hidden shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300 text-left group"
                >
                  <div className="relative aspect-square bg-surface-50 dark:bg-surface-800">
                    <img src={product.images?.[0]?.url || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=300'} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" onError={(e) => { e.target.src = 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=300'; }} />
                    {discount > 0 && <Badge variant="danger" className="absolute top-2 left-2 text-[10px] font-bold">{discount}% OFF</Badge>}
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-medium text-surface-900 dark:text-surface-100 line-clamp-2 leading-tight">{product.name}</p>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-sm font-bold text-surface-900 dark:text-surface-100">{formatINR(product.discount_price || product.price)}</span>
                      {product.mrp > product.price && <span className="text-[10px] text-surface-400 dark:text-surface-500 line-through">{formatINR(product.mrp)}</span>}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </motion.section>
      )}

      {/* Trending Products Carousel */}
      {trending.length > 0 && (
        <motion.section
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-50px' }}
          variants={sectionVariants}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6"
        >
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100 tracking-tight">Trending Now</h2>
              <p className="text-surface-500 dark:text-surface-400 text-xs mt-0.5">Top rated by customers</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon-sm" onClick={() => scrollTrending('left')}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button variant="outline" size="icon-sm" onClick={() => scrollTrending('right')}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div ref={trendingRef} className="flex gap-4 overflow-x-auto scrollbar-hide pb-2 snap-x snap-mandatory">
            {trending.map((product) => (
              <motion.div
                key={product.id}
                whileHover={{ y: -4 }}
                className="flex-shrink-0 w-44 sm:w-52 snap-start"
              >
                <button onClick={() => onNavigate(`/product/${product.id}`)} className="w-full bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 overflow-hidden shadow-card hover:shadow-card-hover transition-all duration-300 text-left group">
                  <div className="relative aspect-square bg-surface-50 dark:bg-surface-800">
                    <img src={product.images?.[0]?.url || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=300'} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                    <Badge className="absolute top-2 left-2 bg-success-600 text-white text-[10px] font-bold gap-0.5 px-1.5">
                      <Star className="w-2.5 h-2.5 fill-white" /> {Number(product.ratings_average || 0).toFixed(1)}
                    </Badge>
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-medium text-surface-900 dark:text-surface-100 line-clamp-2 leading-tight">{product.name}</p>
                    <p className="text-sm font-bold text-surface-900 dark:text-surface-100 mt-1">{formatINR(product.discount_price || product.price)}</p>
                  </div>
                </button>
              </motion.div>
            ))}
          </div>
        </motion.section>
      )}

      {/* Recently Viewed */}
      {(recommendationsLoading || recentlyViewed.length > 0) && (
        <RecommendationCarousel
          title="Recently Viewed"
          subtitle="Products you browsed recently"
          products={recentlyViewed}
          loading={recommendationsLoading}
          onNavigate={navigate}
        />
      )}

      {/* Recommended for You */}
      {(recommendationsLoading || recommended.length > 0) && (
        <RecommendationCarousel
          title="Recommended for You"
          subtitle="Based on your shopping history and trends"
          products={recommended}
          loading={recommendationsLoading}
          onNavigate={navigate}
        />
      )}

      {/* Featured Products */}
      <motion.section
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: '-50px' }}
        variants={sectionVariants}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-12"
      >
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100 tracking-tight">Featured Products</h2>
            <p className="text-surface-500 dark:text-surface-400 text-xs mt-0.5">Handpicked for you</p>
          </div>
          <button onClick={() => onNavigate('/products')} className="flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 font-semibold text-sm transition-colors">
            View All <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-3 mb-6 scrollbar-hide">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              onClick={() => setCategory(cat.key)}
              className={`flex-shrink-0 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
                category === cat.key
                  ? 'bg-brand-600 text-white shadow-btn'
                  : 'bg-white dark:bg-surface-800 text-surface-600 dark:text-surface-400 border border-surface-200 dark:border-surface-700 hover:border-brand-300 dark:hover:border-brand-600 hover:text-brand-600 dark:hover:text-brand-400'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-20"><p className="text-surface-400 dark:text-surface-500 text-lg">No products found.</p></div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} onNavigate={navigate} />
            ))}
          </div>
        )}
      </motion.section>
    </div>
  );
}
