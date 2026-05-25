import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Trash2, ShoppingBag, ArrowRight, Plus, Minus, ShoppingCart, Tag, X, ChevronRight, Check, Truck, Shield, CreditCard, Smartphone, Building2, Banknote, CalendarClock, Sparkles, Percent, BadgeIndianRupee, Home, Briefcase, MapPin } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useCart, formatINR, mongoIdToUuid, uuidToMongoId } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import { CartItemSkeleton } from '../components/Skeleton';
import { isValidCouponCode } from '../lib/validation';
import api from '../lib/api';

const PAYMENT_METHODS = [
  { key: 'upi', label: 'UPI', icon: Smartphone, color: 'text-violet-600 bg-violet-50' },
  { key: 'credit_card', label: 'Credit Card', icon: CreditCard, color: 'text-blue-600 bg-blue-50' },
  { key: 'debit_card', label: 'Debit Card', icon: CreditCard, color: 'text-teal-600 bg-teal-50' },
  { key: 'net_banking', label: 'Net Banking', icon: Building2, color: 'text-slate-600 bg-slate-50' },
  { key: 'cod', label: 'Cash on Delivery', icon: Banknote, color: 'text-amber-600 bg-amber-50' },
  { key: 'emi', label: 'EMI', icon: CalendarClock, color: 'text-green-600 bg-green-50' },
];

export default function CartPage({ onNavigate }) {
  const { cart, fetchCart, removeFromCart, updateQuantity, loading, coupon, couponError, couponDiscount, applyCoupon, removeCoupon, subtotalAfterDiscount, shippingCost, tax, grandTotal, totalSavings } = useCart();
  const { isAuthenticated, profile, addresses } = useAuth();
  const [checkingOut, setCheckingOut] = useState(false);
  const [step, setStep] = useState('cart');
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [orderResult, setOrderResult] = useState(null);
  const [error, setError] = useState('');
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const { addToast } = useToast();
  const { fetchNotifications } = useNotifications();

  useEffect(() => {
    if (isAuthenticated) fetchCart();
    if (addresses?.length > 0) setSelectedAddress(addresses.find((a) => a.is_default)?.id || addresses[0]?.id);
  }, [isAuthenticated, fetchCart, addresses]);

  // Fetch available coupons
  useEffect(() => {
    const fetchCoupons = async () => {
      try {
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const res = await fetch(`${supabaseUrl}/functions/v1/coupon-service/list`, {
          headers: { 
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY 
          },
        });
        const data = await res.json();
        setAvailableCoupons(data || []);
      } catch { setAvailableCoupons([]); }
    };
    fetchCoupons();
  }, []);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20 flex flex-col items-center justify-center gap-4">
        <div className="bg-surface-100 dark:bg-surface-800 rounded-2xl w-20 h-20 flex items-center justify-center">
          <ShoppingCart className="w-10 h-10 text-surface-300 dark:text-surface-600" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-surface-700 dark:text-surface-300">Please log in to view your cart</h2>
        <button onClick={() => onNavigate('/login')} className="px-6 py-3 bg-brand-600 text-white rounded-xl font-medium hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97]">Login</button>
      </div>
    );
  }

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setError('');
    setCheckingOut(true);
    try {
      const addr = addresses.find((a) => a.id === selectedAddress);
      if (!addr) { setError('Please select a delivery address'); setCheckingOut(false); return; }

      const shippingAddress = {
        name: addr.full_name,
        phone: addr.phone,
        line1: addr.address_line1,
        line2: addr.address_line2,
        city: addr.city,
        state: addr.state,
        pincode: addr.pincode,
      };

      const userUuid = mongoIdToUuid(profile.id);

      const { data: order, error: orderError } = await supabase.from('orders').insert({
        user_id: userUuid,
        subtotal: cart.totalAmount,
        shipping_cost: shippingCost,
        tax,
        total_amount: grandTotal,
        shipping_address: shippingAddress,
        status: paymentMethod === 'cod' ? 'confirmed' : 'pending',
        payment_status: paymentMethod === 'cod' ? 'paid' : 'pending',
        payment_method: paymentMethod,
        coupon_code: coupon?.code || null,
        coupon_discount: couponDiscount,
      }).select().single();
      if (orderError) throw orderError;

      const orderItems = cart.items.map((item) => ({
        order_id: order.id,
        product_id: mongoIdToUuid(item.productId),
        product_name: item.name,
        price: item.price,
        quantity: item.quantity,
        image: item.image,
      }));
      const { error: itemsError } = await supabase.from('order_items').insert(orderItems);
      if (itemsError) throw itemsError;

      const isFailed = paymentMethod !== 'cod' && (cardNumber.endsWith('0000') || cardNumber.endsWith('1111'));
      const paymentStatus = paymentMethod === 'cod' ? 'success' : (isFailed ? 'failed' : 'success');
      const transactionId = paymentStatus === 'success' ? `TXN-${Date.now().toString(36).toUpperCase()}` : null;

      const { data: payment, error: payError } = await supabase.from('payments').insert({
        order_id: order.id,
        user_id: userUuid,
        amount: grandTotal,
        method: paymentMethod,
        status: paymentStatus,
        card_last4: ['credit_card', 'debit_card'].includes(paymentMethod) ? cardNumber.slice(-4) : null,
        upi_id: paymentMethod === 'upi' ? upiId : null,
        transaction_id: transactionId,
        failure_reason: isFailed ? 'Payment declined' : null,
      }).select().single();
      if (payError) throw payError;

      const newStatus = paymentStatus === 'success' ? 'confirmed' : 'cancelled';
      await supabase.from('orders').update({ payment_status: paymentStatus === 'success' ? 'paid' : 'failed', payment_id: payment.payment_id, status: newStatus }).eq('id', order.id);
      await supabase.from('order_status_history').insert({ order_id: order.id, status: newStatus, note: paymentStatus === 'success' ? 'Payment received' : 'Payment failed' });
      await supabase.from('notifications').insert({
        user_id: userUuid,
        type: paymentStatus === 'success' ? 'order_confirmation' : 'payment_failed',
        title: paymentStatus === 'success' ? `Order Confirmed: ${order.order_number}` : `Payment Failed: ${order.order_number}`,
        message: paymentStatus === 'success' ? `Your order ${order.order_number} has been confirmed. Total: ${formatINR(grandTotal)}` : `Payment for order ${order.order_number} failed.`,
        email: profile.email,
        email_sent: true,
      });

      // Dispatch order confirmation to MongoDB notification-service
      if (paymentStatus === 'success') {
        try {
          await api.post('/notifications/order', {
            userId: profile.id,
            email: profile.email,
            phone: profile.phone || shippingAddress.phone || '',
            orderId: order.id,
            orderNumber: order.order_number,
            totalAmount: grandTotal,
            items: cart.items.map(item => ({
              productId: item.productId,
              name: item.name,
              price: item.price,
              quantity: item.quantity,
            })),
            shippingAddress,
          });
        } catch (notifErr) {
          console.error('[CartPage] Failed to dispatch order notification to notification-service:', notifErr);
        }
      }

      // Update stock levels in MongoDB (which automatically synchronizes to Supabase in backend)
      for (const item of cart.items) {
        try {
          await api.patch(`/products/${item.productId}/stock`, { quantity: item.quantity });
        } catch (stockErr) {
          console.error(`Failed to update stock for product ${item.productId}:`, stockErr);
        }
      }

      await supabase.from('cart_items').delete().eq('user_id', userUuid);

      setOrderResult({ order: { ...order, status: newStatus, payment_status: paymentStatus === 'success' ? 'paid' : 'failed' }, payment });
      setStep('success');
      fetchCart();

      // Show toast notification immediately
      if (paymentStatus === 'success') {
        addToast(`🎉 Order ${order.order_number} confirmed! Total: ₹${grandTotal.toFixed(2)}`, 'success');
      } else {
        addToast(`❌ Payment failed for order ${order.order_number}. Please try again.`, 'error');
      }

      // Refresh notification feed so the bell badge updates immediately
      setTimeout(() => fetchNotifications(1, true), 1500);
    } catch (err) {
      setError(err.message || 'Failed to place order');
    } finally {
      setCheckingOut(false);
    }
  };

  if (step === 'success' && orderResult) {
    const isSuccess = orderResult.payment.status === 'success';
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-8 text-center animate-scale-in">
          <div className={`w-16 h-16 ${isSuccess ? 'bg-green-100' : 'bg-red-100'} rounded-full flex items-center justify-center mx-auto mb-4`}>
            {isSuccess ? <Check className="w-8 h-8 text-success-600 dark:text-success-500" /> : <X className="w-8 h-8 text-danger-600 dark:text-danger-500" />}
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100 mb-2">{isSuccess ? 'Order Placed!' : 'Payment Failed'}</h2>
          <p className="text-surface-500 dark:text-surface-400 mb-5 text-sm">{isSuccess ? 'Your order has been confirmed.' : 'Payment was declined. Please try again.'}</p>
          <div className="bg-surface-50 dark:bg-surface-800 rounded-2xl p-4 text-left space-y-2 mb-6 text-sm">
            <div className="flex justify-between"><span className="text-surface-500 dark:text-surface-400">Order #</span><span className="font-semibold text-surface-900 dark:text-surface-100">{orderResult.order.order_number}</span></div>
            <div className="flex justify-between"><span className="text-surface-500 dark:text-surface-400">Total</span><span className="font-semibold text-surface-900 dark:text-surface-100">{formatINR(orderResult.order.total_amount)}</span></div>
            <div className="flex justify-between"><span className="text-surface-500 dark:text-surface-400">Payment</span><span className={`font-semibold capitalize ${isSuccess ? 'text-success-600 dark:text-success-500' : 'text-danger-600 dark:text-danger-500'}`}>{orderResult.payment.status}</span></div>
          </div>
          <div className="flex gap-3">
            <button onClick={() => onNavigate('/orders')} className="flex-1 py-3 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300 rounded-xl text-sm font-medium hover:bg-surface-50 dark:hover:bg-surface-800 transition-all duration-200">View Orders</button>
            <button onClick={() => onNavigate('/products')} className="flex-1 py-3 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97]">Keep Shopping</button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.items.length === 0 && !loading) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20 flex flex-col items-center justify-center gap-4">
        <div className="bg-surface-100 dark:bg-surface-800 rounded-2xl w-20 h-20 flex items-center justify-center">
          <ShoppingBag className="w-10 h-10 text-surface-300 dark:text-surface-600" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-surface-700 dark:text-surface-300">Your cart is empty</h2>
        <p className="text-surface-500 dark:text-surface-400 text-sm">Looks like you haven't added anything yet</p>
        <button onClick={() => onNavigate('/products')} className="px-6 py-3 bg-brand-600 text-white rounded-xl font-medium hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97]">Browse Products</button>
      </div>
    );
  }

  const STEPS = [
    { key: 'cart', label: 'Cart', icon: ShoppingCart },
    { key: 'address', label: 'Address', icon: Truck },
    { key: 'payment', label: 'Payment', icon: CreditCard },
  ];

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100 mb-5">
          {step === 'cart' ? 'Shopping Cart' : step === 'address' ? 'Delivery Address' : 'Payment'}
        </h1>

        {/* Step Indicator */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex items-center mb-8"
        >
          {STEPS.map((s, i) => {
            const stepIdx = STEPS.findIndex((x) => x.key === step);
            const isCompleted = stepIdx > i;
            const isCurrent = s.key === step;
            const Icon = s.icon;
            return (
              <div key={s.key} className="flex items-center flex-1 last:flex-none">
                <div className="flex items-center gap-2">
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 ${
                    isCompleted ? 'bg-green-500 text-white shadow-sm' :
                    isCurrent ? 'bg-brand-600 text-white shadow-md ring-4 ring-brand-50 dark:ring-brand-900/30' :
                    'bg-surface-200 dark:bg-surface-700 text-surface-500 dark:text-surface-400'
                  }`}>
                    {isCompleted ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  </div>
                  <span className={`text-sm font-medium hidden sm:block transition-colors ${isCurrent ? 'text-brand-600 dark:text-brand-400' : isCompleted ? 'text-success-600 dark:text-success-500' : 'text-surface-400 dark:text-surface-500'}`}>{s.label}</span>
                </div>
                {i < STEPS.length - 1 && (
                  <div className={`flex-1 h-0.5 mx-3 rounded-full transition-colors duration-300 ${isCompleted ? 'bg-green-500' : 'bg-surface-200 dark:bg-surface-700'}`} />
                )}
              </div>
            );
          })}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="grid grid-cols-1 lg:grid-cols-3 gap-5"
        >
          <div className="lg:col-span-2">
            {/* CART STEP */}
            {step === 'cart' && (
              <div className="space-y-4 stagger-children">
                {loading ? (
                  Array.from({ length: 3 }).map((_, i) => <CartItemSkeleton key={i} />)
                ) : (
                  cart.items.map((item) => (
                    <div key={item.id} className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-5 flex items-center gap-4 hover:shadow-card-hover transition-all duration-200">
                      <img src={item.image || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=100'} alt={item.name} className="w-16 h-16 object-cover rounded-xl flex-shrink-0" loading="lazy" onError={(e) => { e.target.src = 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=100'; }} />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-surface-900 dark:text-surface-100 text-sm truncate">{item.name}</p>
                        <p className="text-brand-600 dark:text-brand-400 font-semibold text-sm mt-0.5">{formatINR(item.price)}</p>
                        {item.mrp > item.price && <p className="text-xs text-surface-500 dark:text-surface-400 line-through">{formatINR(item.mrp)}</p>}
                      </div>
                      <div className="flex items-center border border-surface-200 dark:border-surface-700 rounded-lg overflow-hidden bg-surface-50 dark:bg-surface-800">
                        <button onClick={() => updateQuantity(item.id, item.quantity - 1)} className="w-8 h-8 flex items-center justify-center hover:bg-surface-100 dark:hover:bg-surface-700 transition-all duration-200"><Minus className="w-3 h-3" /></button>
                        <span className="w-8 text-center text-sm font-semibold border-x border-surface-200 dark:border-surface-700">{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.id, item.quantity + 1)} className="w-8 h-8 flex items-center justify-center hover:bg-surface-100 dark:hover:bg-surface-700 transition-all duration-200"><Plus className="w-3 h-3" /></button>
                      </div>
                      <p className="font-bold text-surface-900 dark:text-surface-100 text-sm w-20 text-right">{formatINR(item.price * item.quantity)}</p>
                      <button onClick={() => removeFromCart(item.id)} className="text-danger-600 dark:text-danger-400 hover:bg-danger-50 dark:hover:bg-danger-900/20 p-1 rounded-lg transition-all duration-200"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ))
                )}

                {/* Coupon */}
                <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <Tag className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    <span className="font-semibold text-surface-900 dark:text-surface-100 text-sm">Apply Coupon</span>
                  </div>
                  {coupon ? (
                    <div className="flex items-center justify-between bg-success-50 dark:bg-success-900/20 border border-success-200 dark:border-success-800 rounded-xl px-4 py-2.5">
                      <div>
                        <span className="font-bold text-success-700 dark:text-success-400 text-sm">{coupon.code}</span>
                        <span className="text-success-600 dark:text-success-500 text-xs ml-2">You save {formatINR(couponDiscount)}!</span>
                      </div>
                      <button onClick={removeCoupon} className="text-success-600 dark:text-success-500 hover:text-green-800 transition-all duration-200"><X className="w-4 h-4" /></button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input type="text" value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="Enter coupon code" className="flex-1 px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white dark:bg-surface-900 text-surface-900 dark:text-surface-100 transition-all duration-200" />
                      <button onClick={() => { if (!isValidCouponCode(couponInput)) { addToast('Enter a valid coupon code (3-30 chars)', 'warning'); return; } applyCoupon(couponInput); setCouponInput(''); }} className="px-4 py-2.5 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97]">Apply</button>
                    </div>
                  )}
                  {couponError && <p className="text-danger-600 dark:text-danger-400 text-xs mt-2">{couponError}</p>}
                </div>

                {/* Available Coupons */}
                {availableCoupons.length > 0 && !coupon && (
                  <div className="mt-1">
                    <div className="flex items-center gap-1.5 mb-2">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span className="text-xs font-semibold text-surface-700 dark:text-surface-300">Available Offers</span>
                    </div>
                    <div className="space-y-2">
                      {availableCoupons.slice(0, 3).map((c) => {
                        const isEligible = cart.totalAmount >= (c.min_order_amount || 0);
                        return (
                          <div key={c.code} className={`flex items-center justify-between p-2.5 rounded-xl border transition-all duration-200 ${isEligible ? 'border-success-200 dark:border-success-800 bg-brand-50/50 dark:bg-brand-900/20' : 'border-surface-200/80 dark:border-surface-800 bg-surface-50 dark:bg-surface-800'}`}>
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
                                {c.discount_type === 'percentage' ? <Percent className="w-4 h-4 text-amber-600" /> : <BadgeIndianRupee className="w-4 h-4 text-amber-600" />}
                              </div>
                              <div>
                                <p className="text-xs font-bold text-surface-900 dark:text-surface-100">
                                  {c.discount_type === 'percentage' ? `${c.discount_value}% off` : formatINR(c.discount_value)} - {c.code}
                                </p>
                                <p className="text-[10px] text-surface-500 dark:text-surface-400">{c.description}{c.min_order_amount > 0 ? ` | Min: ${formatINR(c.min_order_amount)}` : ''}</p>
                              </div>
                            </div>
                            {isEligible ? (
                              <button
                                onClick={() => { applyCoupon(c.code); addToast(`Coupon ${c.code} applied!`); }}
                                className="px-3 py-1.5 bg-brand-600 text-white rounded-lg text-xs font-medium hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97] flex-shrink-0"
                              >
                                Apply
                              </button>
                            ) : (
                              <span className="text-[10px] text-surface-500 dark:text-surface-400 flex-shrink-0">Min {formatINR(c.min_order_amount)}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ADDRESS STEP */}
            {step === 'address' && (
              <div className="space-y-4 stagger-children">
                {addresses.length === 0 ? (
                  <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6 text-center">
                    <p className="text-surface-500 dark:text-surface-400 text-sm mb-3">No saved addresses. Add one in your profile.</p>
                    <button onClick={() => onNavigate('/profile')} className="text-brand-600 dark:text-brand-400 hover:underline text-sm font-medium transition-all duration-200">Go to Profile</button>
                  </div>
                ) : (
                  addresses.map((addr) => (
                    <button key={addr.id} onClick={() => setSelectedAddress(addr.id)} className={`w-full text-left bg-white dark:bg-surface-900 rounded-2xl border p-5 transition-all duration-200 ${selectedAddress === addr.id ? 'border-brand-600 dark:border-brand-500 bg-brand-50/50 dark:bg-brand-900/20 shadow-card ring-1 ring-brand-200 dark:ring-brand-800' : 'border-surface-200/80 dark:border-surface-800 shadow-card hover:shadow-card-hover hover:border-surface-300'}`}>
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            {addr.label === 'home' && (
                              <span className="inline-flex items-center gap-1 bg-brand-50 dark:bg-brand-950/40 text-brand-650 dark:text-brand-400 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                                <Home className="w-3 h-3" /> Home
                              </span>
                            )}
                            {addr.label === 'work' && (
                              <span className="inline-flex items-center gap-1 bg-violet-50 dark:bg-violet-950/40 text-violet-650 dark:text-violet-400 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                                <Briefcase className="w-3 h-3" /> Work
                              </span>
                            )}
                            {addr.label !== 'home' && addr.label !== 'work' && (
                              <span className="inline-flex items-center gap-1 bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                                <MapPin className="w-3 h-3" /> {addr.label || 'Other'}
                              </span>
                            )}
                            {addr.is_default && <span className="text-[10px] text-brand-600 dark:text-brand-400 font-bold bg-brand-50 dark:bg-brand-900/30 px-2 py-0.5 rounded uppercase tracking-wider">Default</span>}
                          </div>
                          <p className="font-semibold text-surface-900 dark:text-surface-100 text-sm">{addr.full_name}</p>
                          <p className="text-surface-500 dark:text-surface-400 text-sm">{addr.address_line1}{addr.address_line2 ? `, ${addr.address_line2}` : ''}</p>
                          <p className="text-surface-500 dark:text-surface-400 text-sm">{addr.city}, {addr.state} - {addr.pincode}</p>
                          <p className="text-surface-500 dark:text-surface-400 text-sm">Phone: {addr.phone}</p>
                        </div>
                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all duration-200 ${selectedAddress === addr.id ? 'border-brand-600 dark:border-brand-500' : 'border-surface-300 dark:text-surface-600'}`}>
                          {selectedAddress === addr.id && <div className="w-2.5 h-2.5 bg-brand-600 rounded-full" />}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}

            {/* PAYMENT STEP */}
            {step === 'payment' && (
              <form onSubmit={handlePlaceOrder} id="payment-form">
                <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-5 space-y-5 animate-fade-in-up">
                  {error && <div className="bg-danger-50 dark:bg-danger-900/20 border border-danger-200 dark:border-danger-800 text-danger-700 dark:text-danger-400 text-sm px-4 py-3 rounded-xl">{error}</div>}

                  <p className="font-semibold tracking-tight text-surface-900 dark:text-surface-100 text-sm">Select Payment Method</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {PAYMENT_METHODS.map(({ key, label, icon: Icon, color }) => (
                      <button key={key} type="button" onClick={() => setPaymentMethod(key)} className={`px-4 py-3.5 rounded-xl text-sm border-2 transition-all duration-200 text-left group ${paymentMethod === key ? 'border-brand-600 dark:border-brand-500 bg-brand-50/50 dark:bg-brand-900/20 shadow-card' : 'border-surface-200 dark:border-surface-700 hover:border-surface-300 hover:shadow-card-hover'}`}>
                        <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-2 ${color} group-hover:scale-105 transition-transform`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className={`font-medium ${paymentMethod === key ? 'text-brand-700 dark:text-brand-300' : 'text-surface-600 dark:text-surface-400'}`}>{label}</span>
                      </button>
                    ))}
                  </div>

                  {paymentMethod === 'upi' && (
                    <div className="animate-fade-in">
                      <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">UPI ID</label>
                      <input type="text" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="yourname@upi" required className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white dark:bg-surface-900 text-surface-900 dark:text-surface-100 transition-all duration-200" />
                    </div>
                  )}

                  {['credit_card', 'debit_card'].includes(paymentMethod) && (
                    <div className="space-y-3 animate-fade-in">
                      <div>
                        <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Card Number</label>
                        <input type="text" value={cardNumber} onChange={(e) => setCardNumber(e.target.value)} placeholder="4242 4242 4242 4242" maxLength={19} required className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white dark:bg-surface-900 text-surface-900 dark:text-surface-100 transition-all duration-200" />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Card Holder</label>
                        <input type="text" value={cardHolder} onChange={(e) => setCardHolder(e.target.value)} placeholder="Name on card" required className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white dark:bg-surface-900 text-surface-900 dark:text-surface-100 transition-all duration-200" />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Expiry</label>
                          <input type="text" value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} placeholder="MM/YY" maxLength={5} required className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white dark:bg-surface-900 text-surface-900 dark:text-surface-100 transition-all duration-200" />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">CVV</label>
                          <input type="text" value={cardCvv} onChange={(e) => setCardCvv(e.target.value)} placeholder="123" maxLength={4} required className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white dark:bg-surface-900 text-surface-900 dark:text-surface-100 transition-all duration-200" />
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'cod' && (
                    <div className="bg-warning-50 dark:bg-warning-900/20 border border-warning-200 dark:border-warning-800 rounded-xl p-3 text-sm text-warning-700 dark:text-warning-400 animate-fade-in">
                      Cash on Delivery: Pay when your order is delivered. A Rs.40 handling fee is included in shipping.
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-xs text-surface-500 dark:text-surface-400 bg-surface-50 dark:bg-surface-800 rounded-xl p-3">
                    <Shield className="w-4 h-4 text-green-500 flex-shrink-0" />
                    <span>Your payment info is secure. Test: Card ending 4242 = success, 0000/1111 = failure.</span>
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-1">
            <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-5 sticky top-24">
              {/* Accent line at top */}
              <div className="h-1 bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 -mx-5 -mt-5 mb-5 rounded-t-2xl" />

              <h3 className="font-semibold tracking-tight text-surface-900 dark:text-surface-100 mb-4 text-sm">Price Details</h3>
              <div className="space-y-2 mb-4 text-sm">
                {cart.items.map((item) => (
                  <div key={item.id} className="flex justify-between">
                    <span className="text-surface-500 dark:text-surface-400 truncate mr-2">{item.name} x{item.quantity}</span>
                    <span className="font-medium text-surface-900 dark:text-surface-100 flex-shrink-0">{formatINR(item.price * item.quantity)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-surface-200/80 dark:border-surface-800 pt-3 space-y-2 text-sm">
                <div className="flex justify-between text-surface-500 dark:text-surface-400"><span>Price ({cart.totalItems} items)</span><span>{formatINR(cart.totalAmount)}</span></div>
                {couponDiscount > 0 && <div className="flex justify-between text-success-600 dark:text-success-500"><span>Coupon ({coupon?.code})</span><span>-{formatINR(couponDiscount)}</span></div>}
                <div className="flex justify-between text-surface-500 dark:text-surface-400"><span>Delivery</span><span>{shippingCost === 0 ? <span className="text-success-600 dark:text-success-500 font-medium">FREE</span> : formatINR(shippingCost)}</span></div>
                <div className="flex justify-between text-surface-500 dark:text-surface-400"><span>Tax (GST 18%)</span><span>{formatINR(tax)}</span></div>
                <div className="flex justify-between font-bold text-surface-900 dark:text-surface-100 text-base border-t border-surface-200/80 dark:border-surface-800 pt-2 mt-1"><span>Total Amount</span><span>{formatINR(grandTotal)}</span></div>
              </div>
              {totalSavings > 0 && <p className="text-success-600 dark:text-success-500 text-xs font-medium mt-2 bg-success-50 dark:bg-success-900/20 px-3 py-1.5 rounded-lg">You will save {formatINR(totalSavings)} on this order!</p>}

              <div className="mt-5 space-y-2">
                {step === 'cart' && <button onClick={() => setStep('address')} className="w-full flex items-center justify-center gap-2 bg-brand-600 text-white py-3 rounded-xl font-semibold text-sm hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97]">Continue <ArrowRight className="w-4 h-4" /></button>}
                {step === 'address' && (
                  <>
                    <button onClick={() => { if (!selectedAddress) return; setStep('payment'); }} className="w-full flex items-center justify-center gap-2 bg-brand-600 text-white py-3 rounded-xl font-semibold text-sm hover:bg-brand-700 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97]">Continue to Payment <ArrowRight className="w-4 h-4" /></button>
                    <button onClick={() => setStep('cart')} className="w-full py-2.5 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300 rounded-xl text-sm hover:bg-surface-50 dark:hover:bg-surface-800 transition-all duration-200">Back</button>
                  </>
                )}
                {step === 'payment' && (
                  <>
                    <button type="submit" form="payment-form" disabled={checkingOut} className="w-full flex items-center justify-center gap-2 bg-brand-600 text-white py-3 rounded-xl font-semibold text-sm hover:bg-brand-700 disabled:opacity-60 shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all duration-200 active:scale-[0.97]">
                      {checkingOut ? <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Processing...</span> : `Pay ${formatINR(grandTotal)}`}
                    </button>
                    <button onClick={() => setStep('address')} className="w-full py-2.5 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300 rounded-xl text-sm hover:bg-surface-50 dark:hover:bg-surface-800 transition-all duration-200">Back</button>
                  </>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
