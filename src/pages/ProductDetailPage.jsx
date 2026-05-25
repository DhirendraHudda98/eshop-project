import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShoppingCart, Star, ArrowLeft, Package, Check, Truck, Heart, Share2, Minus, Plus, ZoomIn, Send, Home, ChevronRight, ChevronLeft, X, Zap, Shield, RotateCcw, CreditCard, ThumbsUp, TrendingUp, Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../context/CartContext';
import { ProductDetailSkeleton } from '../components/Skeleton';
import { sanitizeText } from '../lib/validation';
import api from '../lib/api';
import RecommendationCarousel from '../components/RecommendationCarousel';

const RECENTLY_VIEWED_KEY = 'recently_viewed_products';
const MAX_RECENTLY_VIEWED = 10;

// Deterministic translation from valid Supabase UUID back to 24-character hex MongoDB ObjectId
const uuidToMongoId = (uuid) => {
  if (!uuid) return uuid;
  const clean = uuid.replace(/-/g, '');
  if (clean.length !== 32) return uuid;
  return clean.substring(0, 24);
};

const BADGE_STYLES = {
  NEW: 'bg-emerald-500 text-white',
  SALE: 'bg-red-500 text-white',
  TRENDING: 'bg-amber-500 text-white',
};

export default function ProductDetailPage({ productId, onNavigate }) {
  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [zoomStyle, setZoomStyle] = useState({});
  const [isZooming, setIsZooming] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const imageRef = useRef(null);
  const { addToCart } = useCart();
  const { isAuthenticated, user } = useAuth();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const wishlisted = isWishlisted(productId);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [similarProducts, setSimilarProducts] = useState([]);
  const [shareCopied, setShareCopied] = useState(false);
  const [reviewSort, setReviewSort] = useState('newest');
  const [helpfulVoted, setHelpfulVoted] = useState(new Set());
  const [crossCategoryProducts, setCrossCategoryProducts] = useState([]);
  const [frequentlyBoughtTogether, setFrequentlyBoughtTogether] = useState([]);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [selectedBundleItems, setSelectedBundleItems] = useState(new Set());
  const { addToast } = useToast();

  const [recServiceLoaded, setRecServiceLoaded] = useState(false);

  // Ref for images to access in keyboard handler without stale closure
  const imagesRef = useRef([]);

  // Keyboard navigation for lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (e) => {
      const len = imagesRef.current.length;
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      } else if (e.key === 'ArrowLeft' && len > 0) {
        setLightboxIndex((prev) => (prev - 1 + len) % len);
      } else if (e.key === 'ArrowRight' && len > 0) {
        setLightboxIndex((prev) => (prev + 1) % len);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    // Prevent body scroll when lightbox is open
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [lightboxOpen]);

  useEffect(() => {
    const fetchProduct = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/products/${productId}`);
        if (res.success && res.data?.product) {
          const data = res.data.product;
          setProduct(data);
          
          const mappedReviews = (data.reviews || []).map(r => ({
            id: r._id || r.id,
            product_id: productId,
            user_id: r.userId,
            user_name: r.userName,
            rating: r.rating,
            comment: r.comment,
            created_at: r.createdAt || new Date().toISOString()
          }));
          setReviews(mappedReviews);
          setVariants([]); // MongoDB doesn't have variants table, so empty is safe
        } else {
          setProduct(null);
        }
      } catch (err) {
        console.error('Failed to fetch product details:', err);
        setProduct(null);
      } finally {
        setLoading(false);
      }
    };
    if (productId) fetchProduct();
  }, [productId]);

  useEffect(() => {
    if (!product?.id) return;
    try {
      const stored = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) || '[]');
      const filtered = stored.filter((id) => id !== product.id);
      const updated = [product.id, ...filtered].slice(0, MAX_RECENTLY_VIEWED);
      localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(updated));
    } catch { /* ignore */ }
  }, [product?.id]);

  // 1. Track Product View Interaction in Recommendation Service
  useEffect(() => {
    if (!product?.id) return;

    const trackView = async () => {
      try {
        let guestId = localStorage.getItem('guest_id');
        if (!guestId) {
          guestId = 'guest_' + Math.random().toString(36).substring(2, 15);
          localStorage.setItem('guest_id', guestId);
        }

        await api.post('/recommendations/track', {
          productId: product.id,
          eventType: 'view',
          guestId
        });
      } catch (err) {
        console.warn('[ProductDetail] View tracking failed:', err.message);
      }
    };

    trackView();
  }, [product?.id]);

  // 2. Fetch related recommendations (You May Also Like + Frequently Bought Together)
  useEffect(() => {
    if (!productId) return;

    const fetchRecommendations = async () => {
      setRecommendationsLoading(true);
      try {
        const res = await api.get(`/recommendations/related/${productId}`);
        if (res.success && res.data) {
          // Normalize similar products and frequently bought together
          const normalizedRelated = (res.data.related || []).map(p => ({
            ...p,
            id: p.id || p._id
          }));
          const normalizedFBT = (res.data.frequentlyBoughtTogether || []).map(p => ({
            ...p,
            id: p.id || p._id
          }));

          if (normalizedRelated.length > 0) {
            setSimilarProducts(normalizedRelated);
            setRecServiceLoaded(true);
          } else {
            setRecServiceLoaded(false);
          }
          setFrequentlyBoughtTogether(normalizedFBT);

          // Pre-select all FBT items by default
          const initialSet = new Set(normalizedFBT.map(item => item.id));
          setSelectedBundleItems(initialSet);
        } else {
          setRecServiceLoaded(false);
        }
      } catch (err) {
        console.error('[ProductDetail] Failed to load recommendations:', err);
        setRecServiceLoaded(false);
      } finally {
        setRecommendationsLoading(false);
      }
    };

    fetchRecommendations();
  }, [productId]);

  useEffect(() => {
    const loadRecentlyViewed = async () => {
      try {
        const stored = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) || '[]');
        const filtered = stored.filter((id) => id !== productId);
        if (filtered.length === 0) { setRecentlyViewed([]); return; }
        
        const mongoIds = filtered.map(uuidToMongoId);
        const res = await api.get(`/products?ids=${mongoIds.join(',')}`);
        if (res.success && res.data?.products) {
          const data = res.data.products;
          const ordered = filtered.map((id) => data?.find((p) => p.id === id || p._id === id)).filter(Boolean);
          setRecentlyViewed(ordered);
        }
      } catch { setRecentlyViewed([]); }
    };
    loadRecentlyViewed();
  }, [productId]);

  useEffect(() => {
    if (!product?.category || recServiceLoaded) return;
    const fetchSimilar = async () => {
      try {
        const res = await api.get(`/products?category=${product.category}&limit=5`);
        if (res.success && res.data?.products) {
          setSimilarProducts(res.data.products.filter(p => p.id !== product.id).slice(0, 4));
        }
      } catch { setSimilarProducts([]); }
    };
    fetchSimilar();
  }, [product?.category, product?.id, recServiceLoaded]);

  // Cross-category recommendations (trending from other categories)
  useEffect(() => {
    if (!product?.category) return;
    const fetchCrossCategory = async () => {
      try {
        const res = await api.get(`/products?limit=10`);
        if (res.success && res.data?.products) {
          setCrossCategoryProducts(res.data.products.filter(p => p.category !== product.category).slice(0, 4));
        }
      } catch { setCrossCategoryProducts([]); }
    };
    fetchCrossCategory();
  }, [product?.category, product?.id]);

  const handleSubmitReview = async () => {
    if (!isAuthenticated || reviewRating === 0 || !reviewComment.trim()) return;
    const sanitizedComment = sanitizeText(reviewComment, 1000);
    if (sanitizedComment.length < 3) {
      addToast('Review must be at least 3 characters', 'warning');
      return;
    }
    setReviewSubmitting(true);
    try {
      const res = await api.post(`/products/${productId}/reviews`, {
        rating: reviewRating,
        comment: sanitizedComment
      });
      if (res.success && res.data?.product) {
        setReviewRating(0);
        setReviewComment('');
        const data = res.data.product;
        // Reload mapped reviews
        const mappedReviews = (data.reviews || []).map(r => ({
          id: r._id || r.id,
          product_id: productId,
          user_id: r.userId,
          user_name: r.userName,
          rating: r.rating,
          comment: r.comment,
          created_at: r.createdAt || new Date().toISOString()
        }));
        setReviews(mappedReviews);
        // Also update local ratings if present
        if (product) {
          setProduct(prev => ({
            ...prev,
            ratings: data.ratings || prev.ratings,
            ratings_average: data.ratings?.average || prev.ratings_average,
            ratings_count: data.ratings?.count || prev.ratings_count
          }));
        }
        addToast('Review submitted successfully!', 'success');
      }
    } catch (err) {
      console.error('Failed to submit review:', err);
      addToast('Failed to submit review', 'error');
    }
    setReviewSubmitting(false);
  };

  const handleHelpful = async (reviewId) => {
    if (helpfulVoted.has(reviewId)) return;
    const review = reviews.find((r) => r.id === reviewId);
    if (!review) return;
    const newCount = (review.helpful_count || 0) + 1;
    await supabase.from('product_reviews').update({ helpful_count: newCount }).eq('id', reviewId);
    setReviews((prev) => prev.map((r) => r.id === reviewId ? { ...r, helpful_count: newCount } : r));
    setHelpfulVoted((prev) => new Set(prev).add(reviewId));
    addToast('Thanks for your feedback!', 'info');
  };

  const sortedReviews = [...reviews].sort((a, b) => {
    if (reviewSort === 'helpful') return (b.helpful_count || 0) - (a.helpful_count || 0);
    if (reviewSort === 'highest') return b.rating - a.rating;
    if (reviewSort === 'lowest') return a.rating - b.rating;
    return new Date(b.created_at) - new Date(a.created_at);
  });

  const ratingBreakdown = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((r) => r.rating === star).length,
    pct: reviews.length > 0 ? Math.round((reviews.filter((r) => r.rating === star).length / reviews.length) * 100) : 0,
  }));

  const handleShare = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
  };

  const handleAddToCart = async () => {
    if (!isAuthenticated) { onNavigate('/login'); return; }
    setAdding(true);
    const result = await addToCart(product.id, quantity);
    setAdding(false);
    if (result.success) { setAdded(true); setTimeout(() => setAdded(false), 2500); }
  };

  const handleBuyNow = async () => {
    if (!isAuthenticated) { onNavigate('/login'); return; }
    setAdding(true);
    const result = await addToCart(product.id, quantity);
    setAdding(false);
    if (result.success) onNavigate('/cart');
  };

  const handleWishlist = async () => {
    if (!isAuthenticated) { onNavigate('/login'); return; }
    await toggleWishlist(product.id);
  };

  const handleMouseMove = useCallback((e) => {
    if (!imageRef.current) return;
    const rect = imageRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomStyle({
      transformOrigin: `${x}% ${y}%`,
      transform: 'scale(2.5)',
    });
  }, []);

  const handleMouseEnter = () => setIsZooming(true);
  const handleMouseLeave = () => { setIsZooming(false); setZoomStyle({}); };

  if (loading) return <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20"><div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"><ProductDetailSkeleton /></div></div>;
  if (!product) return <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20 flex flex-col items-center justify-center"><p className="text-surface-500 dark:text-surface-400 text-lg mb-4">Product not found</p><button onClick={() => onNavigate('/products')} className="text-brand-600 dark:text-brand-400 hover:underline">Browse products</button></div>;

  const images = product.images?.length > 0 ? product.images : [{ url: 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=600', alt: product.name }];
  // Keep ref in sync for keyboard handler
  imagesRef.current = images;

  const displayPrice = selectedVariant?.price_override || (product.discount_price > 0 ? product.discount_price : product.price);
  const mrp = product.mrp || product.price;
  const discountPct = mrp > displayPrice ? Math.round(((mrp - displayPrice) / mrp) * 100) : 0;
  const savings = mrp - displayPrice;

  const lightboxPrev = () => setLightboxIndex((prev) => (prev - 1 + images.length) % images.length);
  const lightboxNext = () => setLightboxIndex((prev) => (prev + 1) % images.length);

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Breadcrumbs */}
        <nav className="flex items-center gap-1.5 text-sm text-surface-500 dark:text-surface-400 mb-5 animate-fade-in">
          <button onClick={() => onNavigate('/')} className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors flex items-center gap-1">
            <Home className="w-3.5 h-3.5" /> Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-surface-300 dark:text-surface-600" />
          <button onClick={() => onNavigate('/products')} className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors">Products</button>
          <ChevronRight className="w-3.5 h-3.5 text-surface-300 dark:text-surface-600" />
          {product.category && (
            <>
              <button onClick={() => onNavigate(`/products?category=${product.category}`)} className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors capitalize">{product.category}</button>
              <ChevronRight className="w-3.5 h-3.5 text-surface-300 dark:text-surface-600" />
            </>
          )}
          <span className="text-surface-900 dark:text-surface-100 font-medium truncate max-w-[200px]">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-fade-in-up">
          {/* Image Gallery */}
          <div className="space-y-3">
            <div
              ref={imageRef}
              className="relative aspect-square bg-white dark:bg-surface-900 rounded-2xl overflow-hidden border border-surface-200/80 dark:border-surface-800 cursor-zoom-in shadow-card"
              onMouseMove={handleMouseMove}
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
              onClick={() => { setLightboxIndex(activeImage); setLightboxOpen(true); }}
            >
              {!imgLoaded && (
                <div className="absolute inset-0 animate-shimmer bg-gradient-to-r from-surface-100 via-surface-50 to-surface-100 dark:from-surface-800 dark:via-surface-900 dark:to-surface-800 bg-[length:200%_100%]" />
              )}
              <img
                src={images[activeImage]?.url}
                alt={product.name}
                className={`w-full h-full object-cover transition-transform duration-150 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
                style={isZooming ? zoomStyle : {}}
                loading="lazy"
                onLoad={() => setImgLoaded(true)}
              />
              {!isZooming && (
                <div className="absolute bottom-3 right-3 bg-black/50 text-white text-[10px] font-medium px-2.5 py-1 rounded-lg flex items-center gap-1 backdrop-blur-sm">
                  <ZoomIn className="w-3 h-3" /> Click to enlarge
                </div>
              )}
              {product.badge && (
                <span className={`absolute top-3 left-3 text-[11px] font-bold px-3 py-1 rounded-lg shadow-card ${BADGE_STYLES[product.badge]}`}>
                  {product.badge}
                </span>
              )}
            </div>
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {images.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => { setActiveImage(i); setImgLoaded(false); }}
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden flex-shrink-0 transition-all duration-200 ${i === activeImage ? 'ring-2 ring-brand-500 shadow-card' : 'border border-surface-200/80 dark:border-surface-800 hover:border-surface-400 dark:hover:border-surface-500'
                      }`}
                  >
                    <img src={img.url} alt={img.alt} className="w-full h-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Info */}
          <div className="space-y-5">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs text-surface-500 dark:text-surface-400 uppercase tracking-wide font-semibold bg-surface-100 dark:bg-surface-800 px-2.5 py-1 rounded-full capitalize">{product.category}</span>
                {product.subcategory && <span className="text-xs text-surface-500 dark:text-surface-400 capitalize">{product.subcategory.replace(/-/g, ' ')}</span>}
                {product.brand && <span className="text-xs text-surface-500 dark:text-surface-400">by <span className="font-semibold text-surface-600 dark:text-surface-400">{product.brand}</span></span>}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-surface-900 dark:text-surface-100 leading-tight">{product.name}</h1>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 bg-green-600 text-white text-sm font-bold px-2 py-0.5 rounded">
                {Number(product.ratings_average || 0).toFixed(1)} <Star className="w-3 h-3 fill-white" />
              </div>
              <span className="text-sm text-surface-500 dark:text-surface-400">{product.ratings_count || 0} ratings</span>
              {product.ratings_count > 50 && <span className="text-xs text-success-600 dark:text-success-500 font-semibold bg-success-50 dark:bg-success-900/20 px-2 py-0.5 rounded-full">Popular</span>}
            </div>

            {/* Price block */}
            <div className="bg-surface-50 dark:bg-surface-800 rounded-2xl p-5">
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-extrabold tracking-tight text-surface-900 dark:text-surface-100">{formatINR(displayPrice)}</span>
                {discountPct > 0 && (
                  <>
                    <span className="text-lg text-surface-500 dark:text-surface-400 line-through">{formatINR(mrp)}</span>
                    <span className="text-sm bg-green-100 text-green-700 font-bold px-2.5 py-0.5 rounded-lg">{discountPct}% off</span>
                  </>
                )}
              </div>
              {savings > 0 && <p className="text-success-600 dark:text-success-500 text-sm font-semibold mt-1.5">You save {formatINR(savings)} on this order!</p>}
              <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">Inclusive of all taxes</p>
            </div>

            {/* Variants */}
            {variants.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-surface-700 dark:text-surface-300 mb-2">Available Variants</p>
                <div className="flex flex-wrap gap-2">
                  {variants.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setSelectedVariant(v)}
                      className={`px-4 py-2 rounded-xl text-sm border transition-all duration-200 ${selectedVariant?.id === v.id
                          ? 'border-brand-600 dark:border-brand-400 bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 font-medium shadow-card-hover'
                          : 'border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-600 dark:text-surface-400 hover:border-surface-400 dark:hover:border-surface-500'
                        }`}
                    >
                      {v.name}
                      {v.price_override && <span className="ml-1 text-xs">({formatINR(v.price_override)})</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="text-surface-600 dark:text-surface-400 leading-relaxed text-sm">{product.description}</p>

            {/* Stock */}
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-surface-500 dark:text-surface-400" />
              <span className={`text-sm font-semibold ${product.stock > 10 ? 'text-success-600 dark:text-success-500' : product.stock > 0 ? 'text-warning-600 dark:text-warning-500' : 'text-danger-600 dark:text-danger-500'}`}>
                {product.stock > 10 ? 'In Stock' : product.stock > 0 ? `Only ${product.stock} left - order soon!` : 'Out of Stock'}
              </span>
            </div>

            {/* Quantity + Add to Cart + Buy Now */}
            {product.stock > 0 && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-surface-600 dark:text-surface-400">Qty:</span>
                  <div className="flex items-center border border-surface-200/80 dark:border-surface-800 rounded-xl overflow-hidden bg-white dark:bg-surface-900 shadow-card">
                    <button onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="w-10 h-10 text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 transition-all duration-200 flex items-center justify-center font-semibold"><Minus className="w-4 h-4" /></button>
                    <span className="w-10 text-center text-sm font-semibold text-surface-900 dark:text-surface-100 border-x border-surface-200/80 dark:border-surface-800">{quantity}</span>
                    <button onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))} className="w-10 h-10 text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 transition-all duration-200 flex items-center justify-center font-semibold"><Plus className="w-4 h-4" /></button>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={handleAddToCart} disabled={adding} className={`flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl font-semibold text-sm transition-all duration-200 active:scale-[0.97] ${added ? 'bg-green-500 text-white shadow-btn' : 'bg-brand-600 text-white hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px'}`}>
                    {added ? <><Check className="w-5 h-5" /> Added to Cart!</> : adding ? 'Adding...' : <><ShoppingCart className="w-5 h-5" /> Add to Cart</>}
                  </button>
                  <button onClick={handleBuyNow} disabled={adding} className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl font-semibold text-sm bg-amber-500 text-white hover:bg-amber-600 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97]">
                    <Zap className="w-5 h-5" /> Buy Now
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={handleWishlist} className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium transition-all duration-200 ${wishlisted ? 'border-red-200 bg-red-50 text-red-600' : 'border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800'}`}>
                    <Heart className={`w-4 h-4 transition-all duration-200 ${wishlisted ? 'text-red-500 fill-red-500' : ''}`} /> {wishlisted ? 'Wishlisted' : 'Wishlist'}
                  </button>
                  <button onClick={handleShare} className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium transition-all duration-200 ${shareCopied ? 'border-green-200 bg-green-50 text-green-600' : 'border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800'}`}>
                    {shareCopied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />} {shareCopied ? 'Copied!' : 'Share'}
                  </button>
                </div>
              </div>
            )}

            {/* Delivery info */}
            <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-5 space-y-3">
              <div className="flex items-center gap-3 text-sm text-surface-600 dark:text-surface-400">
                <div className="w-8 h-8 bg-brand-50 dark:bg-brand-900/30 rounded-lg flex items-center justify-center flex-shrink-0"><Truck className="w-4 h-4 text-brand-600 dark:text-brand-400" /></div>
                <div><span className="font-semibold text-surface-900 dark:text-surface-100">Free Delivery</span> on orders above Rs.500</div>
              </div>
              <div className="flex items-center gap-3 text-sm text-surface-600 dark:text-surface-400">
                <div className="w-8 h-8 bg-success-50 dark:bg-success-900/20 rounded-lg flex items-center justify-center flex-shrink-0"><RotateCcw className="w-4 h-4 text-success-600 dark:text-success-500" /></div>
                <div><span className="font-semibold text-surface-900 dark:text-surface-100">7-Day Easy Returns</span> No questions asked</div>
              </div>
              <div className="flex items-center gap-3 text-sm text-surface-600 dark:text-surface-400">
                <div className="w-8 h-8 bg-brand-50 dark:bg-brand-900/30 rounded-lg flex items-center justify-center flex-shrink-0"><Shield className="w-4 h-4 text-brand-600 dark:text-brand-400" /></div>
                <div><span className="font-semibold text-surface-900 dark:text-surface-100">Genuine Products</span> with brand warranty</div>
              </div>
              <div className="flex items-center gap-3 text-sm text-surface-600 dark:text-surface-400">
                <div className="w-8 h-8 bg-warning-50 dark:bg-warning-900/20 rounded-lg flex items-center justify-center flex-shrink-0"><CreditCard className="w-4 h-4 text-warning-600 dark:text-warning-500" /></div>
                <div><span className="font-semibold text-surface-900 dark:text-surface-100">Secure Payments</span> UPI, Cards, COD</div>
              </div>
            </div>

            {product.tags?.length > 0 && (
              <div className="flex flex-wrap gap-2">{product.tags.map((tag) => (<span key={tag} className="text-xs bg-surface-100 dark:bg-surface-800 text-surface-500 dark:text-surface-400 px-2.5 py-1 rounded-full">{tag}</span>))}</div>
            )}
          </div>
        </div>

        {/* Reviews */}
        <motion.div
          className="mt-12 animate-fade-in-up"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-50px' }}
          transition={{ duration: 0.5 }}
        >
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-1.5 h-6 bg-brand-600 rounded-full" />
              <h2 className="text-lg font-bold tracking-tight text-surface-900 dark:text-surface-100">Ratings & Reviews</h2>
            </div>
            {reviews.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-green-600 text-white text-sm font-bold px-2.5 py-1 rounded">
                  {Number(product.ratings_average || 0).toFixed(1)} <Star className="w-3.5 h-3.5 fill-white" />
                </div>
                <span className="text-sm text-surface-500 dark:text-surface-400">{reviews.length} reviews</span>
              </div>
            )}
          </div>

          {/* Rating Breakdown */}
          {reviews.length > 0 && (
            <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-5 mb-5">
              <div className="flex flex-col sm:flex-row gap-6">
                <div className="text-center sm:text-left flex-shrink-0">
                  <p className="text-5xl font-extrabold text-surface-900 dark:text-surface-100">{Number(product.ratings_average || 0).toFixed(1)}</p>
                  <div className="flex items-center gap-0.5 justify-center sm:justify-start mt-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star key={s} className={`w-5 h-5 transition-all duration-200 ${s <= Math.round(product.ratings_average || 0) ? 'text-amber-400 fill-amber-400' : 'text-surface-200 dark:text-surface-700'}`} />
                    ))}
                  </div>
                  <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">{reviews.length} reviews</p>
                </div>
                <div className="flex-1 space-y-1.5">
                  {ratingBreakdown.map(({ star, count, pct }) => (
                    <div key={star} className="flex items-center gap-2">
                      <span className="text-xs text-surface-600 dark:text-surface-400 w-3 text-right">{star}</span>
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      <div className="flex-1 h-2 bg-surface-100 dark:bg-surface-800 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs text-surface-500 dark:text-surface-400 w-8 text-right">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Review Sort */}
          {reviews.length > 1 && (
            <div className="flex items-center gap-2 mb-4">
              <span className="text-sm text-surface-500 dark:text-surface-400">Sort by:</span>
              {[
                { key: 'newest', label: 'Newest' },
                { key: 'helpful', label: 'Most Helpful' },
                { key: 'highest', label: 'Highest Rated' },
                { key: 'lowest', label: 'Lowest Rated' },
              ].map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setReviewSort(key)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-all duration-200 ${reviewSort === key ? 'bg-brand-600 text-white shadow-btn' : 'border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800'
                    }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {reviews.length > 0 && (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 stagger-children">
              {sortedReviews.map((review) => (
                <div key={review.id} className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card hover:shadow-card-hover p-4 transition-all duration-200">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 bg-brand-50 dark:bg-brand-900/40 rounded-full flex items-center justify-center text-brand-700 dark:text-brand-300 font-semibold text-sm">{review.user_name?.[0]?.toUpperCase()}</div>
                      <span className="font-semibold text-surface-900 dark:text-surface-100 text-sm">{review.user_name}</span>
                    </div>
                    <div className="flex items-center gap-1 bg-green-600 text-white text-xs font-bold px-1.5 py-0.5 rounded">{review.rating} <Star className="w-2.5 h-2.5 fill-white" /></div>
                  </div>
                  <p className="text-surface-600 dark:text-surface-400 text-sm leading-relaxed">{review.comment}</p>
                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-surface-100 dark:border-surface-800">
                    <button
                      onClick={() => handleHelpful(review.id)}
                      disabled={helpfulVoted.has(review.id)}
                      className={`flex items-center gap-1 text-xs font-medium transition-all duration-200 ${helpfulVoted.has(review.id) ? 'text-brand-600 dark:text-brand-400' : 'text-surface-500 dark:text-surface-400 hover:text-brand-600 dark:hover:text-brand-400'
                        }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      Helpful {review.helpful_count > 0 && `(${review.helpful_count})`}
                    </button>
                    <span className="text-[10px] text-surface-500 dark:text-surface-400">{new Date(review.created_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isAuthenticated && (
            <div className="mt-6 bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-1.5 h-6 bg-brand-600 rounded-full" />
                <h3 className="text-lg font-bold tracking-tight text-surface-900 dark:text-surface-100">Write a Review</h3>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1 block">Rating</label>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className="p-0.5 transition-all duration-200 hover:scale-110"
                      >
                        <Star className={`w-6 h-6 transition-colors ${star <= reviewRating ? 'text-amber-400 fill-amber-400' : 'text-surface-300 dark:text-surface-600'}`} />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1 block">Your Review</label>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    rows={3}
                    placeholder="Share your experience with this product..."
                    className="w-full border border-surface-200/80 dark:border-surface-800 rounded-xl px-3 py-2.5 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-500 dark:placeholder:text-surface-400 bg-white dark:bg-surface-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent resize-none transition-all duration-200"
                  />
                </div>
                <button
                  onClick={handleSubmitReview}
                  disabled={reviewSubmitting || reviewRating === 0 || !reviewComment.trim()}
                  className="flex items-center gap-2 px-5 py-2.5 bg-brand-600 text-white text-sm font-semibold rounded-xl hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-btn"
                >
                  <Send className="w-4 h-4" />
                  {reviewSubmitting ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </div>
          )}
        </motion.div>

        {/* Recently Viewed */}
        {recentlyViewed.length > 0 && (
          <motion.div
            className="mt-12"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-50px' }}
            transition={{ duration: 0.5 }}
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="w-1.5 h-6 bg-brand-600 rounded-full" />
              <h2 className="text-lg font-bold tracking-tight text-surface-900 dark:text-surface-100">Recently Viewed</h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 stagger-children">
              {recentlyViewed.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onNavigate(`/product/${p.id}`)}
                  className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200/80 dark:border-surface-800 overflow-hidden text-left shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-200 group"
                >
                  <div className="relative aspect-square bg-surface-50 dark:bg-surface-800">
                    <img src={p.images?.[0]?.url || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=300'} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-medium text-surface-900 dark:text-surface-100 line-clamp-2">{p.name}</p>
                    <p className="text-sm font-bold text-surface-900 dark:text-surface-100 mt-1">{formatINR(p.discount_price > 0 ? p.discount_price : p.price)}</p>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {/* Frequently Bought Together (FBT) Bundle Widget */}
        {frequentlyBoughtTogether.length > 0 && product && (
          <motion.div
            className="mt-12 bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 p-6 shadow-card"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-50px' }}
            transition={{ duration: 0.5 }}
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="w-1.5 h-6 bg-brand-600 rounded-full" />
              <div>
                <h2 className="text-lg font-bold tracking-tight text-surface-900 dark:text-surface-100">Frequently Bought Together</h2>
                <p className="text-surface-500 dark:text-surface-400 text-xs">Buy them together and save time</p>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row items-center gap-8 justify-between">
              {/* Product Bundle Row */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 flex-1">
                {/* Main Product */}
                <div className="flex flex-col items-center max-w-[150px] text-center">
                  <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden border border-surface-200 dark:border-surface-800 bg-surface-50 dark:bg-surface-800">
                    <img src={product.images?.[0]?.url || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=300'} alt={product.name} className="w-full h-full object-cover" />
                  </div>
                  <span className="text-xs font-semibold text-surface-900 dark:text-surface-100 mt-2 truncate w-full">{product.name}</span>
                  <span className="text-xs font-bold text-brand-600 dark:text-brand-400 mt-1">{formatINR(product.discount_price > 0 ? product.discount_price : product.price)}</span>
                </div>

                {frequentlyBoughtTogether.map((item) => {
                  const isSelected = selectedBundleItems.has(item.id);
                  const price = item.discount_price > 0 ? item.discount_price : item.price;
                  return (
                    <div key={item.id} className="flex items-center gap-4">
                      <div className="text-2xl font-bold text-surface-300 dark:text-surface-700">+</div>
                      <div
                        className={`flex flex-col items-center max-w-[150px] text-center cursor-pointer transition-all ${isSelected ? 'opacity-100' : 'opacity-40 hover:opacity-60'}`}
                        onClick={() => {
                          const newSet = new Set(selectedBundleItems);
                          if (newSet.has(item.id)) newSet.delete(item.id);
                          else newSet.add(item.id);
                          setSelectedBundleItems(newSet);
                        }}
                      >
                        <div className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden border bg-surface-50 dark:bg-surface-800 transition-all ${isSelected ? 'border-brand-500 shadow-md ring-2 ring-brand-500/25' : 'border-surface-200 dark:border-surface-800'}`}>
                          <img src={item.images?.[0]?.url || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=300'} alt={item.name} className="w-full h-full object-cover" />
                          <div className={`absolute top-1.5 left-1.5 w-4 h-4 rounded border flex items-center justify-center ${isSelected ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-surface-300'}`}>
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-surface-900 dark:text-surface-100 mt-2 truncate w-full">{item.name}</span>
                        <span className="text-xs font-bold text-brand-600 dark:text-brand-400 mt-1">{formatINR(price)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bundle Checkout Box */}
              <div className="w-full lg:w-auto min-w-[280px] bg-surface-50 dark:bg-surface-800 rounded-2xl p-5 border border-surface-200/80 dark:border-surface-800 flex flex-col justify-center">
                <p className="text-xs text-surface-500 dark:text-surface-400 font-medium">Selected Bundle price</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-extrabold text-surface-900 dark:text-surface-100">
                    {formatINR(
                      (product.discount_price > 0 ? product.discount_price : product.price) +
                      frequentlyBoughtTogether
                        .filter(item => selectedBundleItems.has(item.id))
                        .reduce((sum, item) => sum + (item.discount_price > 0 ? item.discount_price : item.price), 0)
                    )}
                  </span>
                </div>
                <p className="text-[10px] text-surface-400 dark:text-surface-500 mt-0.5">For {1 + selectedBundleItems.size} items</p>

                <button
                  className="w-full mt-4 font-bold py-2.5 rounded-xl bg-brand-600 text-white hover:bg-brand-700 active:scale-95 transition-all text-sm font-semibold flex items-center justify-center gap-1.5"
                  onClick={async () => {
                    if (!isAuthenticated) { onNavigate('/login'); return; }
                    try {
                      // Add main product
                      await addToCart(product.id || product._id, 1);
                      // Add each selected bundle item
                      const promises = frequentlyBoughtTogether
                        .filter(item => selectedBundleItems.has(item.id))
                        .map(item => addToCart(item.id, 1));
                      await Promise.all(promises);
                      addToast('Added bundle items to cart!', 'success');
                    } catch (err) {
                      addToast('Failed to add bundle to cart', 'error');
                    }
                  }}
                >
                  <ShoppingCart className="w-4 h-4" /> Add Bundle to Cart
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* Similar Products */}
        {similarProducts.length > 0 && (
          <RecommendationCarousel
            title="You May Also Like"
            subtitle={`More products in ${product.category}`}
            products={similarProducts}
            loading={recommendationsLoading}
            onNavigate={onNavigate}
          />
        )}

        {/* Cross-Category Recommendations */}
        {crossCategoryProducts.length > 0 && (
          <motion.div
            className="mt-12"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-50px' }}
            transition={{ duration: 0.5 }}
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="w-1.5 h-6 bg-amber-500 rounded-full" />
              <div>
                <h2 className="text-lg font-bold tracking-tight text-surface-900 dark:text-surface-100">Customers Also Liked</h2>
                <p className="text-surface-500 dark:text-surface-400 text-xs">Top rated from other categories</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5 stagger-children">
              {crossCategoryProducts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onNavigate(`/product/${p.id}`)}
                  className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200/80 dark:border-surface-800 overflow-hidden text-left shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-200 group"
                >
                  <div className="relative aspect-square bg-surface-50 dark:bg-surface-800">
                    <img src={p.images?.[0]?.url || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=300'} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                    <div className="absolute top-2 left-2 flex items-center gap-0.5 bg-green-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                      {Number(p.ratings_average).toFixed(1)} <Star className="w-2.5 h-2.5 fill-white" />
                    </div>
                    <span className="absolute top-2 right-2 text-[9px] font-medium bg-white/90 dark:bg-surface-900/90 text-surface-600 dark:text-surface-400 px-1.5 py-0.5 rounded capitalize">{p.category}</span>
                  </div>
                  <div className="p-4">
                    <p className="text-sm font-medium text-surface-900 dark:text-surface-100 line-clamp-2">{p.name}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-sm font-bold text-surface-900 dark:text-surface-100">{formatINR(p.discount_price > 0 ? p.discount_price : p.price)}</span>
                      {p.mrp > p.price && <span className="text-[10px] text-surface-500 dark:text-surface-400 line-through">{formatINR(p.mrp)}</span>}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* Image Lightbox Modal */}
      <AnimatePresence>
        {lightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex items-center justify-center"
            onClick={() => setLightboxOpen(false)}
          >
            {/* Close button */}
            <motion.button
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.2, delay: 0.1 }}
              onClick={() => setLightboxOpen(false)}
              className="absolute top-4 right-4 z-10 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors duration-200"
            >
              <X className="w-5 h-5" />
            </motion.button>

            {/* Previous arrow */}
            {images.length > 1 && (
              <motion.button
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2, delay: 0.15 }}
                onClick={(e) => { e.stopPropagation(); lightboxPrev(); }}
                className="absolute left-3 sm:left-6 z-10 w-11 h-11 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors duration-200"
              >
                <ChevronLeft className="w-6 h-6" />
              </motion.button>
            )}

            {/* Next arrow */}
            {images.length > 1 && (
              <motion.button
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2, delay: 0.15 }}
                onClick={(e) => { e.stopPropagation(); lightboxNext(); }}
                className="absolute right-3 sm:right-6 z-10 w-11 h-11 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors duration-200"
              >
                <ChevronRight className="w-6 h-6" />
              </motion.button>
            )}

            {/* Main image */}
            <motion.div
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center max-h-[85vh] px-14 sm:px-20 pointer-events-none"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={images[lightboxIndex]?.url}
                alt={images[lightboxIndex]?.alt || product.name}
                className="max-h-[85vh] max-w-full object-contain rounded-lg select-none"
              />
              {/* Image counter */}
              {images.length > 1 && (
                <p className="text-white/60 text-xs font-medium mt-3">
                  {lightboxIndex + 1} / {images.length}
                </p>
              )}
            </motion.div>

            {/* Thumbnail strip */}
            {images.length > 1 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                transition={{ duration: 0.25, delay: 0.2 }}
                className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 px-3 py-2 bg-black/40 rounded-xl backdrop-blur-sm"
                onClick={(e) => e.stopPropagation()}
              >
                {images.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setLightboxIndex(i)}
                    className={`w-12 h-12 rounded-lg overflow-hidden flex-shrink-0 transition-all duration-200 ${i === lightboxIndex ? 'ring-2 ring-brand-500 scale-105' : 'opacity-50 hover:opacity-80'
                      }`}
                  >
                    <img src={img.url} alt={img.alt} className="w-full h-full object-cover" loading="lazy" />
                  </button>
                ))}
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
