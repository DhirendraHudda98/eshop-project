import { useState, useEffect } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import ProductCard from '../components/ProductCard';
import { ProductCardSkeleton } from '../components/Skeleton';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import api from '../lib/api';

const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'electronics', label: 'Electronics' },
  { key: 'clothing', label: 'Fashion' },
  { key: 'books', label: 'Books' },
  { key: 'home', label: 'Home & Kitchen' },
  { key: 'sports', label: 'Sports' },
  { key: 'beauty', label: 'Beauty' },
  { key: 'food', label: 'Food' },
];

const SORT_OPTIONS = [
  { value: 'created_at-desc', label: 'Newest' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'ratings_average-desc', label: 'Top Rated' },
  { value: 'discount_price-desc', label: 'Best Discounts' },
];

const PAGE_SIZE = 12;

export default function ProductsPage({ onNavigate, initialCategory, initialSearch }) {
  const [search, setSearch] = useState(initialSearch || '');
  const [searchInput, setSearchInput] = useState(initialSearch || '');
  const [category, setCategory] = useState(initialCategory || 'all');
  const [sort, setSort] = useState('created_at-desc');
  const [priceRange, setPriceRange] = useState({ min: '', max: '' });
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedBrands, setSelectedBrands] = useState([]);
  const [minRating, setMinRating] = useState(0);
  const [inStockOnly, setInStockOnly] = useState(false);

  // Sync with external navigation changes
  useEffect(() => {
    if (initialCategory !== undefined && initialCategory !== category) {
      setCategory(initialCategory);
      setPage(1);
    }
  }, [initialCategory]);

  useEffect(() => {
    if (initialSearch !== undefined && initialSearch !== search) {
      setSearch(initialSearch);
      setSearchInput(initialSearch);
      setPage(1);
    }
  }, [initialSearch]);

  // React Query: Fetch available brands
  const { data: availableBrands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => {
      const res = await api.get('/products?limit=100');
      if (res.success && res.data?.products) {
        const uniqueBrands = [...new Set(res.data.products.map((p) => p.brand).filter(Boolean))].sort();
        return uniqueBrands.slice(0, 20);
      }
      return [];
    },
    staleTime: 5 * 60 * 1000, // 5 min cache
  });

  const [sortCol, sortDir] = sort.split('-');

  // React Query: Paginated and filtered products query
  const { data: queryData, isLoading: loading } = useQuery({
    queryKey: [
      'products',
      { page, category, search, sortCol, sortDir, priceRange, selectedBrands, minRating, inStockOnly },
    ],
    queryFn: async () => {
      let url = `/products?page=${page}&limit=${PAGE_SIZE}`;
      if (category !== 'all') url += `&category=${category}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (priceRange.min) url += `&minPrice=${priceRange.min}`;
      if (priceRange.max) url += `&maxPrice=${priceRange.max}`;
      
      let backendSortBy = sortCol;
      if (sortCol === 'created_at') backendSortBy = 'createdAt';
      if (sortCol === 'discount_price') backendSortBy = 'discountPrice';
      url += `&sortBy=${backendSortBy}&order=${sortDir}`;

      const res = await api.get(url);
      if (!res.success) throw new Error(res.message || 'Failed to fetch products');
      
      let productsList = res.data.products || [];
      let totalCount = res.data.pagination?.total || 0;

      // Apply client-side filters for stock, brands, and rating
      if (selectedBrands.length > 0) {
        productsList = productsList.filter(p => selectedBrands.includes(p.brand));
      }
      if (minRating > 0) {
        productsList = productsList.filter(p => p.ratings_average >= minRating);
      }
      if (inStockOnly) {
        productsList = productsList.filter(p => p.stock > 0);
      }

      return { products: productsList, total: totalCount };
    },
    staleTime: 30000, // Cache products for 30s
  });

  const products = queryData?.products || [];
  const total = queryData?.total || 0;

  const handleSearch = (e) => {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  };

  const clearFilters = () => {
    setCategory('all');
    setSort('created_at-desc');
    setPriceRange({ min: '', max: '' });
    setSearch('');
    setSearchInput('');
    setPage(1);
    setSelectedBrands([]);
    setMinRating(0);
    setInStockOnly(false);
  };

  const navigate = (path) => onNavigate(path);
  const totalPages = Math.ceil(total / PAGE_SIZE);

  const FilterSidebar = () => (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold tracking-tight text-surface-900 dark:text-surface-100 text-sm">Filters</h3>
        <button onClick={clearFilters} className="text-xs text-brand-600 dark:text-brand-400 hover:underline font-semibold transition-all duration-200">Clear all</button>
      </div>

      <div>
        <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-2">Category</p>
        <div className="space-y-1">
          {CATEGORIES.map((cat) => (
            <button key={cat.key} onClick={() => { setCategory(cat.key); setPage(1); }} className={`w-full text-left px-3 py-1.5 rounded-lg text-sm transition-all duration-200 ${category === cat.key ? 'bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 font-semibold' : 'text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800'}`}>
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-2">Price Range (₹)</p>
        <div className="flex gap-2">
          <input type="number" placeholder="Min" value={priceRange.min} onChange={(e) => setPriceRange((p) => ({ ...p, min: e.target.value }))} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 focus:shadow-input-focus transition-all duration-200" />
          <input type="number" placeholder="Max" value={priceRange.max} onChange={(e) => setPriceRange((p) => ({ ...p, max: e.target.value }))} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 focus:shadow-input-focus transition-all duration-200" />
        </div>
        <button onClick={() => setPage(1)} className="mt-2 w-full py-2 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 hover:bg-surface-50 dark:hover:bg-surface-800 text-surface-700 dark:text-surface-300 rounded-xl text-sm font-semibold transition-all duration-200">Apply</button>
      </div>

      <div>
        <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-2">Sort By</p>
        <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 focus:shadow-input-focus transition-all duration-200">
          {SORT_OPTIONS.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
        </select>
      </div>

      {availableBrands.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-2">Brand</p>
          <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
            {availableBrands.map((brand) => (
              <label key={brand} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-surface-50 dark:hover:bg-surface-800 cursor-pointer text-sm text-surface-600 dark:text-surface-400 transition-all duration-200">
                <input
                  type="checkbox"
                  checked={selectedBrands.includes(brand)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedBrands((prev) => [...prev, brand]);
                    } else {
                      setSelectedBrands((prev) => prev.filter((b) => b !== brand));
                    }
                    setPage(1);
                  }}
                  className="w-3.5 h-3.5 rounded border-surface-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="truncate">{brand}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="text-xs font-semibold text-surface-500 dark:text-surface-400 uppercase tracking-wide mb-2">Min Rating</p>
        <div className="flex flex-wrap gap-1.5">
          {[{ value: 0, label: 'All' }, { value: 1, label: '1+' }, { value: 2, label: '2+' }, { value: 3, label: '3+' }, { value: 4, label: '4+' }].map((opt) => (
            <button
              key={opt.value}
              onClick={() => { setMinRating(opt.value); setPage(1); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                minRating === opt.value
                  ? 'bg-brand-600 text-white shadow-btn'
                  : 'border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => { setInStockOnly(e.target.checked); setPage(1); }}
            className="w-4 h-4 rounded border-surface-300 text-brand-600 focus:ring-brand-500"
          />
          <span className="text-sm font-semibold text-surface-600 dark:text-surface-400">In Stock Only</span>
        </label>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5"
        >
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">All Products</h1>
            <p className="text-surface-500 dark:text-surface-400 text-sm">{total} products found</p>
          </div>
          <div className="flex gap-2">
            <form onSubmit={handleSearch} className="flex gap-2 flex-1 sm:flex-none">
              <div className="relative flex-1 sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400 dark:text-surface-500" />
                <input type="text" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search products..." className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 dark:placeholder:text-surface-500 focus:ring-2 focus:ring-brand-500 focus:border-brand-300 focus:shadow-input-focus transition-all duration-200" />
              </div>
              <button type="submit" className="px-4 py-2.5 bg-brand-600 text-white rounded-xl text-sm font-semibold hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97]">Search</button>
            </form>
            <button onClick={() => setShowFilters(!showFilters)} className="lg:hidden p-2.5 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 rounded-xl hover:bg-surface-50 dark:hover:bg-surface-800 transition-all duration-200">
              <SlidersHorizontal className="w-5 h-5 text-surface-600 dark:text-surface-400" />
            </button>
          </div>
        </motion.div>

        <div className="flex gap-6">
          {/* Desktop sidebar */}
          <aside className="hidden lg:block w-56 flex-shrink-0">
            <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-5 sticky top-24">
              <FilterSidebar />
            </div>
          </aside>

          {/* Mobile filter drawer */}
          {showFilters && (
            <div className="fixed inset-0 z-50 lg:hidden">
              <div className="absolute inset-0 bg-black/40" onClick={() => setShowFilters(false)} />
              <div className="absolute right-0 top-0 bottom-0 w-80 bg-white dark:bg-surface-900 p-5 overflow-y-auto shadow-card border-l border-surface-200/80 dark:border-surface-800">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold tracking-tight text-surface-900 dark:text-surface-100">Filters</h3>
                  <button onClick={() => setShowFilters(false)} className="p-1.5 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-lg transition-all duration-200"><X className="w-5 h-5 text-surface-400 dark:text-surface-500" /></button>
                </div>
                <FilterSidebar />
              </div>
            </div>
          )}

          {/* Product grid */}
          <div className="flex-1 min-w-0">
            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 12 }).map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-10 text-center">
                <p className="text-surface-500 dark:text-surface-400 text-lg mb-4">No products found.</p>
                <button onClick={clearFilters} className="text-brand-600 dark:text-brand-400 hover:underline text-sm font-semibold transition-all duration-200">Clear filters</button>
              </div>
            ) : (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5 }}
                  className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4 mb-8"
                >
                  {products.map((product) => (<ProductCard key={product.id} product={product} onNavigate={navigate} />))}
                </motion.div>
                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2">
                    <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="px-4 py-2 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 rounded-xl text-sm font-semibold text-surface-900 dark:text-surface-100 disabled:opacity-50 hover:bg-surface-50 dark:hover:bg-surface-800 transition-all duration-200">Previous</button>
                    <span className="text-sm text-surface-500 dark:text-surface-400 font-semibold">Page {page} of {totalPages}</span>
                    <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-4 py-2 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 rounded-xl text-sm font-semibold text-surface-900 dark:text-surface-100 disabled:opacity-50 hover:bg-surface-50 dark:hover:bg-surface-800 transition-all duration-200">Next</button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
