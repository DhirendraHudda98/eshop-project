import { createContext, useContext, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { mongoIdToUuid, uuidToMongoId } from './CartContext';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { isAuthenticated, profile } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchWishlist = useCallback(async () => {
    if (!isAuthenticated || !profile?.id) return;
    try {
      const userUuid = mongoIdToUuid(profile.id);
      const { data, error } = await supabase
        .from('wishlist')
        .select('id, product_id, created_at, products(id, name, price, discount_price, mrp, stock, images, category, ratings_average)')
        .eq('user_id', userUuid)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const mappedItems = (data || []).map((row) => ({
        ...row,
        product_id: uuidToMongoId(row.product_id),
      }));
      setItems(mappedItems);
    } catch {
      setItems([]);
    }
  }, [isAuthenticated, profile?.id]);

  const toggleWishlist = async (productId) => {
    if (!isAuthenticated || !profile?.id) return { success: false, message: 'Please log in' };
    setLoading(true);
    try {
      const userUuid = mongoIdToUuid(profile.id);
      const productUuid = mongoIdToUuid(productId);
      const { data: existing } = await supabase
        .from('wishlist')
        .select('id')
        .eq('user_id', userUuid)
        .eq('product_id', productUuid)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase.from('wishlist').delete().eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('wishlist').insert({ user_id: userUuid, product_id: productUuid });
        if (error) throw error;
      }
      await fetchWishlist();
      return { success: true, isWishlisted: !existing };
    } catch (error) {
      return { success: false, message: error.message };
    } finally {
      setLoading(false);
    }
  };

  const isWishlisted = (productId) => items.some((item) => item.product_id === productId);

  return (
    <WishlistContext.Provider value={{ items, loading, fetchWishlist, toggleWishlist, isWishlisted }}>
      {children}
    </WishlistContext.Provider>
  );
}

export const useWishlist = () => {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
};
