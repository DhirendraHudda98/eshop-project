const axios = require('axios');
const Order = require('../models/Order');

const NOTIF_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3006';
const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET || 'eshop_internal_secret_2024_changeme';

const internalHeaders = { 'x-internal-secret': INTERNAL_SECRET };

/** Fire a notification event to the notification-service (non-blocking) */
const fireNotificationEvent = async (eventType, payload) => {
  try {
    await axios.post(
      `${NOTIF_URL}/api/internal/event`,
      { eventType, ...payload },
      { timeout: 3000, headers: internalHeaders }
    );
  } catch (error) {
    console.warn(`[OrderService] Notification event '${eventType}' failed:`, error.message);
  }
};

// Notify the notification service about a new order
const sendOrderNotification = async (order, userEmail, userPhone) => {
  await fireNotificationEvent('order_created', {
    userId: order.userId,
    email: userEmail,
    phone: userPhone || null,
    metadata: {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      totalAmount: order.totalAmount,
      items: order.items || [],
      shippingAddress: order.shippingAddress,
    },
  });
};

/** Trigger a delivery status update notification */
const sendDeliveryUpdateNotification = async (order, userEmail, userPhone) => {
  await fireNotificationEvent('delivery_update', {
    userId: order.userId,
    email: userEmail,
    phone: userPhone || null,
    metadata: {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      status: order.status,
    },
  });
};

// Decrement product stock after order
const decrementStock = async (items, authToken) => {
  const promises = items.map((item) =>
    axios
      .patch(
        `${process.env.PRODUCT_SERVICE_URL}/api/products/${item.productId}/stock`,
        { quantity: item.quantity },
        { headers: { Authorization: authToken } }
      )
      .catch((err) => console.warn(`[OrderService] Stock update failed for ${item.productId}:`, err.message))
  );
  await Promise.all(promises);
};

// Clear cart after successful order
const clearUserCart = async (userId, authToken) => {
  try {
    await axios.delete(`${process.env.CART_SERVICE_URL}/api/cart/clear`, {
      headers: { Authorization: authToken },
    });
  } catch (error) {
    console.warn('[OrderService] Cart clear failed:', error.message);
  }
};

// Track purchases in recommendation service
const trackRecommendationPurchases = async (userId, items) => {
  try {
    await axios.post(
      `${process.env.RECOMMENDATION_SERVICE_URL}/api/recommendations/track-purchase`,
      { userId, items },
      { timeout: 3000 }
    );
  } catch (error) {
    console.warn('[OrderService] Recommendation tracking failed:', error.message);
  }
};

// Create a new order
const createOrder = async (userId, { items, shippingAddress, notes }, authToken, userEmail) => {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingCost = subtotal > 100 ? 0 : 9.99; // Free shipping over $100
  const tax = +(subtotal * 0.08).toFixed(2); // 8% tax
  const totalAmount = +(subtotal + shippingCost + tax).toFixed(2);

  const order = await Order.create({
    userId,
    items,
    shippingAddress,
    subtotal: +subtotal.toFixed(2),
    shippingCost,
    tax,
    totalAmount,
    notes,
    statusHistory: [{ status: 'pending', note: 'Order placed' }],
  });

  // Async side effects (non-blocking)
  decrementStock(items, authToken);
  clearUserCart(userId, authToken);
  sendOrderNotification(order, userEmail);
  trackRecommendationPurchases(userId, items);

  return order;
};

// Get all orders for a user
const getUserOrders = async (userId, page = 1, limit = 10) => {
  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    Order.find({ userId }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments({ userId }),
  ]);
  return { orders, total, page, totalPages: Math.ceil(total / limit) };
};

// Get a single order
const getOrderById = async (orderId, userId, isAdmin = false) => {
  const filter = isAdmin ? { _id: orderId } : { _id: orderId, userId };
  const order = await Order.findOne(filter);
  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }
  return order;
};

// Update order status (admin) — fires delivery update notification
const updateOrderStatus = async (orderId, status, note, userEmail, userPhone) => {
  const order = await Order.findById(orderId);
  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }

  order.status = status;
  order.statusHistory.push({ status, note: note || `Status updated to ${status}` });
  await order.save();

  // Fire delivery update notification (non-blocking)
  if (['shipped', 'delivered', 'cancelled'].includes(status)) {
    sendDeliveryUpdateNotification(order, userEmail, userPhone).catch(() => {});
  }

  return order;
};

// Update payment status (called by payment service)
const updatePaymentStatus = async (orderId, paymentStatus, paymentId) => {
  const order = await Order.findById(orderId);
  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }

  order.paymentStatus = paymentStatus;
  order.paymentId = paymentId;

  if (paymentStatus === 'paid') {
    order.status = 'confirmed';
    order.statusHistory.push({ status: 'confirmed', note: 'Payment received' });
  } else if (paymentStatus === 'failed') {
    order.status = 'cancelled';
    order.statusHistory.push({ status: 'cancelled', note: 'Payment failed' });
  } else if (paymentStatus === 'refunded') {
    order.status = 'refunded';
    order.statusHistory.push({ status: 'refunded', note: 'Payment refunded' });
  }

  await order.save();
  return order;
};

// Get all orders (admin)
const getAllOrders = async (page = 1, limit = 20, status) => {
  const filter = status ? { status } : {};
  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);
  return { orders, total, page, totalPages: Math.ceil(total / limit) };
};

// Get all orders for a seller (isolated to their items)
const getSellerOrders = async (sellerId, page = 1, limit = 20) => {
  const skip = (page - 1) * limit;
  const filter = { "items.sellerId": sellerId };
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);
  
  const filteredOrders = orders.map(order => {
    const orderObj = order.toObject();
    orderObj.items = orderObj.items.filter(item => item.sellerId === sellerId);
    const sellerSubtotal = orderObj.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    orderObj.sellerSubtotal = +sellerSubtotal.toFixed(2);
    return orderObj;
  });
  
  return { orders: filteredOrders, total, page, totalPages: Math.ceil(total / limit) };
};

// Get seller analytics
const getSellerAnalytics = async (sellerId) => {
  const allOrders = await Order.find({ "items.sellerId": sellerId });
  let totalRevenue = 0;
  let totalItemsSold = 0;
  const productSalesMap = {};
  const monthlySalesMap = {};

  allOrders.forEach(order => {
    const countTowardsRevenue = ['confirmed', 'processing', 'shipped', 'delivered'].includes(order.status);
    order.items.forEach(item => {
      if (item.sellerId === sellerId) {
        if (countTowardsRevenue) {
          const itemRev = item.price * item.quantity;
          totalRevenue += itemRev;
          totalItemsSold += item.quantity;

          if (!productSalesMap[item.productId]) {
            productSalesMap[item.productId] = {
              productId: item.productId,
              name: item.name,
              revenue: 0,
              quantity: 0
            };
          }
          productSalesMap[item.productId].revenue += itemRev;
          productSalesMap[item.productId].quantity += item.quantity;

          const date = new Date(order.createdAt);
          const monthYear = date.toLocaleString('default', { month: 'short', year: 'numeric' });
          if (!monthlySalesMap[monthYear]) {
            monthlySalesMap[monthYear] = 0;
          }
          monthlySalesMap[monthYear] += itemRev;
        }
      }
    });
  });

  const topProducts = Object.values(productSalesMap)
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const monthlyTrends = Object.entries(monthlySalesMap).map(([month, sales]) => ({
    month,
    sales: +sales.toFixed(2)
  }));

  return {
    totalRevenue: +totalRevenue.toFixed(2),
    totalOrders: allOrders.length,
    totalItemsSold,
    topProducts,
    monthlyTrends
  };
};

// Get overall admin analytics
const getAdminAnalytics = async () => {
  const allOrders = await Order.find();
  let totalRevenue = 0;
  let totalItemsSold = 0;
  const productSalesMap = {};
  const monthlySalesMap = {};

  allOrders.forEach(order => {
    const countTowardsRevenue = ['confirmed', 'processing', 'shipped', 'delivered'].includes(order.status);
    if (countTowardsRevenue) {
      totalRevenue += order.totalAmount;
      order.items.forEach(item => {
        totalItemsSold += item.quantity;

        if (!productSalesMap[item.productId]) {
          productSalesMap[item.productId] = {
            productId: item.productId,
            name: item.name,
            revenue: 0,
            quantity: 0
          };
        }
        productSalesMap[item.productId].revenue += item.price * item.quantity;
        productSalesMap[item.productId].quantity += item.quantity;
      });

      const date = new Date(order.createdAt);
      const monthYear = date.toLocaleString('default', { month: 'short', year: 'numeric' });
      if (!monthlySalesMap[monthYear]) {
        monthlySalesMap[monthYear] = 0;
      }
      monthlySalesMap[monthYear] += order.totalAmount;
    }
  });

  const topProducts = Object.values(productSalesMap)
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const monthlyTrends = Object.entries(monthlySalesMap).map(([month, sales]) => ({
    month,
    sales: +sales.toFixed(2)
  }));

  return {
    totalRevenue: +totalRevenue.toFixed(2),
    totalOrders: allOrders.length,
    totalItemsSold,
    topProducts,
    monthlyTrends
  };
};

module.exports = { 
  createOrder, 
  getUserOrders, 
  getOrderById, 
  updateOrderStatus, 
  updatePaymentStatus, 
  getAllOrders,
  getSellerOrders,
  getSellerAnalytics,
  getAdminAnalytics,
  sendDeliveryUpdateNotification,
};
