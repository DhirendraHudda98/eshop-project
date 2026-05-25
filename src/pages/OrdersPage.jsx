import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Package, ChevronRight, Clock, CheckCircle, Truck, XCircle, RotateCcw, MapPin, Download, ArrowLeft, CircleDot, Circle, Home, CreditCard, Smartphone, Building2, Banknote, CalendarClock } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { formatINR, mongoIdToUuid, uuidToMongoId } from '../context/CartContext';
import { OrderSkeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import api from '../lib/api';

const STATUS_CONFIG = {
  pending: { label: 'Pending', color: 'bg-warning-100 dark:bg-warning-900/30 text-warning-700 dark:text-warning-400', icon: Clock, timelineColor: 'text-warning-500', bg: 'bg-warning-100 dark:bg-warning-900/30' },
  confirmed: { label: 'Confirmed', color: 'bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300', icon: CheckCircle, timelineColor: 'text-brand-500', bg: 'bg-brand-100 dark:bg-brand-900/30' },
  processing: { label: 'Processing', color: 'bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300', icon: Package, timelineColor: 'text-brand-500', bg: 'bg-brand-100 dark:bg-brand-900/30' },
  shipped: { label: 'Shipped', color: 'bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300', icon: Truck, timelineColor: 'text-brand-500', bg: 'bg-brand-100 dark:bg-brand-900/30' },
  out_for_delivery: { label: 'Out for Delivery', color: 'bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300', icon: MapPin, timelineColor: 'text-brand-500', bg: 'bg-brand-100 dark:bg-brand-900/30' },
  delivered: { label: 'Delivered', color: 'bg-success-100 dark:bg-success-900/30 text-success-700 dark:text-success-400', icon: CheckCircle, timelineColor: 'text-success-500', bg: 'bg-success-100 dark:bg-success-900/30' },
  cancelled: { label: 'Cancelled', color: 'bg-danger-100 dark:bg-danger-900/30 text-danger-700 dark:text-danger-400', icon: XCircle, timelineColor: 'text-danger-500', bg: 'bg-danger-100 dark:bg-danger-900/30' },
  refunded: { label: 'Refunded', color: 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400', icon: RotateCcw, timelineColor: 'text-surface-500', bg: 'bg-surface-100 dark:bg-surface-800' },
};

const ITEM_STATUS_CONFIG = {
  active: { label: 'Active', color: 'bg-success-100 dark:bg-success-900/30 text-success-700 dark:text-success-400' },
  cancelled: { label: 'Cancelled', color: 'bg-danger-100 dark:bg-danger-900/30 text-danger-700 dark:text-danger-400' },
  refunded: { label: 'Refunded', color: 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400' },
};

const PAYMENT_LABELS = { upi: 'UPI', credit_card: 'Credit Card', debit_card: 'Debit Card', net_banking: 'Net Banking', cod: 'Cash on Delivery', emi: 'EMI' };
const PAYMENT_ICONS = { upi: Smartphone, credit_card: CreditCard, debit_card: CreditCard, net_banking: Building2, cod: Banknote, emi: CalendarClock };

const DELIVERY_STEPS = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
];

export function OrderDetail({ orderId, onNavigate }) {
  const { profile } = useAuth();
  const [order, setOrder] = useState(null);
  const [orderItems, setOrderItems] = useState([]);
  const [statusHistory, setStatusHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [returning, setReturning] = useState(false);
  const [itemActionId, setItemActionId] = useState(null);
  const { addToast } = useToast();

  useEffect(() => {
    if (!orderId) return;
    const fetchOrder = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase.from('orders').select('*').eq('id', orderId).single();
        if (error) throw error;
        setOrder(data);
        const [itemsRes, historyRes] = await Promise.all([
          supabase.from('order_items').select('*').eq('order_id', orderId),
          supabase.from('order_status_history').select('*').eq('order_id', orderId).order('created_at', { ascending: true }),
        ]);
        setOrderItems(itemsRes.data || []);
        setStatusHistory(historyRes.data || []);
      } catch { setOrder(null); } finally { setLoading(false); }
    };
    fetchOrder();
  }, [orderId]);

  const refreshOrder = async (updatedOrder) => {
    setOrder(updatedOrder);
    const [itemsRes, historyRes] = await Promise.all([
      supabase.from('order_items').select('*').eq('order_id', orderId),
      supabase.from('order_status_history').select('*').eq('order_id', orderId).order('created_at', { ascending: true }),
    ]);
    setOrderItems(itemsRes.data || []);
    setStatusHistory(historyRes.data || []);
  };

  const handleItemAction = async (item) => {
    if (!order || !item) return;

    const currentItemStatus = item.item_status || 'active';
    if (currentItemStatus !== 'active') {
      addToast('This item has already been processed.', 'warning');
      return;
    }

    setItemActionId(item.id);
    try {
      const nextStatus = 'cancelled';
      const { error } = await supabase
        .from('order_items')
        .update({
          item_status: nextStatus,
          item_status_note: 'Customer requested cancellation',
          item_status_updated_at: new Date().toISOString(),
        })
        .eq('id', item.id);

      if (error) throw error;

      await supabase.from('order_status_history').insert({
        order_id: order.id,
        status: nextStatus,
        note: `Item ${item.product_name} marked as ${nextStatus} by customer`,
      });

      await supabase.from('notifications').insert({
        user_id: profile.id,
        type: 'general',
        title: nextStatus === 'refunded' ? `Refund Requested: ${order.order_number}` : `Item Cancelled: ${order.order_number}`,
        message: `${item.product_name} has been ${nextStatus === 'refunded' ? 'marked for refund' : 'cancelled'} in order ${order.order_number}.`,
        email: profile.email,
        email_sent: true,
      });

      const updatedItems = orderItems.map((currentItem) => (
        currentItem.id === item.id
          ? { ...currentItem, item_status: nextStatus, item_status_note: 'Customer requested cancellation', item_status_updated_at: new Date().toISOString() }
          : currentItem
      ));

      setOrderItems(updatedItems);
      addToast('Item cancellation submitted successfully', 'info');
    } catch (error) {
      console.error('[OrdersPage] Failed to update item status:', error);
      addToast('Failed to update item status', 'error');
    } finally {
      setItemActionId(null);
    }
  };

  const handleCancel = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      // Restore stock levels in MongoDB
      for (const item of orderItems) {
        try {
          const mongoProductId = uuidToMongoId(item.product_id);
          await api.patch(`/products/${mongoProductId}/stock`, { quantity: -item.quantity });
        } catch (stockErr) {
          console.error(`Failed to restore stock for product ${item.product_id}:`, stockErr);
        }
      }

      await supabase.from('orders').update({ status: 'cancelled' }).eq('id', order.id);
      await supabase.from('order_status_history').insert({ order_id: order.id, status: 'cancelled', note: 'Order cancelled by customer' });
      await supabase.from('notifications').insert({ user_id: profile.id, type: 'general', title: `Order Cancelled: ${order.order_number}`, message: `Your order ${order.order_number} has been cancelled.`, email: profile.email, email_sent: true });
      refreshOrder({ ...order, status: 'cancelled' });
      addToast('Order cancelled successfully and inventory restored', 'info');
    } catch { addToast('Failed to cancel order', 'error'); } finally { setCancelling(false); }
  };

  const handleReturn = async () => {
    if (!order) return;
    setReturning(true);
    try {
      let paymentId = order.payment_id || order.paymentId || '';

      if (!paymentId) {
        try {
          const paymentRes = await api.get(`/payments/order/${order.id}`);
          paymentId = paymentRes?.data?.payment_id || paymentRes?.data?.paymentId || paymentRes?.payment_id || paymentRes?.paymentId || '';
        } catch (paymentLookupError) {
          console.warn('[OrdersPage] Payment lookup failed before refund:', paymentLookupError);
        }
      }

      if (String(order.payment_status || '').toLowerCase() === 'paid') {
        if (!paymentId) {
          throw new Error('Payment record not found for refund processing');
        }

        await api.post(`/payments/${paymentId}/refund`, {
          reason: `Return initiated by customer for order ${order.order_number}`,
        });
      }

      // Restore stock levels in MongoDB
      for (const item of orderItems) {
        try {
          const mongoProductId = uuidToMongoId(item.product_id);
          await api.patch(`/products/${mongoProductId}/stock`, { quantity: -item.quantity });
        } catch (stockErr) {
          console.error(`Failed to restore stock for product ${item.product_id}:`, stockErr);
        }
      }

      await supabase.from('orders').update({ status: 'refunded' }).eq('id', order.id);
      await supabase.from('order_items').update({ item_status: 'refunded', item_status_note: 'Order refunded by customer', item_status_updated_at: new Date().toISOString() }).eq('order_id', order.id);
      await supabase.from('order_status_history').insert({ order_id: order.id, status: 'refunded', note: 'Return initiated by customer' });
      await supabase.from('notifications').insert({ user_id: profile.id, type: 'general', title: `Return Initiated: ${order.order_number}`, message: `Return for order ${order.order_number} has been initiated.`, email: profile.email, email_sent: true });
      refreshOrder({ ...order, status: 'refunded', payment_status: 'refunded' });
      addToast('Return initiated successfully and inventory restocked', 'info');
    } catch { addToast('Failed to initiate return', 'error'); } finally { setReturning(false); }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20">
        <div className="max-w-3xl mx-auto px-4 py-6 space-y-4">
          <OrderSkeleton />
          <OrderSkeleton />
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20 flex flex-col items-center justify-center gap-4">
        <div className="bg-surface-100 dark:bg-surface-800 rounded-2xl w-20 h-20 flex items-center justify-center">
          <Package className="w-10 h-10 text-surface-300 dark:text-surface-600" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-surface-700 dark:text-surface-300">Order not found</h2>
        <button onClick={() => onNavigate('/orders')} className="px-6 py-3 bg-brand-600 text-white rounded-xl font-semibold hover:bg-brand-700 transition-all duration-200 shadow-btn">Back to Orders</button>
      </div>
    );
  }

  const { label, color, icon: StatusIcon } = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
  const addr = order.shipping_address || {};
  const canCancel = ['pending', 'confirmed'].includes(order.status);
  const canReturn = order.status === 'delivered';
  const PaymentIcon = PAYMENT_ICONS[order.payment_method] || CreditCard;

  const currentStepIdx = DELIVERY_STEPS.findIndex((s) => s.key === order.status);
  const isCancelled = order.status === 'cancelled';
  const isRefunded = order.status === 'refunded';

  const downloadInvoice = () => {
    const addr = order.shipping_address || {};
    const items = orderItems.map((item) => {
      const itemStatus = item.item_status || 'active';
      const statusSuffix = itemStatus !== 'active' ? ` [${itemStatus}]` : '';
      return `  ${item.product_name}${statusSuffix}  x${item.quantity}  ${formatINR(Number(item.price) * item.quantity)}`;
    }).join('\n');
    const invoice = `
========================================
              ESHOP INVOICE
========================================

Order: ${order.order_number}
Date: ${new Date(order.created_at).toLocaleDateString('en-IN')}
Status: ${label}

--- ITEMS ---
${items}

--- BILLING ---
Subtotal:    ${formatINR(order.subtotal)}
${order.coupon_discount > 0 ? `Coupon:      -${formatINR(order.coupon_discount)}\n` : ''}Delivery:    ${formatINR(order.shipping_cost)}
GST (18%):   ${formatINR(order.tax)}
----------------------------------------
TOTAL:       ${formatINR(order.total_amount)}

Payment:     ${PAYMENT_LABELS[order.payment_method] || order.payment_method}
Pay Status:  ${order.payment_status}

--- DELIVERY ---
${addr.name || ''}
${addr.line1 || ''}${addr.line2 ? `, ${addr.line2}` : ''}
${addr.city || ''}, ${addr.state || ''} - ${addr.pincode || ''}
Phone: ${addr.phone || ''}

========================================
  Thank you for shopping with EShop!
========================================
`.trim();

    const blob = new Blob([invoice], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${order.order_number}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20">
      <div className="max-w-3xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <button onClick={() => onNavigate('/orders')} className="flex items-center gap-2 text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-surface-100 text-sm font-semibold transition-all duration-200">
            <ArrowLeft className="w-4 h-4" /> Back to Orders
          </button>
          <button onClick={downloadInvoice} className="flex items-center gap-1.5 text-sm font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 transition-all duration-200">
            <Download className="w-4 h-4" /> Invoice
          </button>
        </div>

        {/* Order Header */}
        <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card hover:shadow-card-hover p-5 transition-all duration-300 hover:-translate-y-0.5 mb-4 animate-fade-in-up">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="text-xs font-semibold text-surface-400 dark:text-surface-500 mb-0.5">Order Number</p>
              <h2 className="text-lg font-bold tracking-tight text-surface-900 dark:text-surface-100">{order.order_number}</h2>
              <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">{new Date(order.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
            </div>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${color}`}>
              <StatusIcon className="w-3.5 h-3.5" />{label}
            </span>
          </div>

          {/* Delivery Progress Bar */}
          {!isCancelled && !isRefunded && currentStepIdx >= 0 && (
            <div className="mb-4">
              <div className="flex justify-between text-[10px] mb-2">
                {DELIVERY_STEPS.map((s, i) => (
                  <span key={s.key} className={`flex-1 text-center ${i <= currentStepIdx ? 'text-brand-600 dark:text-brand-400 font-semibold' : 'text-surface-400 dark:text-surface-500'}`}>{s.label}</span>
                ))}
              </div>
              <div className="flex items-center gap-1">
                {DELIVERY_STEPS.map((s, i) => (
                  <div key={s.key} className="flex-1 flex items-center gap-1">
                    <div className={`w-3 h-3 rounded-full flex-shrink-0 transition-all duration-200 ${i <= currentStepIdx ? 'bg-brand-600' : 'bg-surface-200 dark:bg-surface-700'} ${i === currentStepIdx ? 'ring-4 ring-brand-50 dark:ring-brand-900/30' : ''}`} />
                    {i < DELIVERY_STEPS.length - 1 && <div className={`flex-1 h-1 rounded-full transition-all duration-200 ${i < currentStepIdx ? 'bg-brand-600' : 'bg-surface-200 dark:bg-surface-700'}`} />}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Items */}
          <div className="divide-y divide-surface-100 dark:divide-surface-800">
            {orderItems.map((item) => (
              <div key={item.id} className="py-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <img src={item.image || 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=80'} alt={item.product_name} className="w-12 h-12 rounded-xl object-cover flex-shrink-0" loading="lazy" onError={(e) => { e.target.src = 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=80'; }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-surface-900 dark:text-surface-100 text-sm truncate">{item.product_name}</p>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${ITEM_STATUS_CONFIG[item.item_status || 'active']?.color || ITEM_STATUS_CONFIG.active.color}`}>
                        {(ITEM_STATUS_CONFIG[item.item_status || 'active'] || ITEM_STATUS_CONFIG.active).label}
                      </span>
                    </div>
                    <p className="text-surface-500 dark:text-surface-400 text-xs">Qty: {item.quantity} x {formatINR(item.price)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 sm:ml-auto">
                  <p className="font-bold tracking-tight text-surface-900 dark:text-surface-100 text-sm">{formatINR(Number(item.price) * item.quantity)}</p>
                  {canCancel && (item.item_status || 'active') === 'active' && (
                    <button
                      onClick={() => handleItemAction(item)}
                      disabled={itemActionId === item.id}
                      className="px-3 py-2 border border-danger-200 dark:border-danger-800 text-danger-600 dark:text-danger-400 rounded-xl text-xs font-semibold hover:bg-danger-50 dark:hover:bg-danger-900/20 disabled:opacity-60 transition-all duration-200"
                    >
                      {itemActionId === item.id ? 'Updating...' : 'Cancel Item'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Info Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card hover:shadow-card-hover p-4 transition-all duration-300 hover:-translate-y-0.5">
            <h3 className="font-semibold tracking-tight text-surface-900 dark:text-surface-100 mb-2 text-sm">Delivery Address</h3>
            <div className="text-sm text-surface-600 dark:text-surface-400 space-y-0.5">
              <p className="font-semibold">{addr.name}</p>
              <p>{addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}</p>
              <p>{addr.city}, {addr.state} - {addr.pincode}</p>
              <p>Phone: {addr.phone}</p>
            </div>
          </div>
          <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card hover:shadow-card-hover p-4 transition-all duration-300 hover:-translate-y-0.5">
            <h3 className="font-semibold tracking-tight text-surface-900 dark:text-surface-100 mb-2 text-sm">Payment Summary</h3>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-surface-500 dark:text-surface-400"><span>Subtotal</span><span>{formatINR(order.subtotal)}</span></div>
              {order.coupon_discount > 0 && <div className="flex justify-between text-success-600 dark:text-success-500"><span>Coupon</span><span>-{formatINR(order.coupon_discount)}</span></div>}
              <div className="flex justify-between text-surface-500 dark:text-surface-400"><span>Delivery</span><span>{formatINR(order.shipping_cost)}</span></div>
              <div className="flex justify-between text-surface-500 dark:text-surface-400"><span>GST</span><span>{formatINR(order.tax)}</span></div>
              <div className="flex justify-between font-bold tracking-tight text-surface-900 dark:text-surface-100 border-t border-surface-200/80 dark:border-surface-800 pt-2"><span>Total</span><span>{formatINR(order.total_amount)}</span></div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-surface-500 dark:text-surface-400 flex items-center gap-1.5"><PaymentIcon className="w-3.5 h-3.5" /> {PAYMENT_LABELS[order.payment_method] || order.payment_method}</span>
                <span className={`font-semibold capitalize ${order.payment_status === 'paid' ? 'text-success-600 dark:text-success-500' : order.payment_status === 'failed' ? 'text-danger-600 dark:text-danger-500' : 'text-warning-600 dark:text-warning-500'}`}>{order.payment_status}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Visual Timeline */}
        {statusHistory.length > 0 && (
          <div className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card hover:shadow-card-hover p-5 transition-all duration-300 hover:-translate-y-0.5 mb-4 animate-fade-in-up">
            <h3 className="font-semibold tracking-tight text-surface-900 dark:text-surface-100 mb-4 text-sm">Order Timeline</h3>
            <div className="relative">
              {statusHistory.map((h, i) => {
                const config = STATUS_CONFIG[h.status] || STATUS_CONFIG.pending;
                const Icon = config.icon;
                const isLast = i === statusHistory.length - 1;
                return (
                  <div key={h.id} className="flex gap-3 pb-6 last:pb-0">
                    {/* Timeline line and dot */}
                    <div className="flex flex-col items-center">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${config.bg} ${config.timelineColor} ${isLast ? 'ring-4 ring-brand-50 dark:ring-brand-900/30' : ''} transition-all duration-200`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      {!isLast && <div className="w-0.5 flex-1 bg-surface-200 dark:bg-surface-700 mt-1" />}
                    </div>
                    {/* Content */}
                    <div className="pb-1">
                      <p className={`text-sm font-semibold capitalize ${isLast ? 'text-surface-900 dark:text-surface-100' : 'text-surface-600 dark:text-surface-400'}`}>{h.status.replace(/_/g, ' ')}</p>
                      {h.note && <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">{h.note}</p>}
                      <p className="text-[10px] text-surface-400 dark:text-surface-500 mt-0.5">{new Date(h.created_at).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        {(canCancel || canReturn) && (
          <div className="flex gap-3 mb-4">
            {canCancel && <button onClick={handleCancel} disabled={cancelling} className="flex-1 py-2.5 border border-danger-200 dark:border-danger-800 text-danger-600 dark:text-danger-400 rounded-xl text-sm font-semibold hover:bg-danger-50 dark:hover:bg-danger-900/20 disabled:opacity-60 transition-all duration-200">{cancelling ? 'Cancelling...' : 'Cancel Order'}</button>}
            {canReturn && <button onClick={handleReturn} disabled={returning} className="flex-1 py-2.5 border border-warning-200 dark:border-warning-800 text-warning-600 dark:text-warning-400 rounded-xl text-sm font-semibold hover:bg-warning-50 dark:hover:bg-warning-900/20 disabled:opacity-60 transition-all duration-200">{returning ? 'Processing...' : 'Return / Refund'}</button>}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default function OrdersPage({ onNavigate }) {
  const { isAuthenticated, profile } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const PAGE_SIZE = 10;

  useEffect(() => {
    if (!isAuthenticated || !profile?.id) return;
    const fetchOrders = async () => {
      setLoading(true);
      try {
        const from = (page - 1) * PAGE_SIZE;
        const userUuid = mongoIdToUuid(profile.id);
        let query = supabase.from('orders').select('*', { count: 'exact' }).eq('user_id', userUuid).order('created_at', { ascending: false });
        if (statusFilter !== 'all') query = query.eq('status', statusFilter);
        const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        setOrders(data || []);
        setTotalPages(Math.ceil((count || 0) / PAGE_SIZE));
      } catch { setOrders([]); } finally { setLoading(false); }
    };
    fetchOrders();
  }, [isAuthenticated, profile?.id, page, statusFilter]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20 flex flex-col items-center justify-center gap-4">
        <div className="bg-surface-100 dark:bg-surface-800 rounded-2xl w-20 h-20 flex items-center justify-center">
          <Package className="w-10 h-10 text-surface-300 dark:text-surface-600" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-surface-700 dark:text-surface-300">Please log in to view your orders</h2>
        <button onClick={() => onNavigate('/login')} className="px-6 py-3 bg-brand-600 text-white rounded-xl font-semibold hover:bg-brand-700 transition-all duration-200 shadow-btn">Login</button>
      </div>
    );
  }

  const statusFilters = ['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">My Orders</h1>
            <p className="text-surface-500 dark:text-surface-400 text-sm font-semibold">Track and manage your orders</p>
          </div>
          <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-1">
            {statusFilters.map((s) => (
              <button
                key={s}
                onClick={() => { setStatusFilter(s); setPage(1); }}
                className={`flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all duration-200 ${
                  statusFilter === s ? 'bg-brand-600 text-white shadow-btn' : 'bg-white dark:bg-surface-800 text-surface-600 dark:text-surface-400 border border-surface-200 dark:border-surface-700 hover:border-brand-300 dark:hover:border-brand-700'
                }`}
              >
                {s === 'all' ? 'All' : s}
              </button>
            ))}
          </div>
        </motion.div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => <OrderSkeleton key={i} />)}
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-20 animate-fade-in">
            <div className="bg-surface-100 dark:bg-surface-800 rounded-2xl w-20 h-20 flex items-center justify-center mx-auto mb-4">
              <Package className="w-10 h-10 text-surface-300 dark:text-surface-600" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-surface-700 dark:text-surface-300 mb-2">No orders yet</h2>
            <p className="text-surface-400 dark:text-surface-500 text-sm mb-5">Start shopping to see your orders here</p>
            <button onClick={() => onNavigate('/products')} className="px-6 py-3 bg-brand-600 text-white rounded-xl font-semibold hover:bg-brand-700 transition-all duration-200 shadow-btn">Start Shopping</button>
          </div>
        ) : (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} className="space-y-3 stagger-children">
              {orders.map((order) => {
                const { label, color, icon: StatusIcon } = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
                const PaymentIcon = PAYMENT_ICONS[order.payment_method] || CreditCard;
                return (
                  <button key={order.id} onClick={() => onNavigate(`/orders/${order.id}`)} className="w-full bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card hover:shadow-card-hover p-5 text-left hover:-translate-y-0.5 transition-all duration-300 group">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="font-semibold text-surface-900 dark:text-surface-100 text-sm">{order.order_number}</p>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${color}`}><StatusIcon className="w-3 h-3" />{label}</span>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-surface-400 dark:text-surface-500">
                          <span>{new Date(order.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                          <span className="flex items-center gap-1"><PaymentIcon className="w-3 h-3" /> {PAYMENT_LABELS[order.payment_method] || order.payment_method}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 ml-4">
                        <p className="font-bold tracking-tight text-surface-900 dark:text-surface-100">{formatINR(order.total_amount)}</p>
                        <ChevronRight className="w-4 h-4 text-surface-400 group-hover:text-brand-600 transition-all duration-200" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </motion.div>
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-6">
                <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="px-4 py-2 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl text-sm font-semibold disabled:opacity-50 hover:bg-surface-50 dark:hover:bg-surface-700 transition-all duration-200">Previous</button>
                <span className="text-sm font-semibold text-surface-600 dark:text-surface-400">Page {page} of {totalPages}</span>
                <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-4 py-2 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl text-sm font-semibold disabled:opacity-50 hover:bg-surface-50 dark:hover:bg-surface-700 transition-all duration-200">Next</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
