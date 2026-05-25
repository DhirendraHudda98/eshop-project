import { motion } from 'framer-motion';
import { ShoppingCart, Star, Heart, Eye } from 'lucide-react';
import { useCart, formatINR } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import { useState } from 'react';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

const BADGE_MAP = {
  NEW: 'success',
  SALE: 'danger',
  TRENDING: 'warning',
};

export default function ProductCard({ product, onNavigate }) {
  const { addToCart } = useCart();
  const { isAuthenticated } = useAuth();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const wishlisted = isWishlisted(product.id);

  const handleAddToCart = async (e) => {
    e.stopPropagation();
    if (!isAuthenticated) { onNavigate('/login'); return; }
    setAdding(true);
    const result = await addToCart(product.id, 1);
    setAdding(false);
    if (result.success) { setAdded(true); setTimeout(() => setAdded(false), 2500); }
  };

  const handleWishlist = async (e) => {
    e.stopPropagation();
    if (!isAuthenticated) { onNavigate('/login'); return; }
    await toggleWishlist(product.id);
  };

  const handleQuickView = (e) => {
    e.stopPropagation();
    onNavigate(`/product/${product.id}`);
  };

  const image = product.images?.[0]?.url || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=400';
  const price = product.discount_price > 0 ? product.discount_price : product.price;
  const mrp = product.mrp || product.price;
  const discountPct = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      whileHover={{ y: -6 }}
      transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
      onClick={() => onNavigate(`/product/${product.id}`)}
      className="group rounded-2xl overflow-hidden border border-surface-200/80 dark:border-surface-800 bg-white dark:bg-surface-900 cursor-pointer shadow-card hover:shadow-card-hover transition-shadow duration-300"
    >
      <div className="relative aspect-square bg-surface-50 dark:bg-surface-800 overflow-hidden">
        {!imgLoaded && (
          <div className="absolute inset-0 animate-shimmer bg-gradient-to-r from-surface-100 via-surface-50 to-surface-100 dark:from-surface-800 dark:via-surface-700 dark:to-surface-800 bg-[length:200%_100%]" />
        )}
        <motion.img
          src={image}
          alt={product.name}
          className={`w-full h-full object-cover transition-all duration-700 ${imgLoaded ? 'opacity-100' : 'opacity-0'} group-hover:scale-110`}
          loading="lazy"
          onLoad={() => setImgLoaded(true)}
          onError={(e) => { e.target.src = 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=400'; }}
        />

        {discountPct > 0 && (
          <Badge variant="danger" className="absolute top-2.5 left-2.5 text-[10px] font-bold">
            {discountPct}% OFF
          </Badge>
        )}

        {product.badge && (
          <Badge variant={BADGE_MAP[product.badge] || 'default'} className="absolute top-2.5 left-2.5 text-[10px] font-bold" style={discountPct > 0 ? { left: '4.5rem' } : {}}>
            {product.badge}
          </Badge>
        )}

        {product.is_featured && (
          <Badge variant="primary" className="absolute top-2.5 right-2.5 text-[10px]">
            Featured
          </Badge>
        )}

        {product.stock === 0 && (
          <div className="absolute inset-0 bg-surface-900/60 dark:bg-surface-950/70 flex items-center justify-center backdrop-blur-[2px]">
            <span className="text-white font-bold text-sm bg-surface-900/80 px-4 py-2 rounded-xl">Out of Stock</span>
          </div>
        )}

        {/* Hover action buttons - slide up from bottom */}
        <div className="absolute bottom-0 left-0 right-0 p-2.5 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out hidden lg:block">
          <div className="flex items-center justify-center gap-2">
            <motion.button whileTap={{ scale: 0.85 }} onClick={handleQuickView} className="w-9 h-9 bg-white/95 dark:bg-surface-800/95 backdrop-blur-sm rounded-xl shadow-md flex items-center justify-center text-surface-600 dark:text-surface-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors">
              <Eye className="w-4 h-4" />
            </motion.button>
            <motion.button whileTap={{ scale: 0.85 }} onClick={handleWishlist} className={`w-9 h-9 rounded-xl shadow-md flex items-center justify-center backdrop-blur-sm transition-colors ${wishlisted ? 'bg-danger-50/95 dark:bg-danger-900/30 text-danger-500' : 'bg-white/95 dark:bg-surface-800/95 text-surface-600 dark:text-surface-300 hover:text-danger-500'}`}>
              <Heart className={`w-4 h-4 transition-transform duration-200 ${wishlisted ? 'fill-danger-500 scale-110' : ''}`} />
            </motion.button>
            {product.stock > 0 && (
              <motion.button whileTap={{ scale: 0.85 }} onClick={handleAddToCart} disabled={adding} className="w-9 h-9 bg-brand-600 rounded-xl shadow-md flex items-center justify-center text-white hover:bg-brand-700 transition-colors disabled:opacity-60">
                <ShoppingCart className="w-4 h-4" />
              </motion.button>
            )}
          </div>
        </div>

        {/* Mobile wishlist button */}
        <motion.button
          whileTap={{ scale: 0.85 }}
          onClick={handleWishlist}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center shadow-sm transition-all duration-200 lg:opacity-0 lg:group-hover:opacity-100 ${wishlisted ? 'bg-danger-50 dark:bg-danger-900/30 text-danger-500' : 'bg-white/90 dark:bg-surface-800/90 backdrop-blur-sm text-surface-500 dark:text-surface-400'}`}
        >
          <Heart className={`w-4 h-4 transition-transform duration-200 ${wishlisted ? 'fill-danger-500 scale-110' : ''}`} />
        </motion.button>
      </div>

      <div className="p-3.5 space-y-1.5">
        {product.brand && (
          <p className="text-[10px] text-surface-400 dark:text-surface-500 uppercase tracking-wider font-semibold">{product.brand}</p>
        )}
        <p className="text-sm font-medium text-surface-900 dark:text-surface-100 line-clamp-2 leading-snug min-h-[2.5rem]">{product.name}</p>

        <div className="flex items-center gap-1.5">
          {product.ratings_average > 0 && (
            <Badge className="bg-success-600 text-white text-[10px] font-bold gap-0.5 px-1.5">
              {Number(product.ratings_average).toFixed(1)} <Star className="w-2.5 h-2.5 fill-white" />
            </Badge>
          )}
          {product.ratings_count > 0 && <span className="text-[10px] text-surface-400 dark:text-surface-500 font-medium">({product.ratings_count.toLocaleString('en-IN')})</span>}
        </div>

        <div className="flex items-baseline gap-2">
          <span className="text-base font-bold text-surface-900 dark:text-surface-100">{formatINR(price)}</span>
          {discountPct > 0 && <span className="text-xs text-surface-400 dark:text-surface-500 line-through">{formatINR(mrp)}</span>}
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <span className="text-[10px] text-surface-400 dark:text-surface-500 capitalize font-medium">{product.category}</span>
          {product.stock > 0 && product.stock <= 10 && (
            <span className="text-[10px] text-warning-600 dark:text-warning-500 font-semibold">Only {product.stock} left</span>
          )}
        </div>

        {product.stock > 0 && (
          <Button
            variant={added ? 'success' : 'primary'}
            size="sm"
            className="w-full mt-1.5"
            onClick={handleAddToCart}
            disabled={adding}
          >
            {added ? 'Added!' : adding ? 'Adding...' : 'Add to Cart'}
          </Button>
        )}
      </div>
    </motion.div>
  );
}
