import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  User, 
  MapPin, 
  Plus, 
  Pencil, 
  Trash2, 
  Package, 
  Heart, 
  ShoppingCart, 
  Settings, 
  ChevronRight, 
  Shield, 
  Mail, 
  Phone, 
  Laptop, 
  Smartphone, 
  Globe, 
  Lock, 
  Unlock, 
  Key,
  X,
  Home,
  Briefcase
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import api from '../lib/api';
import { supabase } from '../lib/supabase';
import { mongoIdToUuid } from '../context/CartContext';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import toast from 'react-hot-toast';

const INDIAN_STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Delhi'];

const QUICK_LINKS = [
  { label: 'My Orders', icon: Package, path: '/orders', color: 'text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-900/30' },
  { label: 'Wishlist', icon: Heart, path: '/wishlist', color: 'text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-900/30' },
  { label: 'Shopping Cart', icon: ShoppingCart, path: '/cart', color: 'text-success-600 dark:text-success-400 bg-success-50 dark:bg-success-900/30' },
];

export default function ProfilePage({ onNavigate }) {
  const { 
    profile, 
    addresses, 
    updateProfile, 
    addAddress, 
    updateAddress, 
    deleteAddress, 
    setup2FA, 
    enable2FA, 
    disable2FA, 
    logout 
  } = useAuth();
  
  const { cart } = useCart();
  const { items: wishlistItems } = useWishlist();

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: profile?.name || '', phone: profile?.phone || '' });
  const [saving, setSaving] = useState(false);

  // Address states
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState(null);
  const [addrForm, setAddrForm] = useState({ label: 'home', full_name: '', phone: '', address_line1: '', address_line2: '', city: '', state: '', pincode: '', is_default: false });
  const [addrSaving, setAddrSaving] = useState(false);

  // Microservices Order Count
  const [orderCount, setOrderCount] = useState(0);

  // Security and Session states
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  
  // 2FA Setup states
  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaQrCode, setMfaQrCode] = useState('');
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [mfaVerifying, setMfaVerifying] = useState(false);

  // Sync profile details into form when profile updates
  useEffect(() => {
    if (profile) {
      setProfileForm({ name: profile.name || '', phone: profile.phone || '' });
    }
  }, [profile]);

  // Fetch Order Count from Supabase
  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const userUuid = mongoIdToUuid(profile.id);
        const { count, error } = await supabase
          .from('orders')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', userUuid);
        if (!error) {
          setOrderCount(count || 0);
        }
      } catch (err) {
        console.error('Failed to load orders count:', err);
      }
    };

    if (profile?.id) {
      fetchOrders();
    }
  }, [profile?.id]);

  // Fetch Session activity log on mount
  const fetchSessions = async () => {
    setSessionsLoading(true);
    try {
      const res = await api.get('/auth/activity');
      if (res.success && Array.isArray(res.data)) {
        setSessions(res.data);
      }
    } catch (err) {
      console.error('Failed to load session activities:', err);
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (profile?.id) {
      fetchSessions();
    }
  }, [profile?.id]);

  const handleSaveProfile = async () => {
    setSaving(true);
    const success = await updateProfile({ name: profileForm.name, phone_number: profileForm.phone });
    setSaving(false);
    if (success) {
      toast.success('Profile updated successfully!');
      setEditingProfile(false);
    }
  };

  const handleSaveAddress = async () => {
    if (!addrForm.full_name || !addrForm.phone || !addrForm.address_line1 || !addrForm.city || !addrForm.state || !addrForm.pincode) {
      toast.error('Please fill in all required address fields.');
      return;
    }
    setAddrSaving(true);
    let result;
    if (editingAddrId) {
      result = await updateAddress(editingAddrId, addrForm);
    } else {
      result = await addAddress(addrForm);
    }
    setAddrSaving(false);
    if (result.success) {
      toast.success(editingAddrId ? 'Address updated!' : 'Address added successfully!');
      setShowAddressForm(false);
      setEditingAddrId(null);
      setAddrForm({ label: 'home', full_name: '', phone: '', address_line1: '', address_line2: '', city: '', state: '', pincode: '', is_default: false });
    } else {
      toast.error(result.message || 'Failed to save address.');
    }
  };

  const startEditAddr = (addr) => {
    const addrId = addr._id || addr.id;
    setAddrForm({ 
      label: addr.label, 
      full_name: addr.full_name, 
      phone: addr.phone, 
      address_line1: addr.address_line1, 
      address_line2: addr.address_line2 || '', 
      city: addr.city, 
      state: addr.state, 
      pincode: addr.pincode, 
      is_default: addr.is_default 
    });
    setEditingAddrId(addrId);
    setShowAddressForm(true);
  };

  const handleDeleteAddress = async (addr) => {
    const addrId = addr._id || addr.id;
    toast.loading('Deleting address...', { id: 'del-addr' });
    const res = await deleteAddress(addrId);
    if (res.success) {
      toast.success('Address deleted successfully!', { id: 'del-addr' });
    } else {
      toast.error('Failed to delete address.', { id: 'del-addr' });
    }
  };

  // 2FA setups
  const handleInitiate2FA = async () => {
    toast.loading('Generating authenticating keys...', { id: '2fa-init' });
    const res = await setup2FA();
    if (res.success) {
      toast.success('Keys generated!', { id: '2fa-init' });
      setMfaSecret(res.secret);
      setMfaQrCode(res.qrCodeUrl);
      setMfaVerifyCode('');
      setMfaModalOpen(true);
    } else {
      toast.error('Failed to initialize 2FA setup.', { id: '2fa-init' });
    }
  };

  const handleVerifyAndEnable2FA = async (e) => {
    e.preventDefault();
    if (mfaVerifyCode.trim().length !== 6) {
      toast.error('Please enter a valid 6-digit code.');
      return;
    }
    setMfaVerifying(true);
    const res = await enable2FA(mfaVerifyCode.trim());
    setMfaVerifying(false);
    if (res.success) {
      toast.success('Two-Factor Authentication is now ENABLED!');
      setMfaModalOpen(false);
      fetchSessions(); // Refresh sessions
    } else {
      toast.error(res.message || 'Validation failed. Check code and try again.');
    }
  };

  const handleDisable2FA = async () => {
    if (window.confirm('WARNING: Disabling Two-Factor Authentication reduces your account security. Are you sure you want to proceed?')) {
      toast.loading('Deactivating 2FA protection...', { id: '2fa-disable' });
      const res = await disable2FA();
      if (res.success) {
        toast.success('2FA protection disabled.', { id: '2fa-disable' });
        fetchSessions();
      } else {
        toast.error('Failed to deactivate 2FA.', { id: '2fa-disable' });
      }
    }
  };

  const handleLogout = async () => { 
    await logout(); 
    onNavigate('/'); 
  };

  const stats = [
    { label: 'Orders', value: orderCount, icon: Package },
    { label: 'Wishlist', value: wishlistItems?.length || 0, icon: Heart },
    { label: 'Cart', value: cart?.totalItems || 0, icon: ShoppingCart },
  ];

  const getDeviceIcon = (deviceStr) => {
    if (!deviceStr) return Globe;
    const lower = deviceStr.toLowerCase();
    if (lower.includes('phone') || lower.includes('mobile') || lower.includes('ios') || lower.includes('android')) {
      return Smartphone;
    }
    return Laptop;
  };

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 pt-20">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6"
      >
        <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100 mb-6 tracking-tight">My Profile</h1>

        <div className="flex flex-col lg:flex-row gap-5">
          {/* Left sidebar card panel */}
          <div className="lg:w-64 flex-shrink-0 space-y-5">
            {/* Profile Summary Card */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.1 }}
              className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6 text-center"
            >
              <div className="w-20 h-20 bg-gradient-to-br from-brand-600 to-brand-700 rounded-2xl flex items-center justify-center text-white text-2xl font-bold mx-auto shadow-btn">
                {profile?.name?.[0]?.toUpperCase() || 'U'}
              </div>
              <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mt-4 tracking-tight">
                {profile?.name || 'EShop Customer'}
              </h2>
              <p className="text-sm text-surface-500 dark:text-surface-400 mt-0.5 break-all">
                {profile?.email || 'Mobile User'}
              </p>
              
              <div className="flex flex-wrap justify-center gap-1.5 mt-2.5">
                {profile?.role === 'admin' && (
                  <Badge variant="primary">Admin</Badge>
                )}
                {profile?.two_factor_enabled ? (
                  <Badge variant="success" className="flex items-center gap-1">
                    <Shield className="w-2.5 h-2.5" /> 2FA Active
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-surface-400 border-surface-200 dark:border-surface-700">
                    2FA Disabled
                  </Badge>
                )}
              </div>

              {/* Quick stats items */}
              <div className="grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-surface-100 dark:border-surface-800">
                {stats.map(({ label, value }) => (
                  <div key={label} className="text-center">
                    <p className="text-lg font-bold text-surface-900 dark:text-surface-100">{value}</p>
                    <p className="text-[10px] text-surface-500 dark:text-surface-400 font-medium">{label}</p>
                  </div>
                ))}
              </div>

              <Button
                variant="outline"
                size="sm"
                className="w-full mt-4 flex items-center justify-center gap-1.5"
                onClick={() => setEditingProfile(!editingProfile)}
              >
                <Pencil className="w-3.5 h-3.5" /> Edit Profile
              </Button>
            </motion.div>

            {/* Quick Links Nav */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.2 }}
              className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-2 space-y-0.5"
            >
              {QUICK_LINKS.map(({ label, icon: Icon, path, color }) => (
                <button
                  key={path}
                  onClick={() => onNavigate(path)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 transition-all duration-200 group"
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="flex-1 text-left">{label}</span>
                  <ChevronRight className="w-4 h-4 text-surface-400 dark:text-surface-500 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors" />
                </button>
              ))}
            </motion.div>

            {/* Logout button */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.3 }}
            >
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-danger-600 dark:text-danger-400 hover:bg-danger-50 dark:hover:bg-danger-900/20 transition-all duration-200 border border-transparent hover:border-danger-100 dark:hover:border-danger-900/30"
              >
                Sign Out
              </button>
            </motion.div>
          </div>

          {/* Right workspace details area */}
          <div className="flex-1 min-w-0 space-y-5">
            
            {/* 1. Edit Profile Form View */}
            {editingProfile && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6"
              >
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 tracking-tight">Edit Profile</h3>
                  <button 
                    onClick={() => setEditingProfile(false)} 
                    className="p-1.5 text-surface-400 hover:text-surface-650 dark:hover:text-surface-300 transition-colors rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5 font-medium">Full Name</label>
                    <input 
                      type="text" 
                      value={profileForm.name} 
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} 
                      className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200" 
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5 font-medium">Phone Number</label>
                    <div className="relative">
                      <input 
                        type="tel" 
                        value={profileForm.phone} 
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} 
                        placeholder="Mobile with country code (e.g. +919876543210)" 
                        className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200" 
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button onClick={handleSaveProfile} disabled={saving} size="sm">
                      {saving ? 'Saving...' : 'Save Changes'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setEditingProfile(false)}>Cancel</Button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* 2. Account Information details */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.15 }}
              className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6"
            >
              <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 tracking-tight mb-4">Account Information</h3>
              <div className="space-y-3">
                <div className="flex items-center gap-3 py-1">
                  <div className="w-9 h-9 bg-surface-50 dark:bg-surface-800 rounded-xl flex items-center justify-center">
                    <Mail className="w-4 h-4 text-surface-500 dark:text-surface-400" />
                  </div>
                  <div>
                    <p className="text-[10px] text-surface-500 dark:text-surface-400 font-medium">Email Address</p>
                    <p className="text-sm font-semibold text-surface-900 dark:text-surface-100 break-all">{profile?.email || 'Not Provided'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 py-1">
                  <div className="w-9 h-9 bg-surface-50 dark:bg-surface-800 rounded-xl flex items-center justify-center">
                    <Phone className="w-4 h-4 text-surface-500 dark:text-surface-400" />
                  </div>
                  <div>
                    <p className="text-[10px] text-surface-500 dark:text-surface-400 font-medium">Mobile Number</p>
                    <p className="text-sm font-semibold text-surface-900 dark:text-surface-100">{profile?.phone || 'Not Provided'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 py-1">
                  <div className="w-9 h-9 bg-surface-50 dark:bg-surface-800 rounded-xl flex items-center justify-center">
                    <Shield className="w-4 h-4 text-surface-500 dark:text-surface-400" />
                  </div>
                  <div>
                    <p className="text-[10px] text-surface-500 dark:text-surface-400 font-medium">Security Access Role</p>
                    <p className="text-sm font-semibold text-surface-900 dark:text-surface-100 capitalize">{profile?.role || 'user'}</p>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* 3. Production-grade 2FA Security System Section */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.2 }}
              className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6 overflow-hidden relative"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 tracking-tight flex items-center gap-2">
                    <Key className="w-5 h-5 text-brand-600 dark:text-brand-400" /> Two-Factor Authentication (2FA)
                  </h3>
                  <p className="text-xs text-surface-500 dark:text-surface-400">
                    Add an extra layer of protection by requiring a security code from Google Authenticator during login.
                  </p>
                </div>
                <div>
                  {profile?.two_factor_enabled ? (
                    <Button 
                      variant="outline" 
                      onClick={handleDisable2FA}
                      className="text-danger-600 hover:text-white hover:bg-danger-600 border-danger-200 hover:border-transparent transition-all flex items-center gap-1 text-xs"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Disable 2FA
                    </Button>
                  ) : (
                    <Button 
                      onClick={handleInitiate2FA}
                      className="bg-brand-600 text-white hover:bg-brand-700 flex items-center gap-1 text-xs shadow-btn"
                    >
                      <Lock className="w-3.5 h-3.5" /> Setup 2FA App
                    </Button>
                  )}
                </div>
              </div>
            </motion.div>

            {/* 4. Active login sessions and devices section */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.22 }}
              className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6"
            >
              <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 tracking-tight flex items-center gap-2 mb-4">
                <Laptop className="w-5 h-5 text-brand-600 dark:text-brand-400" /> Active Login Sessions
              </h3>
              
              {sessionsLoading ? (
                <div className="flex items-center justify-center py-6 gap-2">
                  <span className="w-5 h-5 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs text-surface-500 dark:text-surface-400">Loading active sessions...</span>
                </div>
              ) : sessions.length === 0 ? (
                <p className="text-center text-xs text-surface-400 py-4">No active login log history found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-surface-100 dark:border-surface-800 text-surface-400 font-semibold">
                        <th className="py-2.5">Device</th>
                        <th className="py-2.5">IP Address</th>
                        <th className="py-2.5">Location</th>
                        <th className="py-2.5">Last Active</th>
                        <th className="py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-100 dark:divide-surface-800/50">
                      {sessions.map((s) => {
                        const DeviceIcon = getDeviceIcon(s.deviceInfo);
                        return (
                          <tr key={s.id} className="text-surface-700 dark:text-surface-300">
                            <td className="py-3 flex items-center gap-2 font-medium text-surface-900 dark:text-white">
                              <DeviceIcon className="w-4 h-4 text-surface-400" />
                              <span>{s.deviceInfo || 'Unknown Client'}</span>
                            </td>
                            <td className="py-3 font-mono">{s.ipAddress}</td>
                            <td className="py-3 flex items-center gap-1">
                              <Globe className="w-3.5 h-3.5 text-brand-500" />
                              <span>{s.location || 'India'}</span>
                            </td>
                            <td className="py-3">{new Date(s.createdAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}</td>
                            <td className="py-3 text-right">
                              {s.isCurrent ? (
                                <Badge variant="success">Current Session</Badge>
                              ) : (
                                <Badge variant="outline" className="border-surface-200 dark:border-surface-700">Active</Badge>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.div>

            {/* 5. Saved Addresses Section */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.25 }}
              className="bg-white dark:bg-surface-900 rounded-2xl border border-surface-200/80 dark:border-surface-800 shadow-card p-6"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 tracking-tight flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-brand-600 dark:text-brand-400" /> Saved Addresses
                </h3>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => { 
                    setShowAddressForm(true); 
                    setEditingAddrId(null); 
                    setAddrForm({ label: 'home', full_name: '', phone: '', address_line1: '', address_line2: '', city: '', state: '', pincode: '', is_default: false }); 
                  }}
                  className="flex items-center gap-1 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" /> Add New
                </Button>
              </div>

              {/* Interactive Address Create/Edit view */}
              {showAddressForm && (
                <div className="bg-surface-50 dark:bg-surface-800/40 rounded-2xl border border-surface-200 dark:border-surface-700 p-5 mb-4 space-y-3">
                  <div className="flex gap-2">
                    {[
                      { key: 'home', label: 'Home', icon: Home },
                      { key: 'work', label: 'Work', icon: Briefcase },
                      { key: 'other', label: 'Other', icon: MapPin },
                    ].map(({ key, label: labelName, icon: Icon }) => (
                      <button 
                        key={key} 
                        type="button" 
                        onClick={() => setAddrForm({ ...addrForm, label: key })} 
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 ${
                          addrForm.label === key 
                            ? 'bg-brand-600 text-white shadow-btn' 
                            : 'bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-700 text-surface-650 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {labelName}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-surface-700 dark:text-surface-300 mb-1 font-medium">Full Name *</label>
                      <input type="text" value={addrForm.full_name} onChange={(e) => setAddrForm({ ...addrForm, full_name: e.target.value })} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-surface-700 dark:text-surface-300 mb-1 font-medium">Phone Number (10 digits) *</label>
                      <input type="tel" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} maxLength={10} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-surface-700 dark:text-surface-300 mb-1 font-medium">Address Line 1 (House No, Street) *</label>
                    <input type="text" value={addrForm.address_line1} onChange={(e) => setAddrForm({ ...addrForm, address_line1: e.target.value })} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-surface-700 dark:text-surface-300 mb-1 font-medium">Address Line 2 (Apartment, Area) (Optional)</label>
                    <input type="text" value={addrForm.address_line2} onChange={(e) => setAddrForm({ ...addrForm, address_line2: e.target.value })} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-surface-700 dark:text-surface-300 mb-1 font-medium">City *</label>
                      <input type="text" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-surface-700 dark:text-surface-300 mb-1 font-medium">State *</label>
                      <select value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200">
                        <option value="">Select State</option>
                        {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-surface-700 dark:text-surface-300 mb-1 font-medium">Pincode (6 digits) *</label>
                      <input type="text" value={addrForm.pincode} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} maxLength={6} className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all duration-200" />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-surface-605 dark:text-surface-400 cursor-pointer py-1">
                    <input type="checkbox" checked={addrForm.is_default} onChange={(e) => setAddrForm({ ...addrForm, is_default: e.target.checked })} className="rounded border-surface-300 dark:border-surface-700 text-brand-600 focus:ring-brand-500 w-4 h-4" /> 
                    <span>Set as default address</span>
                  </label>
                  <div className="flex gap-2">
                    <Button onClick={handleSaveAddress} disabled={addrSaving} size="sm">
                      {addrSaving ? 'Saving...' : 'Save Address'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => { setShowAddressForm(false); setEditingAddrId(null); }}>Cancel</Button>
                  </div>
                </div>
              )}

              {addresses.length === 0 && !showAddressForm && (
                <div className="text-center py-8">
                  <div className="w-14 h-14 bg-surface-100 dark:bg-surface-800 rounded-2xl flex items-center justify-center mx-auto mb-3">
                    <MapPin className="w-7 h-7 text-surface-400 dark:text-surface-500" />
                  </div>
                  <p className="text-surface-500 dark:text-surface-400 text-sm">No saved addresses yet.</p>
                  <p className="text-surface-400 dark:text-surface-500 text-xs mt-1">Add an address for faster checkout</p>
                </div>
              )}
              
              <div className="space-y-3">
                {addresses.map((addr) => {
                  const addrId = addr._id || addr.id;
                  return (
                    <div key={addrId} className="bg-surface-50 dark:bg-surface-800/40 rounded-2xl border border-surface-200/80 dark:border-surface-700 p-4 hover:shadow-card-hover transition-shadow duration-300 flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1.5">
                          {addr.label === 'home' && (
                            <span className="inline-flex items-center gap-1 bg-brand-50 dark:bg-brand-950/40 text-brand-650 dark:text-brand-400 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                              <Home className="w-3 h-3" /> Home
                            </span>
                          )}
                          {addr.label === 'work' && (
                            <span className="inline-flex items-center gap-1 bg-violet-50 dark:bg-violet-950/40 text-violet-650 dark:text-violet-400 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                              <Briefcase className="w-3 h-3" /> Work
                            </span>
                          )}
                          {addr.label !== 'home' && addr.label !== 'work' && (
                            <span className="inline-flex items-center gap-1 bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider animate-fade-in">
                              <MapPin className="w-3 h-3" /> {addr.label || 'Other'}
                            </span>
                          )}
                          {addr.is_default && <Badge variant="primary" className="text-[10px]">Default</Badge>}
                        </div>
                        <p className="font-semibold text-surface-900 dark:text-surface-100 text-sm">{addr.full_name}</p>
                        <p className="text-surface-500 dark:text-surface-400 text-sm mt-0.5">{addr.address_line1}{addr.address_line2 ? `, ${addr.address_line2}` : ''}</p>
                        <p className="text-surface-500 dark:text-surface-400 text-sm">{addr.city}, {addr.state} - {addr.pincode}</p>
                        <p className="text-surface-500 dark:text-surface-400 text-sm">Phone: {addr.phone}</p>
                      </div>
                      <div className="flex gap-1">
                        <button onClick={() => startEditAddr(addr)} className="p-1.5 text-surface-400 dark:text-surface-500 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition-all duration-200"><Pencil className="w-4 h-4" /></button>
                        <button onClick={() => handleDeleteAddress(addr)} className="p-1.5 text-surface-400 dark:text-surface-500 hover:text-danger-600 dark:hover:text-danger-400 hover:bg-danger-50 dark:hover:bg-danger-900/20 rounded-lg transition-all duration-200"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </div>
      </motion.div>

      {/* 2FA SETUP MODAL DIALOG */}
      <AnimatePresence>
        {mfaModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMfaModalOpen(false)}
              className="absolute inset-0 bg-surface-950/60 backdrop-blur-sm"
            />
            {/* Modal Content */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-surface-900 rounded-3xl border border-surface-200 dark:border-surface-800 p-6 sm:p-8 shadow-2xl z-10 overflow-hidden"
            >
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-surface-100 dark:border-surface-800">
                <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 tracking-tight flex items-center gap-2">
                  <Shield className="w-5 h-5 text-brand-600 dark:text-brand-400" /> Setup Authenticator App
                </h3>
                <button 
                  onClick={() => setMfaModalOpen(false)} 
                  className="p-1.5 text-surface-400 hover:text-surface-650 dark:hover:text-surface-300 transition-colors rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 text-xs text-surface-600 dark:text-surface-400 leading-relaxed">
                <p>
                  1. Scan this QR Code inside your authenticator app (such as Google Authenticator, Authy, or Microsoft Authenticator):
                </p>
                {/* QR Code image display */}
                {mfaQrCode ? (
                  <div className="bg-white p-3 rounded-2xl border border-surface-150 w-44 h-44 mx-auto shadow-sm flex items-center justify-center">
                    <img src={mfaQrCode} alt="2FA QR Code" className="w-full h-full" />
                  </div>
                ) : (
                  <div className="w-44 h-44 bg-surface-100 dark:bg-surface-800 rounded-2xl mx-auto flex items-center justify-center">
                    <span className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
                  </div>
                )}

                <div className="bg-surface-50 dark:bg-surface-850 p-3 rounded-xl border border-surface-100 dark:border-surface-800/80">
                  <p className="font-semibold text-surface-700 dark:text-surface-300 mb-1">
                    Can't scan the QR code?
                  </p>
                  <p className="mb-2">Enter this secret key manually in your app:</p>
                  <div className="flex items-center gap-2">
                    <span className="font-mono bg-white dark:bg-surface-900 px-2.5 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 select-all font-bold text-center block w-full text-[13px] tracking-wider text-surface-900 dark:text-white">
                      {mfaSecret}
                    </span>
                  </div>
                </div>

                <form onSubmit={handleVerifyAndEnable2FA} className="space-y-3.5 pt-2 border-t border-surface-100 dark:border-surface-800">
                  <div>
                    <label className="block text-xs font-semibold text-surface-700 dark:text-surface-300 mb-1.5">
                      2. Enter the 6-digit verification code from your App:
                    </label>
                    <input 
                      type="text" 
                      maxLength={6}
                      pattern="\d{6}"
                      required
                      placeholder="e.g. 123456" 
                      value={mfaVerifyCode} 
                      onChange={(e) => setMfaVerifyCode(e.target.value.replace(/\D/g, ''))}
                      className="w-full text-center tracking-widest text-lg font-bold px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-300 transition-all" 
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      type="submit" 
                      disabled={mfaVerifying}
                      className="flex-1 bg-brand-600 hover:bg-brand-700 text-white font-semibold shadow-btn"
                    >
                      {mfaVerifying ? 'Verifying...' : 'Verify & Enable'}
                    </Button>
                    <Button variant="outline" type="button" onClick={() => setMfaModalOpen(false)}>Cancel</Button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
