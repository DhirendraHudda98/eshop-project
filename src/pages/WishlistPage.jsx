import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, ShoppingCart, Trash2, Share2, ArrowRight, MoveRight, Star, Bell, Copy, Check, X, MessageCircle } from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../context/CartContext';

export default function WishlistPage({ onNavigate }) {
  const { items, fetchWishlist, toggleWishlist } = useWishlist();
  const { addToCart } = useCart();
  const { isAuthenticated, user } = useAuth();
  const { addToast } = useToast();
  const [addingIds, setAddingIds] = useState(new Set());
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [sortBy, setSortBy] = useState('newest');

  useEffect(() => { if (isAuthenticated) fetchWishlist(); }, [isAuthenticated, fetchWishlist]);

  const shareUrl = `https://eshop.in/wishlist?user=${user?.id || ''}`;

  const handleAddToCart = async (e, productId) => {
    e.stopPropagation();
    setAddingIds((prev) => new Set(prev).add(productId));
    const result = await addToCart(productId, 1);
    setAddingIds((prev) => {
      const next = new Set(prev);
      next.delete(productId);
      return next;
    });
    if (result.success) addToast('Added to cart!');
  };

  const handleAddAllToCart = async () => {
    for (const item of items) {
      const product = item.products;
      if (product && product.stock > 0) {
        await addToCart(item.product_id, 1);
      }
    }
    addToast('All available items added to cart!');
  };

  const handleShare = async () => {
    const productNames = items.map((i) => i.products?.name).filter(Boolean).join(', ');
    const text = `My EShop Wishlist: ${productNames}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'My EShop Wishlist', text });
      } else {
        await navigator.clipboard.writeText(text);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2000);
      }
    } catch {
      await navigator.clipboard.writeText(text);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      addToast('Failed to copy link', 'error');
    }
  };

  const handleShareWhatsApp = () => {
    window.open(`https://wa.me/?text=Check out my wishlist on EShop! ${shareUrl}`, '_blank');
  };

  const handleShareTwitter = () => {
    window.open(`https://twitter.com/intent/tweet?text=Check out my wishlist on EShop!&url=${shareUrl}`, '_blank');
  };

  const handleShareEmail = () => {
    window.open(`mailto:?subject=My EShop Wishlist&body=Check out my wishlist: ${shareUrl}`, '_blank');
  };

  const handleRemove = async (e, productId, name) => {
    e.stopPropagation();
    await toggleWishlist(productId);
    addToast(`${name} removed from wishlist`, 'info');
  };

  const sortedItems = [...items].sort((a, b) => {
    if (sortBy === 'price-low') return (a.products?.discount_price || a.products?.price || 0) - (b.products?.discount_price || b.products?.price || 0);
    if (sortBy === 'price-high') return (b.products?.discount_price || b.products?.price || 0) - (a.products?.discount_price || a.products?.price || 0);
    if (sortBy === 'rating') return (b.products?.ratings_average || 0) - (a.products?.ratings_average || 0);
    return new Date(b.created_at) - new Date(a.created_at);
  });

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20 flex flex-col items-center justify-center gap-4">
        <div className="bg-surface-100 dark:bg-surface-800 rounded-2xl w-20 h-20 flex items-center justify-center">
          <Heart className="w-10 h-10 text-surface-300 dark:text-surface-600" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-surface-700 dark:text-surface-300">Please log in to view your wishlist</h2>
        <button onClick={() => onNavigate('/login')} className="px-6 py-3 bg-brand-600 text-white rounded-xl font-semibold hover:bg-brand-700 hover:-translate-y-px shadow-btn hover:shadow-btn-hover transition-all duration-200">Login</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">My Wishlist</h1>
            <p className="text-surface-500 dark:text-surface-400 text-sm font-semibold">{items.length} item{items.length !== 1 ? 's' : ''} saved</p>
          </div>
          {items.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm focus:ring-2 focus:ring-brand-500 transition-all duration-200"
              >
                <option value="newest">Newest First</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="rating">Top Rated</option>
              </select>
              <button
                onClick={handleAddAllToCart}
                className="flex items-center gap-1.5 px-4 py-2 bg-brand-600 text-white rounded-xl text-sm font-semibold shadow-btn hover:shadow-btn-hover hover:bg-brand-700 hover:-translate-y-px active:scale-[0.97] transition-all duration-200"
              >
                <MoveRight className="w-4 h-4" /> Add All to Cart
              </button>
              <button
                onClick={handleShare}
                className="flex items-center gap-1.5 px-4 py-2 border border-surface-200 dark:border-surface-700 rounded-xl text-sm font-semibold text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 transition-all duration-200"
              >
                {shareCopied ? <Check className="w-4 h-4 text-success-600 dark:text-success-400" /> : <Share2 className="w-4 h-4" />}
                {shareCopied ? 'Copied!' : 'Share'}
              </button>
              <button
                onClick={() => setShowShareModal(true)}
                className="flex items-center gap-1.5 px-4 py-2 border border-surface-200 dark:border-surface-700 rounded-xl text-sm font-semibold text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 transition-all duration-200"
              >
                <Share2 className="w-4 h-4" />
                Share Wishlist
              </button>
            </div>
          )}
        </motion.div>

        {items.length === 0 ? (
          <div className="text-center py-20 animate-fade-in">
            <div className="bg-surface-100 dark:bg-surface-800 rounded-2xl w-20 h-20 flex items-center justify-center mx-auto mb-4">
              <Heart className="w-10 h-10 text-surface-300 dark:text-surface-600" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-surface-700 dark:text-surface-300 mb-2">Your wishlist is empty</h2>
            <p className="text-surface-400 dark:text-surface-500 text-sm mb-5">Add items you love to your wishlist. Review them anytime.</p>
            <button onClick={() => onNavigate('/products')} className="px-6 py-3 bg-brand-600 text-white rounded-xl font-semibold hover:bg-brand-700 hover:-translate-y-px shadow-btn hover:shadow-btn-hover transition-all duration-200 inline-flex items-center gap-2">
              Browse Products <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 stagger-children">
            {sortedItems.map((item) => {
              const product = item.products;
              if (!product) return null;
              const displayPrice = product.discount_price > 0 ? product.discount_price : product.price;
              const mrp = product.mrp || product.price;
              const discountPct = mrp > displayPrice ? Math.round(((mrp - displayPrice) / mrp) * 100) : 0;
              const image = product.images?.[0]?.url || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=300';
              const isAdding = addingIds.has(item.product_id);
              const outOfStock = product.stock === 0;
              const lowStock = product.stock > 0 && product.stock <= 5;

              return (
                <motion.div
                  key={item.id}
                  whileHover={{ y: -4 }}
                  transition={{ duration: 0.2 }}
                  className={`bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card hover:shadow-card-hover overflow-hidden group transition-all duration-300 hover:-translate-y-1 cursor-pointer ${outOfStock ? 'opacity-80' : ''}`}
                  onClick={() => onNavigate(`/product/${product.id}`)}
                >
                  <div className="relative aspect-square bg-surface-50 dark:bg-surface-950">
                    <img src={image} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" onError={(e) => { e.target.src = 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=300'; }} />
                    {discountPct > 0 && <span className="absolute top-2 left-2 bg-warning-400 text-surface-900 text-[10px] font-bold px-2 py-0.5 rounded shadow-sm">{discountPct}% OFF</span>}
                    {outOfStock && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center backdrop-blur-[2px]">
                        <span className="bg-danger-50 dark:bg-danger-900/30 text-danger-600 dark:text-danger-400 text-xs font-semibold px-3 py-1 rounded-full shadow-lg">Out of Stock</span>
                      </div>
                    )}
                    <button
                      onClick={(e) => handleRemove(e, item.product_id, product.name)}
                      className="absolute top-2 right-2 w-8 h-8 bg-white/90 dark:bg-surface-900/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-sm hover:scale-110 transition-all duration-200"
                    >
                      <Heart className="w-4 h-4 text-danger-500 fill-danger-500" />
                    </button>
                    {lowStock && (
                      <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-warning-500 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow-sm">
                        <Bell className="w-3 h-3" /> Only {product.stock} left
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    {product.brand && <p className="text-[10px] text-surface-400 dark:text-surface-500 font-semibold uppercase tracking-wider">{product.brand}</p>}
                    <p className="font-medium text-surface-900 dark:text-surface-100 text-sm line-clamp-2 leading-snug">{product.name}</p>
                    {product.ratings_average > 0 && (
                      <div className="flex items-center gap-1 mt-1">
                        <div className="flex items-center gap-0.5 bg-success-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                          {Number(product.ratings_average).toFixed(1)} <Star className="w-2.5 h-2.5 fill-white" />
                        </div>
                      </div>
                    )}
                    <div className="flex items-baseline gap-2 mt-1.5">
                      <span className="text-sm font-bold tracking-tight text-surface-900 dark:text-surface-100">{formatINR(displayPrice)}</span>
                      {discountPct > 0 && <span className="text-xs text-surface-400 dark:text-surface-500 line-through">{formatINR(mrp)}</span>}
                    </div>
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={(e) => handleAddToCart(e, item.product_id)}
                        disabled={outOfStock || isAdding}
                        className={`flex-1 flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-semibold transition-all duration-200 active:scale-[0.97] ${
                          outOfStock
                            ? 'bg-surface-100 dark:bg-surface-800 text-surface-400 dark:text-surface-500 cursor-not-allowed'
                            : 'bg-brand-600 text-white hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px'
                        }`}
                      >
                        {isAdding ? (
                          <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <><ShoppingCart className="w-3 h-3" /> {outOfStock ? 'Unavailable' : 'Add to Cart'}</>
                        )}
                      </button>
                      <button
                        onClick={(e) => handleRemove(e, item.product_id, product.name)}
                        className="p-2 border border-surface-200 dark:border-surface-700 rounded-lg text-surface-400 hover:text-danger-500 hover:border-danger-200 dark:hover:border-danger-800 hover:bg-danger-50 dark:hover:bg-danger-900/20 transition-all duration-200"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>

      {/* Share Modal */}
      <AnimatePresence>
        {showShareModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
            onClick={() => setShowShareModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.2 }}
              className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-elevated p-6 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold tracking-tight text-surface-900 dark:text-surface-100">Share Wishlist</h2>
                <button
                  onClick={() => setShowShareModal(false)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition-all duration-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Shareable Link */}
              <div className="mb-5">
                <p className="text-sm font-semibold text-surface-600 dark:text-surface-400 mb-2">Shareable Link</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 px-3 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-surface-50 dark:bg-surface-950 text-sm text-surface-700 dark:text-surface-300 font-mono truncate focus:outline-none"
                  />
                  <button
                    onClick={handleCopyLink}
                    className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 active:scale-[0.97] ${
                      shareCopied
                        ? 'bg-success-50 dark:bg-success-900/30 text-success-600 dark:text-success-400 border border-success-200 dark:border-success-800'
                        : 'bg-brand-600 text-white hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px'
                    }`}
                  >
                    {shareCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {shareCopied ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* Social Share */}
              <div>
                <p className="text-sm font-semibold text-surface-600 dark:text-surface-400 mb-3">Share via</p>
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleShareWhatsApp}
                    className="w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-200 hover:-translate-y-px bg-green-50 dark:bg-green-900/30 text-green-600"
                  >
                    <MessageCircle className="w-5 h-5" />
                  </button>
                  <button
                    onClick={handleShareTwitter}
                    className="w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-200 hover:-translate-y-px bg-sky-50 dark:bg-sky-900/30 text-sky-600"
                  >
                    <Share2 className="w-5 h-5" />
                  </button>
                  <button
                    onClick={handleShareEmail}
                    className="w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-200 hover:-translate-y-px bg-brand-50 dark:bg-brand-900/30 text-brand-600"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="4" width="20" height="16" rx="2" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
