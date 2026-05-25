import { useState, useEffect } from 'react';
import { GitCompare, ShoppingCart, Trash2, Star, CheckCircle, XCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useCart } from '../context/CartContext';
import { formatINR } from '../context/CartContext';
import api from '../lib/api';

export default function ComparePage({ onNavigate }) {
  const { addToCart } = useCart();
  const [candidates, setCandidates] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSampleProducts = async () => {
      try {
        const res = await api.get('/products?limit=6');
        if (res.success && res.data?.products) {
          const list = res.data.products;
          setProducts(list);
          // Pre-populate with first two items
          if (list && list.length >= 2) {
            setCandidates([list[0], list[1]]);
          }
        }
      } catch (err) {
        console.error('Failed to load comparison list:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchSampleProducts();
  }, []);

  const addCandidate = (prod) => {
    if (candidates.some((c) => c.id === prod.id)) return;
    if (candidates.length >= 3) {
      alert('You can compare a maximum of 3 products at a time!');
      return;
    }
    setCandidates((prev) => [...prev, prod]);
  };

  const removeCandidate = (id) => {
    setCandidates((prev) => prev.filter((c) => c.id !== id));
  };

  const handleAddToCart = async (productId) => {
    const res = await addToCart(productId);
    if (res.success) {
      alert('Product added to shopping cart!');
    } else {
      alert(res.message || 'Failed to add item');
    }
  };

  const attributes = [
    { label: 'Product Image', render: (p) => <img src={p.images?.[0]?.url || 'https://via.placeholder.com/150'} alt={p.name} className="w-24 h-24 object-contain mx-auto rounded-lg" /> },
    { label: 'Product Name', render: (p) => <span className="font-bold text-surface-900 dark:text-white block text-sm leading-tight text-center">{p.name}</span> },
    { label: 'Category', render: (p) => <span className="capitalize text-xs font-semibold px-2.5 py-1 bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 rounded-full">{p.category}</span> },
    { label: 'Selling Price', render: (p) => <span className="text-sm font-extrabold text-brand-600 dark:text-brand-400">{formatINR(p.discount_price > 0 ? p.discount_price : p.price)}</span> },
    { label: 'MRP', render: (p) => <span className="text-xs text-surface-400 line-through">{formatINR(p.mrp || p.price)}</span> },
    { label: 'Customer Rating', render: (p) => (
      <div className="flex items-center gap-1 justify-center">
        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
        <span className="text-xs font-bold text-surface-800 dark:text-surface-200">{p.rating || '4.2'}</span>
      </div>
    ) },
    { label: 'Stock Status', render: (p) => p.stock > 0 ? (
      <span className="flex items-center gap-1 text-xs text-emerald-600 font-semibold justify-center"><CheckCircle className="w-3.5 h-3.5" /> In Stock</span>
    ) : (
      <span className="flex items-center gap-1 text-xs text-red-500 font-semibold justify-center"><XCircle className="w-3.5 h-3.5" /> Out of Stock</span>
    ) },
    { label: 'Brief Description', render: (p) => <p className="text-[11px] text-surface-500 dark:text-surface-400 text-center leading-relaxed max-w-[150px] mx-auto line-clamp-3">{p.description}</p> },
    { label: 'Buy', render: (p) => (
      <button
        onClick={() => handleAddToCart(p.id)}
        disabled={p.stock <= 0}
        className="flex items-center justify-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all hover:-translate-y-0.5 active:scale-[0.97] disabled:opacity-50"
      >
        <ShoppingCart className="w-3.5 h-3.5" /> Add
      </button>
    ) },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 transition-colors duration-300">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 bg-brand-600/10 text-brand-600 rounded-xl flex items-center justify-center">
          <GitCompare className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-surface-900 dark:text-white">Compare Products</h1>
          <p className="text-sm text-surface-500 dark:text-surface-400">Compare up to 3 products side-by-side to make the right choice</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Selector Panel */}
        <div className="lg:col-span-1 bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 rounded-2xl p-5 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-surface-950 dark:text-white uppercase tracking-wider">Select Product</h3>
          <p className="text-xs text-surface-500">Choose a product from the list below to add it to the comparison grid.</p>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {products.map((p) => {
              const active = candidates.some((c) => c.id === p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => addCandidate(p)}
                  disabled={active}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? 'border-surface-200 bg-surface-50 text-surface-400 dark:bg-surface-800/40 dark:border-surface-750'
                      : 'border-surface-200 dark:border-surface-750 hover:border-brand-500 hover:bg-brand-50/10'
                  }`}
                >
                  <span className="line-clamp-1">{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Comparison Grid */}
        <div className="lg:col-span-3">
          {candidates.length > 0 ? (
            <div className="bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 rounded-2xl overflow-hidden shadow-card">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-surface-150 dark:border-surface-800 bg-surface-50/50 dark:bg-surface-950/20">
                      <th className="p-4 text-left text-xs font-bold text-surface-500 dark:text-surface-400 w-44">Feature</th>
                      {candidates.map((p) => (
                        <th key={p.id} className="p-4 text-center relative min-w-[180px]">
                          <button
                            onClick={() => removeCandidate(p.id)}
                            className="absolute top-2 right-2 p-1 text-surface-400 hover:text-danger-600 dark:hover:text-danger-500 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-[10px] uppercase font-extrabold text-brand-600 dark:text-brand-400">Comparing</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {attributes.map((attr, idx) => (
                      <tr key={idx} className="border-b border-surface-100 dark:border-surface-800 hover:bg-surface-50/20">
                        <td className="p-4 text-xs font-bold text-surface-700 dark:text-surface-300 bg-surface-50/20 dark:bg-surface-950/5">{attr.label}</td>
                        {candidates.map((p) => (
                          <td key={p.id} className="p-4 text-center">
                            <div className="flex justify-center">{attr.render(p)}</div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="text-center py-24 bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 rounded-2xl">
              <div className="w-12 h-12 bg-surface-50 dark:bg-surface-800 text-surface-400 rounded-full flex items-center justify-center mx-auto mb-4">
                <GitCompare className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-surface-800 dark:text-surface-200">No candidates selected</h3>
              <p className="text-xs text-surface-450 dark:text-surface-500 mt-1">
                Select items from the side-panel list to start side-by-side feature comparisons.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
