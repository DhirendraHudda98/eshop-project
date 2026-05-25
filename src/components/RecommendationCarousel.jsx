import { useRef } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ProductCard from './ProductCard';
import { ProductCardSkeleton } from './Skeleton';
import { Button } from './ui/Button';

export default function RecommendationCarousel({ title, subtitle, products = [], loading = false, onNavigate }) {
  const scrollRef = useRef(null);

  const scroll = (direction) => {
    if (!scrollRef.current) return;
    const scrollAmount = direction === 'left' ? -300 : 300;
    scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
  };

  const normalizedProducts = (products || []).map(p => ({
    ...p,
    id: p.id || p._id
  }));

  if (!loading && normalizedProducts.length === 0) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-50px' }}
      transition={{ duration: 0.5 }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"
    >
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-surface-900 dark:text-surface-100 tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-surface-500 dark:text-surface-400 text-xs sm:text-sm mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="w-9 h-9 p-0 flex items-center justify-center rounded-xl bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
            onClick={() => scroll('left')}
            disabled={loading}
          >
            <ChevronLeft className="w-5 h-5 text-surface-600 dark:text-surface-300" />
          </Button>
          <Button
            variant="outline"
            className="w-9 h-9 p-0 flex items-center justify-center rounded-xl bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
            onClick={() => scroll('right')}
            disabled={loading}
          >
            <ChevronRight className="w-5 h-5 text-surface-600 dark:text-surface-300" />
          </Button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory scroll-smooth"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex-shrink-0 w-56 sm:w-64 snap-start">
              <ProductCardSkeleton />
            </div>
          ))
        ) : (
          normalizedProducts.map((product) => (
            <div
              key={product.id}
              className="flex-shrink-0 w-56 sm:w-64 snap-start"
            >
              <ProductCard product={product} onNavigate={onNavigate} />
            </div>
          ))
        )}
      </div>
    </motion.section>
  );
}
