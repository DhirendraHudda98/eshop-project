import { useState, useEffect } from 'react';
import { Search, SlidersHorizontal, ArrowUpDown, Loader2, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import ProductCard from '../components/ProductCard';
import api from '../lib/api';

export default function SearchPage({ onNavigate }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState('all');
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    // Fetch unique categories
    const fetchCats = async () => {
      try {
        const res = await api.get('/products?limit=100');
        if (res.success && res.data?.products) {
          const unique = Array.from(new Set(res.data.products.map((p) => p.category))).filter(Boolean);
          setCategories(unique);
        }
      } catch (err) {
        console.error('Failed to load categories:', err);
      }
    };
    fetchCats();
  }, []);

  useEffect(() => {
    if (!query.trim() && category === 'all') {
      setResults([]);
      return;
    }

    const delayDebounce = setTimeout(async () => {
      setLoading(true);
      try {
        let url = `/products?limit=20`;
        if (query.trim()) {
          url += `&search=${encodeURIComponent(query.trim())}`;
        }
        if (category !== 'all') {
          url += `&category=${category}`;
        }
        const res = await api.get(url);
        if (res.success && res.data?.products) {
          setResults(res.data.products);
        } else {
          setResults([]);
        }
      } catch (err) {
        console.error('Search failed:', err);
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 400);

    return () => clearTimeout(delayDebounce);
  }, [query, category]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 transition-colors duration-300">
      <div className="max-w-3xl mx-auto space-y-8">
        
        {/* Search header & input */}
        <div className="space-y-4 text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-surface-900 dark:text-white sm:text-4xl">
            Search Products
          </h1>
          <p className="text-sm text-surface-500 dark:text-surface-400">
            Instantly search thousands of products, category listings, and details.
          </p>
          
          <div className="relative max-w-2xl mx-auto flex shadow-sm rounded-2xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-850 p-1.5 focus-within:ring-2 focus-within:ring-brand-500">
            <Search className="w-5 h-5 text-surface-400 absolute left-5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="What are you looking for today?"
              className="w-full pl-12 pr-4 py-3 bg-transparent text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Filters bar */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-surface-150 dark:border-surface-800">
          <button
            onClick={() => setCategory('all')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
              category === 'all'
                ? 'bg-brand-600 border-brand-600 text-white shadow-sm'
                : 'bg-white dark:bg-surface-900 border-surface-200 dark:border-surface-800 text-surface-600 dark:text-surface-300 hover:bg-surface-50'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border capitalize transition-all ${
                category === cat
                  ? 'bg-brand-600 border-brand-600 text-white shadow-sm'
                  : 'bg-white dark:bg-surface-900 border-surface-200 dark:border-surface-800 text-surface-600 dark:text-surface-300 hover:bg-surface-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Results Container */}
        <div className="pt-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-surface-400">
              <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
              <p className="text-xs mt-2">Searching catalogue...</p>
            </div>
          ) : results.length > 0 ? (
            <div className="space-y-4">
              <p className="text-xs font-semibold text-surface-400 dark:text-surface-500 uppercase tracking-wider">
                Search Results ({results.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                {results.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </div>
          ) : query.trim() || category !== 'all' ? (
            <div className="text-center py-16">
              <p className="text-sm font-bold text-surface-800 dark:text-surface-250">No products found</p>
              <p className="text-xs text-surface-450 dark:text-surface-500 mt-1">
                Try refining your keywords or selecting another category filter above.
              </p>
            </div>
          ) : (
            <div className="bg-surface-50 dark:bg-surface-900 rounded-2xl p-6 text-center border border-dashed border-surface-200 dark:border-surface-850">
              <p className="text-sm font-semibold text-surface-600 dark:text-surface-400">
                Type above to start exploring products.
              </p>
              <button
                onClick={() => onNavigate('/products')}
                className="inline-flex items-center gap-1.5 mt-3 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Browse All Catalogue <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
