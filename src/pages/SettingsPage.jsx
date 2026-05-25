import { useState, useEffect } from 'react';
import { 
  Bell, Shield, Eye, Settings, Keyboard, CircleUser, HelpCircle, Save, 
  CreditCard, Wallet, Award, Trash2, Plus, X, Lock, Unlock, Sparkles, AlertTriangle, Edit2, Key
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

export default function SettingsPage() {
  const { profile, updateProfile, setup2FA, enable2FA, disable2FA } = useAuth();
  
  const [activeTab, setActiveTab] = useState('profile');
  const [settings, setSettings] = useState({
    emailUpdates: true,
    orderTracking: true,
    promotionalOffers: false,
    twoFactor: false,
    publicProfile: true,
    autoTheme: false,
  });

  // 2FA modal state
  const [mfaModalOpen, setMfaModalOpen]     = useState(false);
  const [mfaSecret, setMfaSecret]           = useState('');
  const [mfaQrCode, setMfaQrCode]           = useState('');
  const [mfaVerifyCode, setMfaVerifyCode]   = useState('');
  const [mfaVerifying, setMfaVerifying]     = useState(false);
  const [mfaInitializing, setMfaInitializing] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Flipkart-inspired Personal Details form state
  const [profileForm, setProfileForm] = useState({
    name: '',
    phone: '',
    gender: 'male',
    altPhone: '',
    dob: ''
  });

  // Sync state with authenticated user details
  useEffect(() => {
    if (profile) {
      setProfileForm({
        name: profile.name || '',
        phone: profile.phone || '',
        gender: profile.gender || 'male',
        altPhone: profile.altPhone || '',
        dob: profile.dob || ''
      });
      // Sync twoFactor toggle with real DB value
      setSettings(prev => ({ ...prev, twoFactor: !!profile.two_factor_enabled }));
    }
  }, [profile]);

  // Flipkart-inspired payments and loyalty states
  const [savedCards, setSavedCards] = useState(() => {
    const local = localStorage.getItem('saved_cards');
    if (local) {
      try {
        return JSON.parse(local);
      } catch (e) {
        console.error('Failed to parse saved cards:', e);
      }
    }
    return [
      { id: 'card-1', cardType: 'visa', last4: '4892', expiry: '12/28', cardHolder: 'Rahul Sharma', brandColor: 'from-blue-600 to-indigo-700' },
      { id: 'card-2', cardType: 'mastercard', last4: '1095', expiry: '05/29', cardHolder: 'Rahul Sharma', brandColor: 'from-slate-800 to-slate-950' }
    ];
  });
  const [showAddCard, setShowAddCard] = useState(false);
  const [newCard, setNewCard] = useState({ number: '', name: '', expiry: '', cvv: '', cardType: 'visa' });
  const [payLaterActive, setPayLaterActive] = useState(true);
  const [editingCardId, setEditingCardId] = useState(null);

  // Sync saved cards state with localStorage
  useEffect(() => {
    localStorage.setItem('saved_cards', JSON.stringify(savedCards));
  }, [savedCards]);

  const toggle = (key) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // ── Real 2FA handlers ──────────────────────────────────────────────────────

  const handleToggle2FA = async () => {
    if (settings.twoFactor) {
      // Currently enabled → disable
      if (!window.confirm('WARNING: Disabling Two-Factor Authentication reduces your account security. Are you sure?')) return;
      toast.loading('Deactivating 2FA...', { id: '2fa-disable' });
      const res = await disable2FA();
      if (res.success) {
        toast.success('2FA disabled successfully.', { id: '2fa-disable' });
        setSettings(prev => ({ ...prev, twoFactor: false }));
      } else {
        toast.error(res.message || 'Failed to disable 2FA.', { id: '2fa-disable' });
      }
    } else {
      // Currently disabled → start setup
      setMfaInitializing(true);
      toast.loading('Generating authenticator keys...', { id: '2fa-init' });
      const res = await setup2FA();
      setMfaInitializing(false);
      if (res.success) {
        toast.success('Keys generated! Scan the QR code.', { id: '2fa-init' });
        setMfaSecret(res.secret);
        setMfaQrCode(res.qrCodeUrl);
        setMfaVerifyCode('');
        setMfaModalOpen(true);
      } else {
        toast.error(res.message || 'Failed to start 2FA setup.', { id: '2fa-init' });
      }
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
      setSettings(prev => ({ ...prev, twoFactor: true }));
      setMfaModalOpen(false);
    } else {
      toast.error(res.message || 'Verification failed. Check your code and try again.');
    }
  };

  const handleSave = () => {
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      toast.success('Settings saved successfully!');
    }, 1000);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileForm.name.trim()) {
      toast.error('Full name is required');
      return;
    }

    setSavingProfile(true);
    try {
      const result = await updateProfile({
        name: profileForm.name.trim(),
        phone_number: profileForm.phone.trim(),
        gender: profileForm.gender,
        altPhone: profileForm.altPhone.trim(),
        dob: profileForm.dob
      });
      if (result.success) {
        toast.success('Personal details updated successfully!');
      } else {
        toast.error(result.message || 'Failed to update personal details');
      }
    } catch (err) {
      console.error(err);
      toast.error('An error occurred while saving profile changes.');
    } finally {
      setSavingProfile(false);
    }
  };

  const tabs = [
    { id: 'profile', label: 'Personal Information', icon: CircleUser },
    { id: 'general', label: 'General Settings', icon: Settings },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'payments', label: 'Saved Cards & Wallet', icon: CreditCard },
    { id: 'security', label: 'Security & Privacy', icon: Shield },
  ];

  return (
    <>
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 transition-colors duration-300">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 bg-brand-600/10 text-brand-600 rounded-xl flex items-center justify-center">
          <Settings className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-surface-900 dark:text-white">Account Settings</h1>
          <p className="text-sm text-surface-500 dark:text-surface-400">Manage your profile, preferences, and payment security details</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar Navigation */}
        <div className="w-full lg:w-64 flex-shrink-0 flex flex-col gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all text-left ${
                  active
                    ? 'bg-brand-600 text-white shadow-btn'
                    : 'text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800'
                }`}
              >
                <Icon className="w-4.5 h-4.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Settings Panel */}
        <div className="flex-1 bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 rounded-2xl p-6 sm:p-8 shadow-card">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* A. Personal Information Tab (Flipkart inspired) */}
              {activeTab === 'profile' && (
                <div className="space-y-8 animate-scale-in">
                  
                  {/* Premium User Profile Banner */}
                  <div className="flex flex-col sm:flex-row items-center gap-5 p-6 bg-gradient-to-br from-brand-600 to-indigo-650 rounded-3xl text-white shadow-card">
                    <div className="w-20 h-20 bg-white/10 rounded-full border border-white/20 flex items-center justify-center text-2xl font-black shadow-inner-sm">
                      {profile?.name?.[0]?.toUpperCase() || 'U'}
                    </div>
                    <div className="text-center sm:text-left">
                      <h3 className="text-lg font-bold">{profile?.name || 'User Profile'}</h3>
                      <p className="text-xs text-white/70 mt-0.5">{profile?.email}</p>
                      <span className="inline-block bg-white/15 border border-white/20 text-[10px] font-bold uppercase tracking-wider px-3.5 py-1 rounded-full mt-3">
                        {profile?.role === 'admin' ? 'Administrator Account' : profile?.role === 'seller' ? 'Seller Merchant' : 'Loyal Customer'}
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleSaveProfile} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Full Name</label>
                        <input
                          type="text"
                          value={profileForm.name}
                          onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                          required
                          placeholder="Rahul Sharma"
                          className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Mobile Number</label>
                        <input
                          type="tel"
                          value={profileForm.phone}
                          onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                          placeholder="10-digit number"
                          className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Email Address</label>
                        <div className="relative">
                          <input
                            type="email"
                            value={profile?.email || ''}
                            disabled
                            className="w-full px-4 py-2.5 pr-20 border border-surface-200 dark:border-surface-700 rounded-xl bg-surface-50 dark:bg-surface-800/40 text-sm text-surface-500 dark:text-surface-400 cursor-not-allowed"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-full border border-emerald-500/20">
                            Verified
                          </span>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Date of Birth</label>
                        <input
                          type="date"
                          value={profileForm.dob}
                          onChange={(e) => setProfileForm({ ...profileForm, dob: e.target.value })}
                          className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                    </div>

                    {/* Gender Selector: Card style */}
                    <div>
                      <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-3">Gender</label>
                      <div className="grid grid-cols-3 gap-4">
                        {[
                          { id: 'male', label: 'Male' },
                          { id: 'female', label: 'Female' },
                          { id: 'other', label: 'Other' }
                        ].map((g) => {
                          const isSelected = profileForm.gender === g.id;
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => setProfileForm({ ...profileForm, gender: g.id })}
                              className={`py-3 px-4 rounded-xl border text-sm font-semibold transition-all duration-200 ${
                                isSelected
                                  ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-400 font-bold shadow-sm'
                                  : 'border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-750'
                              }`}
                            >
                              {g.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Alternate Mobile Number (Optional)</label>
                      <input
                        type="tel"
                        value={profileForm.altPhone}
                        onChange={(e) => setProfileForm({ ...profileForm, altPhone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                        placeholder="Alternate phone number"
                        className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm text-surface-900 dark:text-surface-100 placeholder:text-surface-400 focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div className="pt-4 border-t border-surface-100 dark:border-surface-800 flex justify-end gap-3">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl font-medium shadow-btn hover:shadow-btn-hover transition-all active:scale-[0.97]"
                      >
                        {savingProfile ? (
                          <>
                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Updating details...
                          </>
                        ) : (
                          <>
                            <Save className="w-4 h-4" />
                            Update Personal Details
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* 1. General Preferences Tab */}
              {activeTab === 'general' && (
                <div className="space-y-6">
                  <h2 className="text-lg font-bold text-surface-900 dark:text-white border-b border-surface-100 dark:border-surface-800 pb-3">
                    General Preferences
                  </h2>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Language</label>
                      <select className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm focus:ring-2 focus:ring-brand-500 text-surface-900 dark:text-surface-100">
                        <option>English (India)</option>
                        <option>Hindi (हिन्दी)</option>
                        <option>Spanish (Español)</option>
                        <option>German (Deutsch)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-surface-700 dark:text-surface-300 mb-1.5">Currency</label>
                      <select className="w-full px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-sm focus:ring-2 focus:ring-brand-500 text-surface-900 dark:text-surface-100">
                        <option>INR (₹) - Indian Rupee</option>
                        <option>USD ($) - US Dollar</option>
                        <option>EUR (€) - Euro</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-surface-50 dark:bg-surface-950 rounded-xl border border-surface-100 dark:border-surface-850">
                    <div className="space-y-1 pr-4">
                      <p className="text-sm font-semibold text-surface-900 dark:text-white">Auto-Sync Theme</p>
                      <p className="text-xs text-surface-500 dark:text-surface-400">Match system theme choices automatically</p>
                    </div>
                    <button
                      onClick={() => toggle('autoTheme')}
                      className={`w-11 h-6 rounded-full transition-colors flex items-center p-1 ${
                        settings.autoTheme ? 'bg-brand-600' : 'bg-surface-250 dark:bg-surface-750'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 bg-white rounded-full shadow-md transition-transform transform ${
                          settings.autoTheme ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {/* 2. Notification Preferences Tab */}
              {activeTab === 'notifications' && (
                <div className="space-y-6">
                  <h2 className="text-lg font-bold text-surface-900 dark:text-white border-b border-surface-100 dark:border-surface-800 pb-3">
                    Notification Choices
                  </h2>
                  
                  <div className="space-y-4">
                    {[
                      { id: 'emailUpdates', title: 'Email Notifications', desc: 'Receive newsletters, recommendations, and update alerts.' },
                      { id: 'orderTracking', title: 'Order & Delivery Alerts', desc: 'Updates on order shipping, package transit, and dispatch status.' },
                      { id: 'promotionalOffers', title: 'Coupons & Promotions', desc: 'Get notified of exclusive discounts, promotional events, and flash sales.' },
                    ].map((item) => (
                      <div key={item.id} className="flex items-center justify-between p-4 bg-surface-50 dark:bg-surface-950 rounded-xl border border-surface-100 dark:border-surface-850">
                        <div className="space-y-0.5 pr-4">
                          <p className="text-sm font-semibold text-surface-900 dark:text-white">{item.title}</p>
                          <p className="text-xs text-surface-500 dark:text-surface-400">{item.desc}</p>
                        </div>
                        <button
                          onClick={() => toggle(item.id)}
                          className={`w-11 h-6 rounded-full transition-colors flex items-center p-1 ${
                            settings[item.id] ? 'bg-brand-600' : 'bg-surface-250 dark:bg-surface-750'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 bg-white rounded-full shadow-md transition-transform transform ${
                              settings[item.id] ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Flipkart-Inspired Payments & Wallet Tab */}
              {activeTab === 'payments' && (
                <div className="space-y-8 animate-scale-in">
                  {/* A. SuperCoins & Rewards Widget */}
                  <div className="bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/20 rounded-2xl p-5 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-amber-500 text-white rounded-2xl flex items-center justify-center shadow-glow">
                        <Award className="w-6 h-6 animate-pulse" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-surface-900 dark:text-white">EShop Plus Membership</h3>
                        <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold mt-0.5">{profile?.name} — Premium Member Tier</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center gap-1 bg-amber-500 text-white px-3 py-1 rounded-xl text-xs font-bold shadow-sm">
                        <Sparkles className="w-3.5 h-3.5" />
                        142 SuperCoins
                      </div>
                      <p className="text-[10px] text-surface-400 mt-1">₹142 worth of discount cash</p>
                    </div>
                  </div>

                  {/* B. EShop Pay Later */}
                  <div className="bg-surface-50 dark:bg-surface-950 border border-surface-200 dark:border-surface-850 rounded-2xl p-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-brand-500/10 text-brand-600 dark:text-brand-400 rounded-xl flex items-center justify-center">
                          <Wallet className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-surface-900 dark:text-white">EShop Pay Later</p>
                          <p className="text-xs text-surface-500 dark:text-surface-400">Pre-approved credit line for rapid one-click checkout.</p>
                        </div>
                      </div>
                      <button
                        onClick={() => setPayLaterActive(!payLaterActive)}
                        className={`w-11 h-6 rounded-full transition-colors flex items-center p-1 ${
                          payLaterActive ? 'bg-brand-600' : 'bg-surface-250 dark:bg-surface-750'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 bg-white rounded-full shadow-md transition-transform transform ${
                            payLaterActive ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                    {payLaterActive && (
                      <div className="mt-4 pt-4 border-t border-surface-200/50 dark:border-surface-800/50 grid grid-cols-2 gap-4 text-center">
                        <div className="bg-white dark:bg-surface-900 border border-surface-200/60 dark:border-surface-800 rounded-xl p-2.5">
                          <p className="text-[10px] text-surface-400 font-bold uppercase tracking-wider">Approved Limit</p>
                          <p className="text-sm font-black text-surface-900 dark:text-white mt-0.5">₹15,000</p>
                        </div>
                        <div className="bg-white dark:bg-surface-900 border border-surface-200/60 dark:border-surface-800 rounded-xl p-2.5">
                          <p className="text-[10px] text-surface-400 font-bold uppercase tracking-wider">Available Balance</p>
                          <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-0.5">₹12,500</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* C. Saved Cards Section */}
                  <div>
                    <div className="flex justify-between items-center mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-surface-900 dark:text-white">Saved Debit & Credit Cards</h3>
                        <p className="text-xs text-surface-500 dark:text-surface-400">Securely saved options for seamless checkouts.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (showAddCard) {
                            setEditingCardId(null);
                            setNewCard({ number: '', name: '', expiry: '', cvv: '', cardType: 'visa' });
                          }
                          setShowAddCard(!showAddCard);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                      >
                        {showAddCard ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        {showAddCard ? 'Cancel' : 'Add New Card'}
                      </button>
                    </div>

                    <AnimatePresence>
                      {showAddCard && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden mb-6 bg-surface-50 dark:bg-surface-950 border border-surface-200 dark:border-surface-850 rounded-2xl p-5"
                        >
                          <h4 className="text-xs font-bold text-surface-900 dark:text-white uppercase tracking-wider mb-3">
                            {editingCardId ? 'Edit Card Details' : 'Add Debit/Credit Card'}
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[10px] font-bold text-surface-400 uppercase tracking-wider mb-1">Card Number</label>
                              <input
                                type="text"
                                value={newCard.number}
                                onChange={(e) => setNewCard({ ...newCard, number: e.target.value.replace(/\D/g, '').slice(0, 16) })}
                                placeholder="16-digit card number"
                                className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:ring-2 focus:ring-brand-500 text-surface-900 dark:text-surface-100"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-surface-400 uppercase tracking-wider mb-1">Card Holder Name</label>
                              <input
                                type="text"
                                value={newCard.name}
                                onChange={(e) => setNewCard({ ...newCard, name: e.target.value })}
                                placeholder="e.g. Rahul Sharma"
                                className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:ring-2 focus:ring-brand-500 text-surface-900 dark:text-surface-100"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[10px] font-bold text-surface-400 uppercase tracking-wider mb-1">Expiry (MM/YY)</label>
                                <input
                                  type="text"
                                  value={newCard.expiry}
                                  onChange={(e) => {
                                    let val = e.target.value.replace(/\D/g, '');
                                    if (val.length > 2) val = `${val.slice(0, 2)}/${val.slice(2, 4)}`;
                                    setNewCard({ ...newCard, expiry: val.slice(0, 5) });
                                  }}
                                  placeholder="MM/YY"
                                  className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:ring-2 focus:ring-brand-500 text-surface-900 dark:text-surface-100"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-surface-400 uppercase tracking-wider mb-1">CVV</label>
                                <input
                                  type="password"
                                  value={newCard.cvv}
                                  onChange={(e) => setNewCard({ ...newCard, cvv: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                                  placeholder="3 digits"
                                  className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:ring-2 focus:ring-brand-500 text-surface-900 dark:text-surface-100"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-surface-400 uppercase tracking-wider mb-1">Card Brand</label>
                              <select
                                value={newCard.cardType}
                                onChange={(e) => setNewCard({ ...newCard, cardType: e.target.value })}
                                className="w-full px-3 py-2 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-xs focus:ring-2 focus:ring-brand-500 text-surface-900 dark:text-surface-100"
                              >
                                <option value="visa">Visa</option>
                                <option value="mastercard">Mastercard</option>
                                <option value="rupay">Rupay</option>
                              </select>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (newCard.number.length < 16 || !newCard.name || newCard.expiry.length < 5 || newCard.cvv.length < 3) {
                                toast.error('Please fill in complete card details.');
                                return;
                              }
                              const colors = {
                                visa: 'from-blue-600 to-indigo-700',
                                mastercard: 'from-slate-800 to-slate-950',
                                rupay: 'from-emerald-600 to-teal-700'
                              };

                              if (editingCardId) {
                                setSavedCards(savedCards.map(c => c.id === editingCardId ? {
                                  ...c,
                                  cardType: newCard.cardType,
                                  last4: newCard.number.startsWith('•') ? c.last4 : newCard.number.slice(-4),
                                  expiry: newCard.expiry,
                                  cardHolder: newCard.name,
                                  brandColor: colors[newCard.cardType] || 'from-indigo-600 to-indigo-800'
                                } : c));
                                setEditingCardId(null);
                                setShowAddCard(false);
                                setNewCard({ number: '', name: '', expiry: '', cvv: '', cardType: 'visa' });
                                toast.success('Card updated successfully!');
                                return;
                              }

                              const added = {
                                id: 'card-' + Date.now(),
                                cardType: newCard.cardType,
                                last4: newCard.number.slice(-4),
                                expiry: newCard.expiry,
                                cardHolder: newCard.name,
                                brandColor: colors[newCard.cardType] || 'from-indigo-600 to-indigo-800'
                              };
                              setSavedCards([...savedCards, added]);
                              setShowAddCard(false);
                              setNewCard({ number: '', name: '', expiry: '', cvv: '', cardType: 'visa' });
                              toast.success('Card saved successfully!');
                            }}
                            className="mt-4 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                          >
                            {editingCardId ? 'Update Card Details' : 'Save Card Details'}
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {savedCards.map((card) => (
                        <div
                          key={card.id}
                          className={`relative bg-gradient-to-br ${card.brandColor} rounded-2xl p-5 text-white shadow-card overflow-hidden group min-h-[150px] flex flex-col justify-between`}
                        >
                          {/* Chip + Brand */}
                          <div className="flex justify-between items-start">
                            <div className="w-8 h-6 bg-amber-400/85 rounded-md border border-amber-350 shadow-sm relative overflow-hidden flex-shrink-0">
                              <div className="absolute inset-x-0.5 top-1 bottom-1 border-y border-amber-600/30 flex justify-between">
                                <div className="w-0.5 h-full bg-amber-600/20" />
                                <div className="w-0.5 h-full bg-amber-600/20" />
                                <div className="w-0.5 h-full bg-amber-600/20" />
                              </div>
                            </div>
                            <span className="text-xs font-black tracking-widest uppercase italic">
                              {card.cardType}
                            </span>
                          </div>

                          {/* Card Number */}
                          <div className="my-4 text-center">
                            <p className="text-sm font-black tracking-widest font-mono">
                              •••• •••• •••• {card.last4}
                            </p>
                          </div>

                          {/* Expiry + Holder */}
                          <div className="flex justify-between items-end">
                            <div>
                              <p className="text-[8px] text-white/50 font-bold uppercase tracking-wider">Card Holder</p>
                              <p className="text-xs font-bold tracking-wide truncate max-w-[150px]">{card.cardHolder}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-[8px] text-white/50 font-bold uppercase tracking-wider">Expires</p>
                              <p className="text-xs font-black tracking-wide font-mono">{card.expiry}</p>
                            </div>
                          </div>

                          {/* Edit Button */}
                          <button
                            onClick={() => {
                              setEditingCardId(card.id);
                              setNewCard({
                                number: '••••••••••••' + card.last4,
                                name: card.cardHolder,
                                expiry: card.expiry,
                                cvv: '123',
                                cardType: card.cardType
                              });
                              setShowAddCard(true);
                            }}
                            className="absolute top-2 right-10 opacity-0 group-hover:opacity-100 p-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-white/80 hover:text-white transition-all duration-200"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Button */}
                          <button
                            onClick={() => {
                              if (window.confirm('Remove this saved card?')) {
                                setSavedCards(savedCards.filter((c) => c.id !== card.id));
                                toast.success('Card removed');
                              }
                            }}
                            className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1.5 bg-white/10 hover:bg-red-600/30 rounded-lg text-white/80 hover:text-white transition-all duration-200"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* D. Deactivate Account */}
                  <div className="border-t border-surface-100 dark:border-surface-800 pt-6">
                    <div className="bg-red-500/5 border border-red-500/10 rounded-2xl p-5 flex items-start gap-4">
                      <AlertTriangle className="w-6 h-6 text-red-500 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <h4 className="text-sm font-bold text-surface-900 dark:text-white">Deactivate Account</h4>
                        <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 leading-relaxed">
                          Deactivating your account will temporarily disable your profile and hide your name and reviews from public listings. You can reactivate your account at any time by logging back in.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Are you sure you want to deactivate your EShop profile? You will be logged out immediately.')) {
                              toast.loading('Suspending profile...', { id: 'deactivate' });
                              setTimeout(() => {
                                toast.success('Profile deactivated successfully. Redirecting...', { id: 'deactivate' });
                                localStorage.removeItem('auth_token');
                                localStorage.removeItem('refresh_token');
                                window.location.href = '/';
                              }, 1500);
                            }
                          }}
                          className="mt-3 px-4 py-2 border border-red-500/20 bg-red-500/10 hover:bg-red-600 hover:text-white text-red-600 dark:text-red-400 rounded-xl text-xs font-semibold transition-all"
                        >
                          Deactivate My Profile
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. Security & Privacy Tab */}
              {activeTab === 'security' && (
                <div className="space-y-6">
                  <h2 className="text-lg font-bold text-surface-900 dark:text-white border-b border-surface-100 dark:border-surface-800 pb-3">
                    Security & Privacy Controls
                  </h2>
                  
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-surface-50 dark:bg-surface-950 rounded-xl border border-surface-100 dark:border-surface-850">
                      <div className="space-y-0.5 pr-4">
                        <p className="text-sm font-semibold text-surface-900 dark:text-white flex items-center gap-2">
                          <Key className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                          Two-Factor Authentication
                          {settings.twoFactor && (
                            <span className="inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-full border border-emerald-500/20">
                              <Shield className="w-2.5 h-2.5" /> ACTIVE
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-surface-500 dark:text-surface-400">
                          {settings.twoFactor
                            ? 'Your account is protected with TOTP app-based verification.'
                            : 'Secure your profile by enabling TOTP authenticator app verification on login.'}
                        </p>
                      </div>
                      <button
                        onClick={handleToggle2FA}
                        disabled={mfaInitializing}
                        className={`w-11 h-6 rounded-full transition-colors flex items-center p-1 disabled:opacity-60 ${
                          settings.twoFactor ? 'bg-emerald-500' : 'bg-surface-250 dark:bg-surface-750'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 bg-white rounded-full shadow-md transition-transform transform ${
                            settings.twoFactor ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-surface-50 dark:bg-surface-950 rounded-xl border border-surface-100 dark:border-surface-850">
                      <div className="space-y-0.5 pr-4">
                        <p className="text-sm font-semibold text-surface-900 dark:text-white">Public Profile Visibility</p>
                        <p className="text-xs text-surface-500 dark:text-surface-400">Allow other users to see your wishlist and product review scores.</p>
                      </div>
                      <button
                        onClick={() => toggle('publicProfile')}
                        className={`w-11 h-6 rounded-full transition-colors flex items-center p-1 ${
                          settings.publicProfile ? 'bg-brand-600' : 'bg-surface-250 dark:bg-surface-750'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 bg-white rounded-full shadow-md transition-transform transform ${
                            settings.publicProfile ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Actions */}
              {activeTab !== 'payments' && activeTab !== 'profile' && (
                <div className="pt-6 border-t border-surface-100 dark:border-surface-800 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl font-medium shadow-btn hover:shadow-btn-hover transition-all active:scale-[0.97]"
                  >
                    {saving ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        Save Settings
                      </>
                    )}
                  </button>
                </div>
              )}

            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>

      {/* ── 2FA Setup Modal ────────────────────────────────────────────────── */}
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
            {/* Modal */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-surface-900 rounded-3xl border border-surface-200 dark:border-surface-800 p-6 sm:p-8 shadow-2xl z-10 overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between mb-5 pb-3 border-b border-surface-100 dark:border-surface-800">
                <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                  Setup Authenticator App
                </h3>
                <button
                  onClick={() => setMfaModalOpen(false)}
                  className="p-1.5 text-surface-400 hover:text-surface-700 dark:hover:text-surface-200 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 text-xs text-surface-600 dark:text-surface-400 leading-relaxed">
                <p>1. Scan this QR Code in your authenticator app (Google Authenticator, Authy, Microsoft Authenticator):</p>

                {/* QR Code */}
                {mfaQrCode ? (
                  <div className="bg-white p-3 rounded-2xl border border-surface-150 w-44 h-44 mx-auto shadow-sm flex items-center justify-center">
                    <img src={mfaQrCode} alt="2FA QR Code" className="w-full h-full" />
                  </div>
                ) : (
                  <div className="w-44 h-44 bg-surface-100 dark:bg-surface-800 rounded-2xl mx-auto flex items-center justify-center">
                    <span className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
                  </div>
                )}

                {/* Manual secret */}
                <div className="bg-surface-50 dark:bg-surface-850 p-3 rounded-xl border border-surface-100 dark:border-surface-800">
                  <p className="font-semibold text-surface-700 dark:text-surface-300 mb-1">Can't scan the QR code?</p>
                  <p className="mb-2">Enter this secret key manually in your app:</p>
                  <span className="font-mono bg-white dark:bg-surface-900 px-2.5 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 select-all font-bold text-center block w-full text-[13px] tracking-wider text-surface-900 dark:text-white">
                    {mfaSecret}
                  </span>
                </div>

                {/* Verification form */}
                <form onSubmit={handleVerifyAndEnable2FA} className="space-y-3.5 pt-2 border-t border-surface-100 dark:border-surface-800">
                  <div>
                    <label className="block text-xs font-semibold text-surface-700 dark:text-surface-300 mb-1.5">
                      2. Enter the 6-digit code from your app:
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      pattern="\d{6}"
                      required
                      autoFocus
                      placeholder="e.g. 123456"
                      value={mfaVerifyCode}
                      onChange={(e) => setMfaVerifyCode(e.target.value.replace(/\D/g, ''))}
                      className="w-full text-center tracking-widest text-lg font-bold px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl bg-white dark:bg-surface-800 text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 transition-all"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={mfaVerifying}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white font-semibold rounded-xl shadow-btn transition-all"
                    >
                      {mfaVerifying ? (
                        <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Verifying...</>
                      ) : (
                        <><Lock className="w-4 h-4" /> Verify &amp; Enable</>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMfaModalOpen(false)}
                      className="px-4 py-2.5 border border-surface-200 dark:border-surface-700 rounded-xl text-sm font-semibold text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
