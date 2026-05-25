import { createContext, useContext, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

// Convert 24-character hex MongoDB ID to deterministic 36-character UUID
export function mongoIdToUuid(mongoId) {
  if (!mongoId) return null;
  const idStr = mongoId.toString();
  if (idStr.length !== 24) return idStr;
  const p1 = idStr.substring(0, 8);
  const p2 = idStr.substring(8, 12);
  const p3 = idStr.substring(12, 16);
  const p4 = idStr.substring(16, 20);
  const p5 = idStr.substring(20, 24) + '00000000';
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

// Convert 36-character UUID back to 24-character hexadecimal MongoDB ObjectId
export function uuidToMongoId(uuid) {
  if (!uuid) return null;
  const cleaned = uuid.replace(/-/g, '');
  if (cleaned.length >= 24) {
    return cleaned.substring(0, 24);
  }
  return cleaned.padEnd(24, '0');
}

const CartContext = createContext(null);

export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function CartProvider({ children }) {
  const { isAuthenticated, profile } = useAuth();
  const [cart, setCart] = useState({ items: [], totalAmount: 0, totalItems: 0 });
  const [coupon, setCoupon] = useState(null);
  const [couponError, setCouponError] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchCart = useCallback(async () => {
    if (!isAuthenticated || !profile?.id) return;
    try {
      const userUuid = mongoIdToUuid(profile.id);
      const { data, error } = await supabase
        .from('cart_items')
        .select('id, product_id, quantity, products(id, name, price, discount_price, mrp, stock, images)')
        .eq('user_id', userUuid);

      if (error) throw error;

      const items = (data || []).map((row) => {
        const product = row.products;
        const effectivePrice = product?.discount_price > 0 ? product.discount_price : product?.price || 0;
        const image = product?.images?.[0]?.url || '';
        return {
          id: row.id,
          productId: uuidToMongoId(row.product_id),
          name: product?.name || '',
          price: Number(effectivePrice),
          mrp: Number(product?.mrp || product?.price || 0),
          quantity: row.quantity,
          image,
          stock: product?.stock || 0,
        };
      });

      const totalAmount = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

      setCart({ items, totalAmount, totalItems });
    } catch (error) {
      console.error('Failed to fetch cart:', error);
    }
  }, [isAuthenticated, profile?.id]);

  const addToCart = async (productId, quantity = 1) => {
    if (!isAuthenticated || !profile?.id) return { success: false, message: 'Please log in' };
    setLoading(true);
    try {
      const userUuid = mongoIdToUuid(profile.id);
      const productUuid = mongoIdToUuid(productId);
      const { data: existing } = await supabase
        .from('cart_items')
        .select('id, quantity')
        .eq('user_id', userUuid)
        .eq('product_id', productUuid)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from('cart_items')
          .update({ quantity: existing.quantity + quantity })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('cart_items')
          .insert({ user_id: userUuid, product_id: productUuid, quantity });
        if (error) throw error;
      }

      await fetchCart();
      return { success: true };
    } catch (error) {
      return { success: false, message: error.message || 'Failed to add to cart' };
    } finally {
      setLoading(false);
    }
  };

  const removeFromCart = async (cartItemId) => {
    setLoading(true);
    try {
      const { error } = await supabase.from('cart_items').delete().eq('id', cartItemId);
      if (error) throw error;
      await fetchCart();
    } catch (error) {
      console.error('Failed to remove from cart:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateQuantity = async (cartItemId, quantity) => {
    setLoading(true);
    try {
      if (quantity <= 0) {
        await removeFromCart(cartItemId);
        return;
      }
      const { error } = await supabase.from('cart_items').update({ quantity }).eq('id', cartItemId);
      if (error) throw error;
      await fetchCart();
    } catch (error) {
      console.error('Failed to update quantity:', error);
    } finally {
      setLoading(false);
    }
  };

  const clearCart = async () => {
    if (!profile?.id) return;
    try {
      const userUuid = mongoIdToUuid(profile.id);
      const { error } = await supabase.from('cart_items').delete().eq('user_id', userUuid);
      if (error) throw error;
      setCart({ items: [], totalAmount: 0, totalItems: 0 });
      setCoupon(null);
    } catch (error) {
      console.error('Failed to clear cart:', error);
    }
  };

  const applyCoupon = async (code) => {
    setCouponError('');
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const res = await fetch(
        `${supabaseUrl}/functions/v1/coupon-service/validate?code=${encodeURIComponent(code)}&amount=${cart.totalAmount}`,
        {
          headers: {
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
        }
      );
      const data = await res.json();
      if (data.valid) {
        setCoupon(data);
        setCouponError('');
      } else {
        setCoupon(null);
        setCouponError(data.message || 'Invalid coupon');
      }
    } catch {
      setCoupon(null);
      setCouponError('Failed to validate coupon');
    }
  };

  const removeCoupon = () => {
    setCoupon(null);
    setCouponError('');
  };

  const couponDiscount = coupon ? coupon.discount : 0;
  const subtotalAfterDiscount = Math.max(0, cart.totalAmount - couponDiscount);
  const shippingCost = subtotalAfterDiscount >= 500 ? 0 : 49;
  const tax = Math.round(subtotalAfterDiscount * 0.18 * 100) / 100;
  const grandTotal = Math.round((subtotalAfterDiscount + shippingCost + tax) * 100) / 100;
  const totalSavings = cart.items.reduce((sum, item) => sum + (item.mrp - item.price) * item.quantity, 0) + couponDiscount;

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        fetchCart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        coupon,
        couponError,
        couponDiscount,
        applyCoupon,
        removeCoupon,
        subtotalAfterDiscount,
        shippingCost,
        tax,
        grandTotal,
        totalSavings,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
};
