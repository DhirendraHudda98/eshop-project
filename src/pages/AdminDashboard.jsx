import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Users, Package, ShoppingCart, DollarSign, TrendingUp, Clock, Tag, Plus, X, 
  Image as ImageIcon, Link as LinkIcon, Eye, Edit3, Search, ChevronLeft, ChevronRight, 
  BarChart3, Shield, Mail, Trash2, Check, AlertCircle, Percent, Calendar, Lock, Unlock, 
  Settings, Activity, RefreshCw, FileText, Upload
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatINR, mongoIdToUuid, uuidToMongoId } from '../context/CartContext';
import { supabase } from '../lib/supabase';
import { Truck } from 'lucide-react';
import LoadingSpinner from '../components/LoadingSpinner';
import { sanitizeText, isValidPrice, isValidCouponCode } from '../lib/validation';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  BarChart, Bar, Cell, PieChart, Pie, Legend
} from 'recharts';
import api from '../lib/api';
import toast from 'react-hot-toast';

const BADGE_OPTIONS = [null, 'NEW', 'SALE', 'TRENDING'];
const BADGE_STYLES = {
  NEW: 'bg-success-100 dark:bg-success-900/30 text-success-700 dark:text-success-400',
  SALE: 'bg-danger-100 dark:bg-danger-900/30 text-danger-700 dark:text-danger-400',
  TRENDING: 'bg-warning-100 dark:bg-warning-900/30 text-warning-700 dark:text-warning-400',
};

const CATEGORY_OPTIONS = ['electronics', 'clothing', 'books', 'home', 'sports', 'beauty', 'food', 'other'];

export default function AdminDashboard({ onNavigate }) {
  const { profile, updateProfile } = useAuth();
  const isSeller = profile?.role === 'seller';
  const isAdmin = profile?.role === 'admin';
  const isAuthorized = isAdmin || isSeller;

  const [stats, setStats] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [couponForm, setCouponForm] = useState({ 
    code: '', description: '', discount_type: 'percentage', discount_value: '', 
    min_order_amount: '', max_discount: '', usage_limit: '', valid_until: '' 
  });
  const [couponSaving, setCouponSaving] = useState(false);

  // Product management state
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productPage, setProductPage] = useState(1);
  const [productTotal, setProductTotal] = useState(0);
  const [productSearch, setProductSearch] = useState('');
  const [editingProduct, setEditingProduct] = useState(null); // 'new' or product ID
  const [editForm, setEditForm] = useState({ 
    name: '', description: '', price: '', discountPrice: '', brand: '', 
    stock: '', badge: '', category: 'electronics', images: [], isFeatured: false 
  });
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [imageUploading, setImageUploading] = useState(false);
  const PRODUCT_PAGE_SIZE = 12;

  // Order management state
  const [allOrders, setAllOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderPage, setOrderPage] = useState(1);
  const [orderTotalPages, setOrderTotalPages] = useState(1);
  const [orderTotal, setOrderTotal] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderStatusUpdating, setOrderStatusUpdating] = useState(null);

  // User management state
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');

  // Analytics state
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  // Get current active gateway root URL for rendering static image uploads
  const GATEWAY_URL = import.meta.env.VITE_API_GATEWAY_URL 
    ? import.meta.env.VITE_API_GATEWAY_URL.replace(/\/api$/, '') 
    : 'http://localhost:3000';

  const getImageUrl = (url) => {
    if (!url) return 'https://images.pexels.com/photos/5632398/pexels-photo-5632398.jpeg?w=100';
    if (url.startsWith('/uploads/')) {
      return `${GATEWAY_URL}${url}`;
    }
    return url;
  };

  // 1. Fetch Dashboard Stats and Overview
  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      let totalUsers = 0;
      let totalProducts = 0;

      if (isAdmin) {
        try {
          const usersRes = await api.get('/admin/users');
          totalUsers = usersRes?.data?.count || usersRes?.data?.users?.length || 0;
        } catch (e) {
          console.error("Error fetching users from MongoDB service:", e);
          const { count } = await supabase.from('profiles').select('*', { count: 'exact', head: true });
          totalUsers = count || 0;
        }

        try {
          const productsRes = await api.get('/admin/products?showAll=true&limit=1');
          totalProducts = productsRes?.data?.pagination?.total || 0;
        } catch (e) {
          console.error("Error fetching products from MongoDB service:", e);
          const { count } = await supabase.from('products').select('*', { count: 'exact', head: true });
          totalProducts = count || 0;
        }
      }

      // Fetch all orders to compute stats and analytics client-side
      const { data: allDbOrders, error: allOrdersErr } = await supabase
        .from('orders')
        .select('total_amount, created_at, payment_status');

      if (allOrdersErr) throw allOrdersErr;

      const totalOrders = allDbOrders?.length || 0;
      const totalRevenue = (allDbOrders || [])
        .filter(o => o.payment_status === 'paid')
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

      // Fetch paid order items to sum totalItemsSold and compute topProducts
      const { data: dbPaidItems, error: paidItemsErr } = await supabase
        .from('order_items')
        .select('quantity, price, product_name, orders!inner(payment_status)')
        .eq('orders.payment_status', 'paid');

      if (paidItemsErr) throw paidItemsErr;

      const totalItemsSold = (dbPaidItems || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);

      // Compute topProducts
      const topProductsMap = {};
      (dbPaidItems || []).forEach(item => {
        const name = item.product_name || 'Unknown Product';
        const qty = Number(item.quantity || 0);
        const revenue = qty * Number(item.price || 0);
        if (!topProductsMap[name]) {
          topProductsMap[name] = { name, quantity: 0, revenue: 0 };
        }
        topProductsMap[name].quantity += qty;
        topProductsMap[name].revenue += revenue;
      });
      const topProducts = Object.values(topProductsMap)
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5);

      // Compute monthlyTrends
      const last6Months = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
        last6Months.push(label);
      }

      const trendsMap = {};
      last6Months.forEach(m => {
        trendsMap[m] = 0;
      });

      (allDbOrders || []).forEach(o => {
        if (o.payment_status === 'paid') {
          const date = new Date(o.created_at);
          const monthYear = date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
          if (trendsMap[monthYear] !== undefined) {
            trendsMap[monthYear] += Number(o.total_amount || 0);
          }
        }
      });

      const monthlyTrends = Object.entries(trendsMap).map(([month, sales]) => ({
        month,
        sales
      }));

      setStats({
        totalUsers,
        totalProducts,
        totalOrders,
        totalRevenue,
        totalItemsSold,
      });

      setAnalytics({
        topProducts,
        monthlyTrends
      });

      // Fetch top 10 recent orders with items
      const { data: dbRecentOrders, error: recentErr } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(10);

      if (recentErr) throw recentErr;

      if (dbRecentOrders && dbRecentOrders.length > 0) {
        const recentIds = dbRecentOrders.map(o => o.id);
        const { data: recentItems, error: recentItemsErr } = await supabase
          .from('order_items')
          .select('*')
          .in('order_id', recentIds);

        if (recentItemsErr) throw recentItemsErr;

        const recentItemsMap = {};
        (recentItems || []).forEach(item => {
          if (!recentItemsMap[item.order_id]) {
            recentItemsMap[item.order_id] = [];
          }
          recentItemsMap[item.order_id].push({
            id: item.id,
            productId: item.product_id,
            name: item.product_name,
            price: Number(item.price || 0),
            quantity: Number(item.quantity || 0),
            image: item.image
          });
        });

        const formattedRecent = dbRecentOrders.map(o => ({
          id: o.id,
          _id: o.id,
          orderNumber: o.order_number,
          order_number: o.order_number,
          paymentStatus: o.payment_status,
          payment_status: o.payment_status,
          paymentMethod: o.payment_method,
          payment_method: o.payment_method,
          createdAt: o.created_at,
          created_at: o.created_at,
          status: o.status,
          totalAmount: Number(o.total_amount || 0),
          subtotal: Number(o.subtotal || 0),
          shippingAddress: o.shipping_address,
          items: recentItemsMap[o.id] || []
        }));

        setRecentOrders(formattedRecent);
      } else {
        setRecentOrders([]);
      }

      // Load Coupons locally (supported via localStorage mock for absolute stability)
      const localCoupons = JSON.parse(localStorage.getItem('eshop_coupons') || '[]');
      setCoupons(localCoupons);

    } catch (err) {
      console.error('Error fetching dashboard statistics:', err);
      toast.error('Failed to load dashboard metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized) {
      fetchDashboardData();
    }
  }, [isAuthorized]);

  // 2. Fetch Products list (paginated, with search and owner filters)
  const fetchProducts = async () => {
    setProductsLoading(true);
    try {
      let url = `/admin/products?showAll=true&page=${productPage}&limit=${PRODUCT_PAGE_SIZE}`;
      if (productSearch) {
        url += `&search=${encodeURIComponent(productSearch)}`;
      }

      console.log(`[AdminDashboard][Debug] Fetching product list metadata from URL: ${url}`);
      const metaRes = await api.get(url);
      if (metaRes.success && metaRes.data) {
        setProductTotal(metaRes.data.pagination?.total || 0);
      }

      const rawUrl = url + '&raw=true';
      console.log(`[AdminDashboard][Debug] Calling raw product API: ${rawUrl}`);
      const res = await api.get(rawUrl);
      
      console.log('[AdminDashboard][Debug] Direct API Response retrieved from backend:', res);
      
      if (Array.isArray(res)) {
        setProducts(res);
      } else if (res.success && res.data) {
        setProducts(res.data.products || []);
      }
    } catch (err) {
      console.error('[AdminDashboard][Debug] Failed to fetch product catalog from DB:', err);
      setProducts([]);
    } finally {
      setProductsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized && tab === 'products') {
      fetchProducts();
    }
  }, [isAuthorized, tab, productPage, productSearch]);

  // 3. Fetch Orders list (paginated, role-isolated)
  const fetchOrders = async () => {
    setOrdersLoading(true);
    try {
      const from = (orderPage - 1) * 10;
      const to = from + 9;

      // Fetch orders count
      const { count, error: countErr } = await supabase
        .from('orders')
        .select('*', { count: 'exact', head: true });

      if (countErr) throw countErr;

      setOrderTotal(count || 0);
      setOrderTotalPages(Math.ceil((count || 0) / 10));

      // Fetch paginated orders sorted by created_at descending
      const { data: dbOrders, error: ordersErr } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, to);

      if (ordersErr) throw ordersErr;

      if (dbOrders && dbOrders.length > 0) {
        const orderIds = dbOrders.map(o => o.id);
        
        // Fetch order items for these orders
        const { data: dbItems, error: itemsErr } = await supabase
          .from('order_items')
          .select('*')
          .in('order_id', orderIds);

        if (itemsErr) throw itemsErr;

        // Group items by order_id
        const itemsMap = {};
        (dbItems || []).forEach(item => {
          if (!itemsMap[item.order_id]) {
            itemsMap[item.order_id] = [];
          }
          itemsMap[item.order_id].push({
            id: item.id,
            productId: item.product_id,
            name: item.product_name, // Map product_name to name
            price: Number(item.price || 0),
            quantity: Number(item.quantity || 0),
            image: item.image
          });
        });

        // Map database orders to frontend order structure
        const formattedOrders = dbOrders.map(o => ({
          id: o.id,
          _id: o.id,
          orderNumber: o.order_number,
          order_number: o.order_number,
          paymentStatus: o.payment_status,
          payment_status: o.payment_status,
          paymentMethod: o.payment_method,
          payment_method: o.payment_method,
          createdAt: o.created_at,
          created_at: o.created_at,
          status: o.status,
          totalAmount: Number(o.total_amount || 0),
          subtotal: Number(o.subtotal || 0),
          shippingCost: Number(o.shipping_cost || 0),
          tax: Number(o.tax || 0),
          couponCode: o.coupon_code,
          couponDiscount: Number(o.coupon_discount || 0),
          shippingAddress: o.shipping_address, // JSONB structure
          items: itemsMap[o.id] || []
        }));

        setAllOrders(formattedOrders);
      } else {
        setAllOrders([]);
      }
    } catch (err) {
      console.error('Error fetching orders:', err);
      toast.error('Failed to load orders');
      setAllOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized && tab === 'orders') {
      fetchOrders();
    }
  }, [isAuthorized, tab, orderPage]);

  // 4. Fetch Users list (admin-only)
  const fetchUsers = async () => {
    setUsersLoading(true);
    try {
      const res = await api.get('/admin/users');
      if (res.success && res.data?.users) {
        let list = res.data.users;
        if (userSearch) {
          const query = userSearch.toLowerCase();
          list = list.filter(u => 
            u.name?.toLowerCase().includes(query) || 
            u.email?.toLowerCase().includes(query) ||
            u.phone_number?.includes(query)
          );
        }
        setUsers(list);
      }
    } catch (err) {
      console.error('Error retrieving user accounts:', err);
      setUsers([]);
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin && tab === 'users') {
      fetchUsers();
    }
  }, [isAdmin, tab, userSearch]);

  // 5. Fetch Analytics trends
  const fetchAnalyticsData = async () => {
    setAnalyticsLoading(true);
    try {
      // Fetch all orders from Supabase
      const { data: allDbOrders, error: allOrdersErr } = await supabase
        .from('orders')
        .select('total_amount, created_at, payment_status');

      if (allOrdersErr) throw allOrdersErr;

      // Fetch paid order items
      const { data: dbPaidItems, error: paidItemsErr } = await supabase
        .from('order_items')
        .select('quantity, price, product_name, orders!inner(payment_status)')
        .eq('orders.payment_status', 'paid');

      if (paidItemsErr) throw paidItemsErr;

      // Compute topProducts
      const topProductsMap = {};
      (dbPaidItems || []).forEach(item => {
        const name = item.product_name || 'Unknown Product';
        const qty = Number(item.quantity || 0);
        const revenue = qty * Number(item.price || 0);
        if (!topProductsMap[name]) {
          topProductsMap[name] = { name, quantity: 0, revenue: 0 };
        }
        topProductsMap[name].quantity += qty;
        topProductsMap[name].revenue += revenue;
      });
      const topProducts = Object.values(topProductsMap)
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5);

      // Compute monthlyTrends
      const last6Months = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
        last6Months.push(label);
      }

      const trendsMap = {};
      last6Months.forEach(m => {
        trendsMap[m] = 0;
      });

      (allDbOrders || []).forEach(o => {
        if (o.payment_status === 'paid') {
          const date = new Date(o.created_at);
          const monthYear = date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
          if (trendsMap[monthYear] !== undefined) {
            trendsMap[monthYear] += Number(o.total_amount || 0);
          }
        }
      });

      const monthlyTrends = Object.entries(trendsMap).map(([month, sales]) => ({
        month,
        sales
      }));

      setAnalytics({
        topProducts,
        monthlyTrends
      });
    } catch (err) {
      console.error('Error fetching analytics details:', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthorized && tab === 'analytics') {
      fetchAnalyticsData();
    }
  }, [isAuthorized, tab]);

  // Product Add / Edit Dialog Controls
  const startAddProduct = () => {
    setEditingProduct('new');
    setEditForm({
      name: '',
      description: '',
      brand: '',
      price: '',
      discountPrice: '',
      stock: '0',
      category: 'electronics',
      images: [],
      isFeatured: false,
      badge: ''
    });
    setImageUrlInput('');
    setPreviewImage(null);
  };

  const startEditProduct = (product) => {
    setEditingProduct(product.id || product._id);
    setEditForm({
      name: product.name || '',
      description: product.description || '',
      brand: product.brand || '',
      price: product.price || '',
      discountPrice: product.discountPrice || '',
      stock: product.stock !== undefined ? String(product.stock) : '0',
      category: product.category || 'electronics',
      images: product.images || [],
      isFeatured: !!product.isFeatured,
      badge: product.badge || ''
    });
    setImageUrlInput('');
    setPreviewImage(null);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('image', file);
    if (editForm.name) {
      formData.append('name', editForm.name);
    }

    setImageUploading(true);
    toast.loading('Uploading product image...', { id: 'img-upload' });

    try {
      const res = await api.post('/admin/uploads', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (res.success && res.data?.url) {
        toast.success('Image uploaded successfully!', { id: 'img-upload' });
        setEditForm(prev => ({
          ...prev,
          images: [...prev.images, { url: res.data.url, alt: prev.name || 'Product Image' }]
        }));
      } else {
        toast.error(res.message || 'Image upload failed', { id: 'img-upload' });
      }
    } catch (err) {
      console.error('Image upload exception:', err);
      toast.error('Image upload failed. Ensure the file is an image under 5MB.', { id: 'img-upload' });
    } finally {
      setImageUploading(false);
    }
  };

  const addImageUrl = () => {
    if (!imageUrlInput.trim()) return;
    setEditForm(prev => ({
      ...prev,
      images: [...prev.images, { url: imageUrlInput.trim(), alt: prev.name || 'Product Image' }]
    }));
    setImageUrlInput('');
  };

  const removeImage = (index) => {
    setEditForm(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  const saveProduct = async () => {
    setSavingProduct(true);
    try {
      const name = sanitizeText(editForm.name, 200);
      if (!name || name.length < 2) throw new Error('Product name must be at least 2 characters');
      if (!editForm.description?.trim()) throw new Error('Product description is required');
      if (!isValidPrice(editForm.price)) throw new Error('Invalid product price');
      const priceNum = Number(editForm.price);
      const discountNum = Number(editForm.discountPrice) || 0;
      if (discountNum > priceNum) throw new Error('Discount price cannot exceed the regular price');
      const stockNum = parseInt(String(editForm.stock), 10);
      if (isNaN(stockNum) || stockNum < 0) throw new Error('Stock cannot be negative');
      if (!editForm.category) throw new Error('Category is required');

      const payload = {
        name,
        description: editForm.description.trim(),
        brand: editForm.brand?.trim() || '',
        price: priceNum,
        discountPrice: discountNum,
        stock: stockNum,
        category: editForm.category,
        images: editForm.images,
        isFeatured: !!editForm.isFeatured,
        badge: editForm.badge || null
      };

      let res;
      if (editingProduct === 'new') {
        res = await api.post('/admin/products', payload);
      } else {
        res = await api.put(`/admin/products/${editingProduct}`, payload);
      }

      if (res.success) {
        toast.success(editingProduct === 'new' ? 'Product created successfully' : 'Product updated successfully');
        setEditingProduct(null);
        fetchProducts();
        fetchDashboardData();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save product information');
    } finally {
      setSavingProduct(false);
    }
  };

  const deleteProduct = async (productId) => {
    if (!window.confirm('Are you sure you want to permanently delete this product?')) return;
    try {
      const res = await api.delete(`/admin/products/${productId}`);
      if (res.success) {
        toast.success('Product deleted successfully');
        fetchProducts();
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Error deleting product:', err);
    }
  };

  // Order Status transitions
  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    setOrderStatusUpdating(orderId);
    try {
      // 1. Fetch order details to get user_id, order_number, etc.
      const { data: order, error: fetchErr } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .single();

      if (fetchErr) throw fetchErr;

      // 2. Fetch order items to restock if cancelled
      const { data: dbItems } = await supabase
        .from('order_items')
        .select('*')
        .eq('order_id', orderId);

      if (newStatus === 'cancelled' && dbItems && dbItems.length > 0) {
        for (const item of dbItems) {
          try {
            const mongoProductId = uuidToMongoId(item.product_id);
            await api.patch(`/products/${mongoProductId}/stock`, { quantity: -Number(item.quantity || 0) });
          } catch (stockErr) {
            console.error(`Failed to restore stock for product ${item.product_id}:`, stockErr);
          }
        }
      }

      // 3. Update status in Supabase
      const { error: updateErr } = await supabase
        .from('orders')
        .update({ status: newStatus })
        .eq('id', orderId);

      if (updateErr) throw updateErr;

      // 4. Insert status history
      const { error: historyErr } = await supabase
        .from('order_status_history')
        .insert({
          order_id: orderId,
          status: newStatus,
          note: `Order marked as ${newStatus} by ${isAdmin ? 'Admin' : 'Seller'}`
        });

      if (historyErr) throw historyErr;

      // 5. Create customer notification in Supabase notifications
      const notifTitles = {
        confirmed: 'Order Confirmed',
        processing: 'Order Processing',
        shipped: 'Order Shipped',
        out_for_delivery: 'Out for Delivery 🚚',
        delivered: 'Order Delivered 🎉',
        cancelled: 'Order Cancelled'
      };

      const notifMessages = {
        confirmed: `Your order ${order.order_number} has been confirmed.`,
        processing: `Your order ${order.order_number} is now being processed.`,
        shipped: `Your order ${order.order_number} has been shipped and is on the way.`,
        out_for_delivery: `Your order ${order.order_number} is out for delivery now. Keep your phone handy!`,
        delivered: `Your order ${order.order_number} has been delivered successfully. Thank you for shopping with us!`,
        cancelled: `Your order ${order.order_number} has been cancelled.`
      };

      await supabase.from('notifications').insert({
        user_id: order.user_id,
        type: 'general',
        title: `${notifTitles[newStatus] || 'Order Updated'}: ${order.order_number}`,
        message: notifMessages[newStatus] || `Your order status has been updated to ${newStatus}.`,
        email_sent: false
      });

      toast.success(`Order status updated to ${newStatus}`);
      
      // Refresh local UI data
      fetchOrders();
      fetchDashboardData();
      
      if (selectedOrder && (selectedOrder._id === orderId || selectedOrder.id === orderId)) {
        setSelectedOrder(prev => ({ ...prev, status: newStatus }));
      }
    } catch (err) {
      console.error('Error updating order status:', err);
      toast.error('Failed to update order status');
    } finally {
      setOrderStatusUpdating(null);
    }
  };

  // User Administration controls
  const handleToggleUserBlock = async (userObj) => {
    const userId = userObj.id || userObj._id;
    const newStatus = !userObj.isActive;
    try {
      const res = await api.patch(`/admin/users/${userId}/status`, { isActive: newStatus });
      if (res.success) {
        toast.success(res.message || `User status updated successfully`);
        fetchUsers();
      }
    } catch (err) {
      console.error('Error updating account status:', err);
    }
  };

  const handleUpdateUserRole = async (userId, newRole) => {
    try {
      const res = await api.put(`/admin/users/${userId}/role`, { role: newRole });
      if (res.success) {
        toast.success(res.message || `Account role promoted to ${newRole}`);
        fetchUsers();
      }
    } catch (err) {
      console.error('Error modifying account role:', err);
    }
  };

  // Local Coupons configuration
  const handleCreateCoupon = (e) => {
    e.preventDefault();
    setCouponSaving(true);
    try {
      const code = sanitizeText(couponForm.code, 30).toUpperCase();
      const description = sanitizeText(couponForm.description, 200);
      if (!isValidCouponCode(code)) throw new Error('Invalid coupon code format (3-15 alphanumeric)');
      if (!description) throw new Error('Coupon description is required');
      const value = Number(couponForm.discount_value);
      if (isNaN(value) || value <= 0) throw new Error('Discount value must be a positive number');
      if (couponForm.discount_type === 'percentage' && value > 100) throw new Error('Percentage discount cannot exceed 100%');

      const newCoupon = {
        id: 'coupon-' + Date.now(),
        code,
        description,
        discount_type: couponForm.discount_type,
        discount_value: value,
        min_order_amount: Number(couponForm.min_order_amount) || 0,
        max_discount: couponForm.max_discount ? Number(couponForm.max_discount) : null,
        usage_limit: couponForm.usage_limit ? Number(couponForm.usage_limit) : null,
        valid_until: couponForm.valid_until || null,
        is_active: true,
        usage_count: 0,
        created_at: new Date().toISOString()
      };

      const localList = JSON.parse(localStorage.getItem('eshop_coupons') || '[]');
      const updated = [newCoupon, ...localList];
      localStorage.setItem('eshop_coupons', JSON.stringify(updated));
      
      setCoupons(updated);
      setShowCouponForm(false);
      setCouponForm({ 
        code: '', description: '', discount_type: 'percentage', discount_value: '', 
        min_order_amount: '', max_discount: '', usage_limit: '', valid_until: '' 
      });
      toast.success('Coupon created successfully!');
    } catch (err) {
      toast.error(err.message || 'Failed to generate promotional coupon');
    } finally {
      setCouponSaving(false);
    }
  };

  const toggleCouponStatus = (couponId) => {
    const updated = coupons.map(c => {
      if (c.id === couponId) {
        return { ...c, is_active: !c.is_active };
      }
      return c;
    });
    localStorage.setItem('eshop_coupons', JSON.stringify(updated));
    setCoupons(updated);
    toast.success('Coupon status changed');
  };

  // Seller self-elevation route
  const handleRegisterAsSeller = async () => {
    if (!window.confirm('Do you want to elevate your account to a registered EShop Seller?')) return;
    try {
      const res = await api.post('/users/seller/register');
      if (res.success) {
        toast.success('Congratulations! You are now a registered EShop Seller.');
        // Elevate local context profile
        await updateProfile({ role: 'seller' });
        window.location.reload();
      }
    } catch (err) {
      console.error('Elevation error:', err);
    }
  };

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-24 flex flex-col items-center justify-center px-4">
        <div className="bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 shadow-elevated rounded-3xl p-8 max-w-md w-full text-center">
          <Shield className="w-16 h-16 text-brand-600 mx-auto mb-4 animate-pulse-soft" />
          <h2 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100 mb-2">Access Restriced</h2>
          <p className="text-surface-500 dark:text-surface-400 text-sm mb-6">
            Your current account type ({profile?.role || 'user'}) is not permitted to view this panel. Become an official EShop Seller to start hosting items today.
          </p>
          <div className="flex flex-col gap-3">
            <button 
              onClick={handleRegisterAsSeller}
              className="w-full py-3 bg-gradient-to-r from-brand-600 to-indigo-600 text-white rounded-xl text-sm font-semibold hover:shadow-glow hover:-translate-y-px transition-all duration-200"
            >
              Become an EShop Seller
            </button>
            <button 
              onClick={() => onNavigate('/')}
              className="w-full py-3 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300 rounded-xl text-sm hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
            >
              Go to Homepage
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-24 flex justify-center items-center">
        <LoadingSpinner size="lg" text="Syncing real-time dashboard data..." />
      </div>
    );
  }

  const STAT_CARDS = [
    ...(isAdmin ? [{ 
      label: 'Total Users', 
      value: stats?.totalUsers || 0, 
      icon: Users, 
      color: 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400', 
      gradient: 'from-indigo-600 to-blue-500' 
    }] : []),
    { 
      label: isSeller ? 'My Products' : 'Total Products', 
      value: stats?.totalProducts || 0, 
      icon: Package, 
      color: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400', 
      gradient: 'from-emerald-600 to-teal-500' 
    },
    { 
      label: isSeller ? 'My Orders' : 'Overall Orders', 
      value: stats?.totalOrders || 0, 
      icon: ShoppingCart, 
      color: 'bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400', 
      gradient: 'from-amber-600 to-orange-500' 
    },
    { 
      label: isSeller ? 'My Revenue' : 'Total Revenue', 
      value: formatINR(stats?.totalRevenue || 0), 
      icon: DollarSign, 
      color: 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400', 
      gradient: 'from-blue-600 to-indigo-500' 
    },
    { 
      label: 'Items Sold', 
      value: stats?.totalItemsSold || 0, 
      icon: TrendingUp, 
      color: 'bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400', 
      gradient: 'from-purple-600 to-pink-500' 
    },
  ];

  const TABS = isAdmin 
    ? ['overview', 'products', 'orders', 'users', 'analytics', 'coupons']
    : ['overview', 'products', 'orders', 'analytics'];

  const productTotalPages = Math.ceil(productTotal / PRODUCT_PAGE_SIZE);

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-24 pb-12 transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        
        {/* Portal Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-8 gap-4 bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 rounded-3xl p-6 shadow-card">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-500 to-indigo-600 flex items-center justify-center text-white shadow-glow">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">
                {isAdmin ? 'Admin Console' : 'Seller Central'}
              </h1>
              <p className="text-surface-500 dark:text-surface-400 text-xs mt-0.5">
                Welcome back, <span className="font-semibold text-surface-700 dark:text-surface-300">{profile?.name}</span> ({profile?.email})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={fetchDashboardData}
              className="p-2 border border-surface-200 dark:border-surface-800 bg-surface-50 dark:bg-surface-800 text-surface-600 dark:text-surface-300 rounded-xl hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
              title="Refresh Stats"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <span className={`text-xs font-semibold px-4 py-1.5 rounded-full shadow-badge bg-gradient-to-r text-white ${isAdmin ? 'from-brand-600 to-indigo-600' : 'from-amber-500 to-orange-500'}`}>
              {isAdmin ? 'EShop Admin' : 'Official Seller'}
            </span>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className={`grid grid-cols-2 md:grid-cols-3 ${isAdmin ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-4 mb-8`}>
          {STAT_CARDS.map(({ label, value, icon: Icon, color, gradient }) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6 hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-300 relative overflow-hidden group"
            >
              <div className={`absolute top-0 left-0 h-1.5 w-full bg-gradient-to-r ${gradient}`} />
              <div className="flex justify-between items-start mb-4">
                <p className="text-2xs font-bold uppercase tracking-wider text-surface-400 dark:text-surface-500">{label}</p>
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-inner-sm transition-transform duration-300 group-hover:scale-110 ${color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-black tracking-tight text-surface-900 dark:text-surface-500">{value}</p>
            </motion.div>
          ))}
        </div>

        {/* Sliding Navigation Tabs */}
        <div className="flex gap-2 bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-1.5 mb-8 overflow-x-auto scrollbar-none">
          {TABS.map((t) => (
            <button 
              key={t} 
              onClick={() => setTab(t)} 
              className={`flex-1 py-3 px-6 rounded-2xl text-xs font-bold capitalize transition-all duration-300 whitespace-nowrap ${
                tab === t 
                  ? 'bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-btn' 
                  : 'text-surface-500 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 hover:text-surface-700 dark:hover:text-surface-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Tab Contents */}
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
          >
            {/* 1. Overview Tab */}
            {tab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Recent Orders Card */}
                <div className="lg:col-span-2 bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6">
                  <div className="flex justify-between items-center mb-6">
                    <div>
                      <h3 className="text-lg font-bold tracking-tight text-surface-900 dark:text-surface-100">Recent Orders</h3>
                      <p className="text-xs text-surface-400 dark:text-surface-500">Track recently dispatched customer baskets</p>
                    </div>
                    <button 
                      onClick={() => setTab('orders')}
                      className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline"
                    >
                      View All
                    </button>
                  </div>
                  {recentOrders.length === 0 ? (
                    <div className="text-center py-10">
                      <ShoppingCart className="w-12 h-12 text-surface-300 mx-auto mb-3" />
                      <p className="text-surface-400 text-sm">No recent orders found</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto -mx-6">
                      <table className="w-full text-sm border-collapse min-w-[500px]">
                        <thead>
                          <tr className="bg-surface-50 dark:bg-surface-800/50 border-y border-surface-100 dark:border-surface-800 text-surface-500 dark:text-surface-400">
                            <th className="text-left py-3 px-6 text-2xs font-bold uppercase tracking-wider">Order No.</th>
                            <th className="text-left py-3 px-6 text-2xs font-bold uppercase tracking-wider">Customer</th>
                            <th className="text-center py-3 px-6 text-2xs font-bold uppercase tracking-wider">Status</th>
                            <th className="text-right py-3 px-6 text-2xs font-bold uppercase tracking-wider">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recentOrders.map((o) => (
                            <tr key={o._id || o.id} className="border-b border-surface-100 dark:border-surface-800 hover:bg-surface-50/50 dark:hover:bg-surface-800/30 transition-colors">
                              <td className="py-4 px-6 font-bold text-surface-900 dark:text-surface-100">{o.orderNumber || o.order_number || o._id?.substring(0, 8)}</td>
                              <td className="py-4 px-6 text-surface-600 dark:text-surface-300">{o.shippingAddress?.line1 || o.shippingAddress?.street}, {o.shippingAddress?.city}</td>
                              <td className="py-4 px-6 text-center">
                                <span className={`inline-block text-[10px] font-bold uppercase px-3 py-1 rounded-full ${
                                  o.status === 'delivered' ? 'bg-success-100 text-success-700 dark:bg-success-900/30 dark:text-success-400' :
                                  o.status === 'cancelled' ? 'bg-danger-100 text-danger-700 dark:bg-danger-900/30 dark:text-danger-400' :
                                  'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                                }`}>
                                  {o.status}
                                </span>
                              </td>
                              <td className="py-4 px-6 text-right font-black text-surface-950 dark:text-surface-50">
                                {formatINR(isSeller ? (o.sellerSubtotal || o.totalAmount) : o.totalAmount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Top Selling Products Preview */}
                <div className="bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6">
                  <h3 className="text-lg font-bold tracking-tight text-surface-900 dark:text-surface-100 mb-2">Top Selling Items</h3>
                  <p className="text-xs text-surface-400 dark:text-surface-500 mb-6">High performing product listings</p>
                  
                  {!analytics?.topProducts || analytics.topProducts.length === 0 ? (
                    <div className="text-center py-10">
                      <TrendingUp className="w-12 h-12 text-surface-300 mx-auto mb-3" />
                      <p className="text-surface-400 text-sm">No sales aggregate details</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {analytics.topProducts.map((p, idx) => (
                        <div key={idx} className="flex items-center justify-between border-b border-surface-100 dark:border-surface-800 pb-3 last:border-b-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="font-bold text-xs text-surface-900 dark:text-surface-100 truncate max-w-[200px]">{p.name}</p>
                            <p className="text-[10px] text-surface-400 mt-0.5">{p.quantity} items sold</p>
                          </div>
                          <span className="font-black text-xs text-emerald-600 dark:text-emerald-400">
                            {formatINR(p.revenue)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 2. Products Management Tab */}
            {tab === 'products' && (
              <div className="bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100">Products Catalog ({productTotal})</h3>
                    <p className="text-xs text-surface-400 dark:text-surface-500">Host, update, or deprecate items in the catalog</p>
                  </div>
                  <div className="flex gap-2">
                    <div className="relative max-w-xs w-full">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
                      <input 
                        type="text" 
                        value={productSearch}
                        onChange={(e) => { setProductSearch(e.target.value); setProductPage(1); }}
                        placeholder="Search items..."
                        className="w-full pl-9 pr-3 py-2 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>
                    <button 
                      onClick={startAddProduct}
                      className="px-4 py-2 bg-gradient-to-r from-brand-600 to-indigo-600 text-white rounded-xl text-xs font-semibold hover:shadow-btn flex items-center gap-1 hover:-translate-y-px transition-transform duration-200 active:scale-[0.97]"
                    >
                      <Plus className="w-4.5 h-4.5" /> Add Product
                    </button>
                  </div>
                </div>

                {/* Edit Form Drawer */}
                {editingProduct && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="border border-brand-200 dark:border-brand-900 rounded-2xl p-6 mb-6 bg-brand-50/20 dark:bg-brand-900/10 space-y-6"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-sm text-surface-900 dark:text-surface-100 flex items-center gap-2">
                        <Edit3 className="w-4 h-4 text-brand-600" />
                        {editingProduct === 'new' ? 'New Product Creation' : 'Modify Product Credentials'}
                      </h4>
                      <button onClick={() => setEditingProduct(null)} className="text-surface-400 hover:text-surface-600"><X className="w-4.5 h-4.5" /></button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2 space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Product Name</label>
                            <input 
                              type="text" 
                              value={editForm.name} 
                              onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                              placeholder="e.g., iPhone 15 Pro Max"
                              className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                            />
                            
                            {/* Smart duplicate name check and instant image preview/reuse */}
                            {editForm.name && products.find(p => p.name && p.name.trim().toLowerCase() === editForm.name.trim().toLowerCase()) && (() => {
                              const match = products.find(p => p.name && p.name.trim().toLowerCase() === editForm.name.trim().toLowerCase());
                              return (
                                <div className="mt-2 p-3 bg-brand-50/50 dark:bg-brand-900/10 border border-brand-200/50 dark:border-brand-900/50 rounded-xl flex items-center justify-between gap-3 animate-pulse-soft">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <img 
                                      src={getImageUrl(match.images?.[0]?.url)} 
                                      alt={match.name}
                                      className="w-10 h-10 object-cover rounded-lg border border-surface-200 flex-shrink-0 bg-white" 
                                    />
                                    <div className="min-w-0">
                                      <p className="text-[10px] font-bold text-brand-700 dark:text-brand-400 uppercase tracking-wider">Matching Product Found</p>
                                      <p className="text-[9px] text-surface-500 dark:text-surface-400 truncate">Reusing this image will conserve storage space.</p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditForm(prev => ({
                                        ...prev,
                                        images: match.images || []
                                      }));
                                      toast.success("Reused existing product's image!");
                                    }}
                                    className="px-2.5 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-[9px] font-bold transition-all shadow-sm shrink-0"
                                  >
                                    Reuse Image
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                          <div>
                            <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Brand Name</label>
                            <input 
                              type="text" 
                              value={editForm.brand} 
                              onChange={(e) => setEditForm(prev => ({ ...prev, brand: e.target.value }))}
                              placeholder="e.g., Apple"
                              className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Description</label>
                          <textarea 
                            value={editForm.description} 
                            onChange={(e) => setEditForm(prev => ({ ...prev, description: e.target.value }))}
                            placeholder="Detail your product parameters, warranties, features..."
                            rows="3"
                            className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        </div>

                        <div className="grid grid-cols-4 gap-4">
                          <div>
                            <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Category</label>
                            <select 
                              value={editForm.category}
                              onChange={(e) => setEditForm(prev => ({ ...prev, category: e.target.value }))}
                              className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 capitalize"
                            >
                              {CATEGORY_OPTIONS.map(cat => (
                                <option key={cat} value={cat} className="capitalize">{cat}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Price (₹)</label>
                            <input 
                              type="number" 
                              value={editForm.price} 
                              onChange={(e) => setEditForm(prev => ({ ...prev, price: e.target.value }))}
                              placeholder="599"
                              className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                            />
                          </div>
                          <div>
                            <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Discount Price (₹)</label>
                            <input 
                              type="number" 
                              value={editForm.discountPrice} 
                              onChange={(e) => setEditForm(prev => ({ ...prev, discountPrice: e.target.value }))}
                              placeholder="499"
                              className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                            />
                          </div>
                          <div>
                            <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Stock Units</label>
                            <input 
                              type="number" 
                              value={editForm.stock} 
                              onChange={(e) => setEditForm(prev => ({ ...prev, stock: e.target.value }))}
                              placeholder="100"
                              className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Badge Tag</label>
                            <select 
                              value={editForm.badge || ''} 
                              onChange={(e) => setEditForm(prev => ({ ...prev, badge: e.target.value }))}
                              className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                            >
                              {BADGE_OPTIONS.map(badge => (
                                <option key={badge || 'none'} value={badge || ''}>{badge || 'No Badge Displayed'}</option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-center pt-5">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input 
                                type="checkbox" 
                                checked={editForm.isFeatured}
                                onChange={(e) => setEditForm(prev => ({ ...prev, isFeatured: e.target.checked }))}
                                className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-surface-300"
                              />
                              <span className="text-xs font-semibold text-surface-700 dark:text-surface-300">Feature this product on the home carousel</span>
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Image Upload Area */}
                      <div className="space-y-4">
                        <div>
                          <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-2 uppercase tracking-wider">Images</label>
                          
                          {/* Local static upload picker */}
                          <div className="border-2 border-dashed border-surface-200 dark:border-surface-800 hover:border-brand-500 dark:hover:border-brand-500 rounded-2xl p-4 text-center cursor-pointer transition-colors relative mb-3">
                            <input 
                              type="file" 
                              onChange={handleImageUpload}
                              accept="image/*"
                              disabled={imageUploading}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                            />
                            <Upload className="w-8 h-8 text-surface-400 mx-auto mb-2" />
                            <p className="text-xs font-semibold text-surface-700 dark:text-surface-300">Upload Image File</p>
                            <p className="text-[10px] text-surface-400 mt-0.5">Supports PNG, JPG, JPEG (Max 5MB)</p>
                          </div>

                          <div className="relative flex gap-2">
                            <input 
                              type="url" 
                              value={imageUrlInput}
                              onChange={(e) => setImageUrlInput(e.target.value)}
                              placeholder="Or paste external image URL..."
                              className="flex-1 px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addImageUrl(); } }}
                            />
                            <button 
                              type="button"
                              onClick={addImageUrl}
                              className="px-3 bg-brand-600 text-white rounded-xl hover:bg-brand-700 text-xs font-bold"
                            >
                              Add
                            </button>
                          </div>
                        </div>

                        {/* Uploaded thumbnails */}
                        {editForm.images.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-2">
                            {editForm.images.map((img, i) => (
                              <div key={i} className="relative group/thumb">
                                <img 
                                  src={getImageUrl(img.url)} 
                                  alt={img.alt} 
                                  className="w-16 h-16 object-cover rounded-lg border border-surface-200 cursor-pointer"
                                  onClick={() => setPreviewImage(img.url)}
                                />
                                <button 
                                  type="button"
                                  onClick={() => removeImage(i)}
                                  className="absolute -top-1.5 -right-1.5 w-4.5 h-4.5 bg-danger-500 text-white rounded-full flex items-center justify-center hover:bg-danger-600 transition-colors"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {previewImage && (
                          <div className="p-3 border border-surface-200 dark:border-surface-800 rounded-xl bg-white dark:bg-surface-900 relative">
                            <button onClick={() => setPreviewImage(null)} className="absolute top-2 right-2 text-surface-400 hover:text-surface-600"><X className="w-4 h-4" /></button>
                            <p className="text-[10px] text-surface-400 font-bold uppercase tracking-wider mb-2">Image Preview</p>
                            <img src={getImageUrl(previewImage)} alt="Preview" className="w-full h-32 object-contain rounded-lg" />
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2 justify-end border-t border-surface-200/50 dark:border-surface-800/50 pt-4">
                      <button 
                        onClick={saveProduct} 
                        disabled={savingProduct || imageUploading}
                        className="px-5 py-2.5 bg-gradient-to-r from-brand-600 to-indigo-600 text-white rounded-xl text-xs font-bold shadow-btn hover:shadow-btn-hover transition-all disabled:opacity-60"
                      >
                        {savingProduct ? 'Saving...' : editingProduct === 'new' ? 'Create Product' : 'Save Credentials'}
                      </button>
                      <button 
                        onClick={() => setEditingProduct(null)} 
                        className="px-5 py-2.5 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300 rounded-xl text-xs hover:bg-surface-50 dark:hover:bg-surface-800 font-bold transition-all"
                      >
                        Cancel
                      </button>
                    </div>
                  </motion.div>
                )}

                {productsLoading ? (
                  <div className="flex justify-center py-20"><LoadingSpinner size="md" text="Loading product lists..." /></div>
                ) : products.length === 0 ? (
                  <div className="text-center py-20 text-surface-400 dark:text-surface-500">No products match search criteria</div>
                ) : (
                  <>
                    <div className="overflow-x-auto -mx-6">
                      <table className="w-full text-sm min-w-[700px]">
                        <thead>
                          <tr className="bg-surface-50 dark:bg-surface-800/50 border-y border-surface-100 dark:border-surface-800 text-surface-500 dark:text-surface-400">
                            <th className="text-left py-3 px-6 text-2xs font-bold uppercase tracking-wider">Product Info</th>
                            <th className="text-left py-3 px-6 text-2xs font-bold uppercase tracking-wider">Category</th>
                            <th className="text-right py-3 px-6 text-2xs font-bold uppercase tracking-wider">Effective Price</th>
                            <th className="text-right py-3 px-6 text-2xs font-bold uppercase tracking-wider">Regular Price</th>
                            <th className="text-center py-3 px-6 text-2xs font-bold uppercase tracking-wider">Stock</th>
                            <th className="text-center py-3 px-6 text-2xs font-bold uppercase tracking-wider">Badge Display</th>
                            <th className="text-center py-3 px-6 text-2xs font-bold uppercase tracking-wider">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {products.map((p) => (
                            <tr key={p._id || p.id} className="border-b border-surface-100 dark:border-surface-800 hover:bg-surface-50/50 dark:hover:bg-surface-800/30 transition-colors">
                              <td className="py-4 px-6">
                                <div className="flex items-center gap-3">
                                  <img 
                                    src={getImageUrl(p.images?.[0]?.url)} 
                                    alt={p.name} 
                                    className="w-12 h-12 rounded-xl object-cover border border-surface-100 flex-shrink-0 bg-white" 
                                    loading="lazy" 
                                  />
                                  <div className="min-w-0">
                                    <p className="font-bold text-surface-900 dark:text-surface-100 truncate max-w-[200px]">{p.name}</p>
                                    <p className="text-[10px] text-surface-400 mt-0.5">{p.brand || 'No Brand'}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-4 px-6 text-surface-600 dark:text-surface-300 capitalize text-xs">{p.category}</td>
                              <td className="py-4 px-6 text-right font-black text-surface-950 dark:text-surface-50">
                                {formatINR(p.discountPrice > 0 ? p.discountPrice : p.price)}
                              </td>
                              <td className="py-4 px-6 text-right text-surface-400 line-through text-xs">
                                {p.discountPrice > 0 ? formatINR(p.price) : '--'}
                              </td>
                              <td className="py-4 px-6 text-center">
                                <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                                  p.stock > 10 ? 'bg-success-50 text-success-700 dark:bg-success-900/20 dark:text-success-400' :
                                  p.stock > 0 ? 'bg-warning-50 text-warning-700 dark:bg-warning-900/20 dark:text-warning-400' :
                                  'bg-danger-50 text-danger-700 dark:bg-danger-900/20 dark:text-danger-400'
                                }`}>
                                  {p.stock} units
                                </span>
                              </td>
                              <td className="py-4 px-6 text-center">
                                {p.badge ? (
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${BADGE_STYLES[p.badge]}`}>
                                    {p.badge}
                                  </span>
                                ) : (
                                  <span className="text-surface-300 text-xs">--</span>
                                )}
                              </td>
                              <td className="py-4 px-6 text-center">
                                <div className="flex justify-center gap-1">
                                  <button 
                                    onClick={() => startEditProduct(p)} 
                                    className="p-2 text-surface-400 hover:text-brand-600 hover:bg-brand-50 rounded-xl transition-colors"
                                    title="Edit Product"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button 
                                    onClick={() => deleteProduct(p.id || p._id)} 
                                    className="p-2 text-surface-400 hover:text-danger-500 hover:bg-danger-50 rounded-xl transition-colors"
                                    title="Delete Product"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {productTotalPages > 1 && (
                      <div className="flex items-center justify-between mt-6 pt-4 border-t border-surface-200/60 dark:border-surface-800/60">
                        <p className="text-xs text-surface-500 dark:text-surface-400">Page {productPage} of {productTotalPages}</p>
                        <div className="flex gap-1.5">
                          <button 
                            onClick={() => setProductPage(p => Math.max(1, p - 1))} 
                            disabled={productPage === 1} 
                            className="p-2 border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-xl disabled:opacity-40 hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => setProductPage(p => Math.min(productTotalPages, p + 1))} 
                            disabled={productPage === productTotalPages} 
                            className="p-2 border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-xl disabled:opacity-40 hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 3. Orders Management Tab */}
            {tab === 'orders' && (
              <div className="bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100">Orders Registry ({orderTotal})</h3>
                    <p className="text-xs text-surface-400 dark:text-surface-500">Track and dispatch customer order shipments</p>
                  </div>
                </div>

                {ordersLoading ? (
                  <div className="flex justify-center py-20"><LoadingSpinner size="md" text="Extracting orders registry..." /></div>
                ) : allOrders.length === 0 ? (
                  <div className="text-center py-20 text-surface-400 dark:text-surface-500">No orders registered on the platform</div>
                ) : (
                  <div className="space-y-4">
                    {allOrders.map((o) => (
                      <div 
                        key={o._id || o.id} 
                        className="border border-surface-200/80 dark:border-surface-800 rounded-2xl p-5 hover:bg-surface-50/50 dark:hover:bg-surface-800/30 transition-all duration-300 shadow-sm"
                      >
                        <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-surface-100 dark:border-surface-800/50 pb-4 mb-4 gap-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-black text-sm text-surface-900 dark:text-surface-50">
                                Order #{o.orderNumber || o.order_number || o._id?.substring(0, 8)}
                              </span>
                              <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                                o.paymentStatus === 'paid' ? 'bg-success-100 text-success-700' : 'bg-amber-100 text-amber-700'
                              }`}>
                                {o.paymentStatus}
                              </span>
                            </div>
                            <p className="text-2xs text-surface-400 dark:text-surface-500 mt-1">
                              Ordered on {new Date(o.createdAt || o.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                            </p>
                          </div>
                          
                          {/* Order Status Controller dropdown & Quick Actions */}
                          <div className="flex flex-wrap items-center gap-3">
                            {/* Quick Actions */}
                            <div className="flex items-center gap-1.5 mr-2">
                              {o.status === 'pending' && (
                                <>
                                  <button
                                    onClick={() => handleUpdateOrderStatus(o._id || o.id, 'confirmed')}
                                    disabled={orderStatusUpdating === (o._id || o.id)}
                                    className="px-3 py-1.5 bg-success-600 hover:bg-success-700 text-white rounded-xl text-[10px] font-bold shadow-sm hover:shadow transition-all hover:-translate-y-px active:translate-y-0 flex items-center gap-1"
                                  >
                                    <Check className="w-3 h-3" /> Confirm Order
                                  </button>
                                  <button
                                    onClick={() => handleUpdateOrderStatus(o._id || o.id, 'cancelled')}
                                    disabled={orderStatusUpdating === (o._id || o.id)}
                                    className="px-3 py-1.5 bg-danger-600 hover:bg-danger-700 text-white rounded-xl text-[10px] font-bold shadow-sm hover:shadow transition-all hover:-translate-y-px active:translate-y-0 flex items-center gap-1"
                                  >
                                    <X className="w-3 h-3" /> Cancel Order
                                  </button>
                                </>
                              )}
                              {(o.status === 'confirmed' || o.status === 'processing') && (
                                <button
                                  onClick={() => handleUpdateOrderStatus(o._id || o.id, 'shipped')}
                                  disabled={orderStatusUpdating === (o._id || o.id)}
                                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[10px] font-bold shadow-sm hover:shadow transition-all hover:-translate-y-px active:translate-y-0 flex items-center gap-1"
                                >
                                  <Truck className="w-3 h-3" /> Ship Order
                                </button>
                              )}
                              {o.status === 'shipped' && (
                                <button
                                  onClick={() => handleUpdateOrderStatus(o._id || o.id, 'out_for_delivery')}
                                  disabled={orderStatusUpdating === (o._id || o.id)}
                                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[10px] font-bold shadow-sm hover:shadow transition-all hover:-translate-y-px active:translate-y-0 flex items-center gap-1"
                                >
                                  <Truck className="w-3 h-3" /> Out for Delivery
                                </button>
                              )}
                              {o.status === 'out_for_delivery' && (
                                <button
                                  onClick={() => handleUpdateOrderStatus(o._id || o.id, 'delivered')}
                                  disabled={orderStatusUpdating === (o._id || o.id)}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-bold shadow-sm hover:shadow transition-all hover:-translate-y-px active:translate-y-0 flex items-center gap-1"
                                >
                                  <Check className="w-3 h-3" /> Mark Delivered
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="text-xs text-surface-400 dark:text-surface-500">Status:</span>
                              <select 
                                value={o.status}
                                onChange={(e) => handleUpdateOrderStatus(o._id || o.id, e.target.value)}
                                disabled={orderStatusUpdating === (o._id || o.id)}
                                className="px-3 py-1.5 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 rounded-xl text-xs font-bold focus:outline-none capitalize disabled:opacity-50"
                              >
                                <option value="pending">Pending</option>
                                <option value="confirmed">Confirmed</option>
                                <option value="processing">Processing</option>
                                <option value="shipped">Shipped</option>
                                <option value="out_for_delivery">Out for Delivery</option>
                                <option value="delivered">Delivered</option>
                                <option value="cancelled">Cancelled</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* Order items inside drawer card */}
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                          <div className="space-y-3 flex-1">
                            {o.items?.map((item, idx) => (
                              <div key={idx} className="flex items-center gap-3">
                                <img 
                                  src={getImageUrl(item.image)} 
                                  alt={item.name} 
                                  className="w-10 h-10 object-cover rounded-lg border border-surface-100 bg-white" 
                                />
                                <div>
                                  <p className="font-bold text-xs text-surface-900 dark:text-surface-100 max-w-[300px] truncate">{item.name}</p>
                                  <p className="text-[10px] text-surface-400 mt-0.5">
                                    Qty: <span className="font-semibold text-surface-600 dark:text-surface-300">{item.quantity}</span> | Price: <span className="font-semibold">{formatINR(item.price)}</span>
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="text-right flex flex-col items-end gap-1 min-w-[150px] border-t md:border-t-0 border-surface-100 pt-3 md:pt-0 w-full md:w-auto">
                            <span className="text-[10px] uppercase font-bold text-surface-450 tracking-wider">
                              {isSeller ? 'Seller Subtotal' : 'Total Invoice'}
                            </span>
                            <span className="font-black text-base text-brand-600 dark:text-brand-400">
                              {formatINR(isSeller ? (o.sellerSubtotal || o.totalAmount) : o.totalAmount)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                    
                    {orderTotalPages > 1 && (
                      <div className="flex items-center justify-between mt-6 pt-4 border-t border-surface-200/60 dark:border-surface-800/60">
                        <p className="text-xs text-surface-500 dark:text-surface-400">Page {orderPage} of {orderTotalPages}</p>
                        <div className="flex gap-1.5">
                          <button 
                            onClick={() => setOrderPage(p => Math.max(1, p - 1))} 
                            disabled={orderPage === 1} 
                            className="p-2 border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-xl disabled:opacity-40 hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => setOrderPage(p => Math.min(orderTotalPages, p + 1))} 
                            disabled={orderPage === orderTotalPages} 
                            className="p-2 border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-xl disabled:opacity-40 hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4. Users Administration Tab (Admin only) */}
            {tab === 'users' && isAdmin && (
              <div className="bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-6 gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100">User Directory ({users.length})</h3>
                    <p className="text-xs text-surface-400 dark:text-surface-500">Elevate roles, block bad-actors, or view active profiles</p>
                  </div>
                  <div className="relative max-w-xs w-full">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
                    <input 
                      type="text" 
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search users..."
                      className="w-full pl-9 pr-3 py-2 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                </div>

                {usersLoading ? (
                  <div className="flex justify-center py-20"><LoadingSpinner size="md" text="Compiling user accounts database..." /></div>
                ) : (
                  <div className="overflow-x-auto -mx-6">
                    <table className="w-full text-sm min-w-[600px]">
                      <thead>
                        <tr className="bg-surface-50 dark:bg-surface-800/50 border-y border-surface-100 dark:border-surface-800 text-surface-500 dark:text-surface-400">
                          <th className="text-left py-3 px-6 text-2xs font-bold uppercase tracking-wider">User details</th>
                          <th className="text-left py-3 px-6 text-2xs font-bold uppercase tracking-wider">Email Address</th>
                          <th className="text-left py-3 px-6 text-2xs font-bold uppercase tracking-wider">Phone number</th>
                          <th className="text-center py-3 px-6 text-2xs font-bold uppercase tracking-wider">Current Role</th>
                          <th className="text-center py-3 px-6 text-2xs font-bold uppercase tracking-wider">Status</th>
                          <th className="text-center py-3 px-6 text-2xs font-bold uppercase tracking-wider">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.map((u) => (
                          <tr key={u._id || u.id} className="border-b border-surface-100 dark:border-surface-800 hover:bg-surface-50/50 dark:hover:bg-surface-800/30 transition-colors">
                            <td className="py-4 px-6">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-brand-600 flex items-center justify-center text-white text-xs font-black">
                                  {u.name?.[0]?.toUpperCase() || '?'}
                                </div>
                                <span className="font-bold text-surface-900 dark:text-surface-100">{u.name}</span>
                              </div>
                            </td>
                            <td className="py-4 px-6 text-surface-600 dark:text-surface-300 font-semibold">{u.email}</td>
                            <td className="py-4 px-6 text-surface-500 dark:text-surface-400">{u.phoneNumber || u.phone_number || '--'}</td>
                            <td className="py-4 px-6 text-center">
                              <select
                                value={u.role || 'user'}
                                onChange={(e) => handleUpdateUserRole(u._id || u.id, e.target.value)}
                                className="px-2 py-1.5 border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 rounded-xl text-xs font-bold capitalize focus:outline-none"
                              >
                                <option value="user">User</option>
                                <option value="seller">Seller</option>
                                <option value="admin">Admin</option>
                              </select>
                            </td>
                            <td className="py-4 px-6 text-center">
                              <span className={`inline-block text-[10px] font-bold uppercase px-3 py-1 rounded-full ${
                                u.isActive !== false ? 'bg-success-50 text-success-700 dark:bg-success-900/20 dark:text-success-400' : 'bg-danger-50 text-danger-700 dark:bg-danger-900/20 dark:text-danger-400'
                              }`}>
                                {u.isActive !== false ? 'Active' : 'Blocked'}
                              </span>
                            </td>
                            <td className="py-4 px-6 text-center">
                              <button 
                                onClick={() => handleToggleUserBlock(u)} 
                                className={`p-2 rounded-xl transition-all font-bold text-xs flex items-center gap-1 mx-auto ${
                                  u.isActive !== false 
                                    ? 'text-danger-600 hover:bg-danger-50' 
                                    : 'text-success-600 hover:bg-success-50'
                                }`}
                                title={u.isActive !== false ? 'Block Account' : 'Unblock Account'}
                              >
                                {u.isActive !== false ? (
                                  <>
                                    <Lock className="w-3.5 h-3.5" /> Block
                                  </>
                                ) : (
                                  <>
                                    <Unlock className="w-3.5 h-3.5" /> Activate
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* 5. Analytics Tab */}
            {tab === 'analytics' && (
              <div className="space-y-6">
                
                {/* Visualizations Graphs */}
                {analyticsLoading ? (
                  <div className="flex justify-center py-20 bg-white rounded-3xl"><LoadingSpinner size="md" text="Plotting aggregation charts..." /></div>
                ) : analytics ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    
                    {/* AreaChart: Revenue Curves */}
                    {analytics.monthlyTrends && analytics.monthlyTrends.length > 0 && (
                      <div className="bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6">
                        <h4 className="text-sm font-bold tracking-tight text-surface-900 dark:text-surface-100 mb-6">Revenue Growth Curves</h4>
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={analytics.monthlyTrends} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                              <defs>
                                <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.25}/>
                                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.03)" vertical={false} />
                              <XAxis dataKey="month" stroke="#94a3b8" fontSize={10} tickLine={false} />
                              <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} formatter={(val) => `₹${val}`} />
                              <Tooltip formatter={(value) => [`₹${value}`, 'Revenue']} contentStyle={{ background: '#1e293b', border: 'none', borderRadius: '12px', color: '#f8fafc' }} />
                              <Area type="monotone" dataKey="sales" stroke="#6366f1" strokeWidth={2.5} fillOpacity={1} fill="url(#revenueGrad)" />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}

                    {/* BarChart: Top Products Sales */}
                    {analytics.topProducts && analytics.topProducts.length > 0 && (
                      <div className="bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6">
                        <h4 className="text-sm font-bold tracking-tight text-surface-900 dark:text-surface-100 mb-6">Best Selling Product Metrics</h4>
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={analytics.topProducts} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.03)" vertical={false} />
                              <XAxis dataKey="name" stroke="#94a3b8" fontSize={9} tickLine={false} />
                              <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                              <Tooltip contentStyle={{ background: '#1e293b', border: 'none', borderRadius: '12px', color: '#f8fafc' }} />
                              <Bar dataKey="quantity" fill="#10b981" radius={[6, 6, 0, 0]}>
                                {analytics.topProducts.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'][index % 5]} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}

                    {/* Stock Alert Summary */}
                    <div className="bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6 lg:col-span-2">
                      <h4 className="text-sm font-bold text-surface-900 dark:text-surface-100 mb-4">Stock Alerts & Inventory Summary</h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-2xl border border-amber-100/50 flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <AlertCircle className="w-5 h-5 text-amber-600" />
                            <span className="text-xs font-bold text-amber-800 dark:text-amber-400">Low Stock Listings</span>
                          </div>
                          <span className="text-xl font-black text-amber-700 dark:text-amber-400">
                            {products.filter(p => p.stock > 0 && p.stock <= 10).length}
                          </span>
                        </div>
                        
                        <div className="p-4 bg-danger-50 dark:bg-danger-900/20 rounded-2xl border border-red-100/50 flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <X className="w-5 h-5 text-danger-500" />
                            <span className="text-xs font-bold text-danger-800 dark:text-danger-400">Out of Stock Listings</span>
                          </div>
                          <span className="text-xl font-black text-danger-700 dark:text-danger-400">
                            {products.filter(p => p.stock === 0).length}
                          </span>
                        </div>

                        <div className="p-4 bg-success-50 dark:bg-success-900/20 rounded-2xl border border-green-100/50 flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <Package className="w-5 h-5 text-success-600" />
                            <span className="text-xs font-bold text-success-800 dark:text-success-400">Total Units Restocked</span>
                          </div>
                          <span className="text-xl font-black text-success-700 dark:text-success-400">
                            {products.reduce((sum, p) => sum + p.stock, 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>

                  </div>
                ) : (
                  <div className="text-center py-20 bg-white rounded-3xl"><p className="text-surface-400">No aggregation insights available yet</p></div>
                )}
              </div>
            )}

            {/* 6. Coupons Management Tab (Admin only) */}
            {tab === 'coupons' && isAdmin && (
              <div className="bg-white dark:bg-surface-900 rounded-3xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100">Promotional Coupons</h3>
                    <p className="text-xs text-surface-400 dark:text-surface-500">Provide percentage and fixed discount checkout incentives</p>
                  </div>
                  <button 
                    onClick={() => setShowCouponForm(!showCouponForm)}
                    className="flex items-center gap-1 px-4 py-2 bg-gradient-to-r from-brand-600 to-indigo-600 text-white rounded-xl text-xs font-bold hover:shadow-btn hover:-translate-y-px transition-transform duration-200 active:scale-[0.97]"
                  >
                    <Plus className="w-4 h-4" /> Create Coupon
                  </button>
                </div>

                {showCouponForm && (
                  <motion.form 
                    onSubmit={handleCreateCoupon}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="border border-surface-250 dark:border-surface-800 rounded-2xl p-5 mb-6 space-y-4 bg-surface-50 dark:bg-surface-800/40"
                  >
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Coupon Code</label>
                        <input 
                          type="text" 
                          value={couponForm.code} 
                          onChange={(e) => setCouponForm(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                          placeholder="e.g., WINTER50"
                          required
                          className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                      <div>
                        <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Short Description</label>
                        <input 
                          type="text" 
                          value={couponForm.description} 
                          onChange={(e) => setCouponForm(prev => ({ ...prev, description: e.target.value }))}
                          placeholder="e.g., Get 50% discount on cart value..."
                          required
                          className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Discount Type</label>
                        <select 
                          value={couponForm.discount_type} 
                          onChange={(e) => setCouponForm(prev => ({ ...prev, discount_type: e.target.value }))}
                          className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                        >
                          <option value="percentage">Percentage (%)</option>
                          <option value="fixed">Fixed Flat Rate (₹)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Discount Value</label>
                        <input 
                          type="number" 
                          value={couponForm.discount_value} 
                          onChange={(e) => setCouponForm(prev => ({ ...prev, discount_value: e.target.value }))}
                          placeholder="e.g., 50"
                          required
                          className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                      <div>
                        <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Min. Cart Value (₹)</label>
                        <input 
                          type="number" 
                          value={couponForm.min_order_amount} 
                          onChange={(e) => setCouponForm(prev => ({ ...prev, min_order_amount: e.target.value }))}
                          placeholder="e.g., 999"
                          className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Max Cap Discount (₹)</label>
                        <input 
                          type="number" 
                          value={couponForm.max_discount} 
                          onChange={(e) => setCouponForm(prev => ({ ...prev, max_discount: e.target.value }))}
                          placeholder="e.g., 200"
                          className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                      <div>
                        <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Total Usage Limit</label>
                        <input 
                          type="number" 
                          value={couponForm.usage_limit} 
                          onChange={(e) => setCouponForm(prev => ({ ...prev, usage_limit: e.target.value }))}
                          placeholder="e.g., 500"
                          className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                      <div>
                        <label className="block text-2xs font-bold text-surface-700 dark:text-surface-300 mb-1 uppercase tracking-wider">Valid Until</label>
                        <input 
                          type="date" 
                          value={couponForm.valid_until} 
                          onChange={(e) => setCouponForm(prev => ({ ...prev, valid_until: e.target.value }))}
                          className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2 justify-end pt-3">
                      <button 
                        type="submit" 
                        disabled={couponSaving}
                        className="px-5 py-2 bg-gradient-to-r from-brand-600 to-indigo-600 text-white rounded-xl text-xs font-bold shadow-btn hover:shadow-btn-hover hover:-translate-y-px transition-all disabled:opacity-60"
                      >
                        {couponSaving ? 'Generating...' : 'Create Promo Code'}
                      </button>
                      <button 
                        type="button" 
                        onClick={() => setShowCouponForm(false)} 
                        className="px-5 py-2 border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300 rounded-xl text-xs hover:bg-surface-50 dark:hover:bg-surface-800 font-bold transition-all"
                      >
                        Cancel
                      </button>
                    </div>
                  </motion.form>
                )}

                {coupons.length === 0 ? (
                  <div className="text-center py-20">
                    <Tag className="w-12 h-12 text-surface-300 mx-auto mb-3" />
                    <p className="text-surface-400 text-sm">No promo codes registered</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {coupons.map((c) => (
                      <div 
                        key={c.id} 
                        className="border border-surface-200 dark:border-surface-800 rounded-2xl p-4 flex items-center justify-between hover:bg-surface-50/50 dark:hover:bg-surface-800/35 transition-all duration-300 shadow-sm"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-warning-50 dark:bg-warning-900/20 rounded-xl flex items-center justify-center">
                            <Tag className="w-5 h-5 text-warning-600" />
                          </div>
                          <div>
                            <p className="font-black text-sm text-surface-900 dark:text-surface-50">{c.code}</p>
                            <p className="text-2xs text-surface-550 dark:text-surface-400 mt-0.5">{c.description}</p>
                            <p className="text-[10px] text-surface-400 mt-0.5">
                              Value: <span className="font-bold text-surface-650 dark:text-surface-300">{c.discount_type === 'percentage' ? `${c.discount_value}% Off` : formatINR(c.discount_value)}</span> | Cap: <span className="font-bold">{c.max_discount ? formatINR(c.max_discount) : 'Unlimited'}</span>
                            </p>
                          </div>
                        </div>
                        <div className="text-right flex flex-col items-end gap-2">
                          <button 
                            type="button"
                            onClick={() => toggleCouponStatus(c.id)}
                            className={`text-[10px] font-bold uppercase px-3 py-1 rounded-full shadow-badge transition-colors ${
                              c.is_active ? 'bg-success-100 text-success-700' : 'bg-danger-100 text-danger-700'
                            }`}
                          >
                            {c.is_active ? 'Active' : 'Inactive'}
                          </button>
                          <p className="text-[10px] text-surface-400">Used: {c.usage_count} times</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
