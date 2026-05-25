import { useState } from 'react';
import {
  Bell, ShoppingBag, Percent, ShieldCheck, CheckCircle2, Trash2,
  Settings, Mail, MessageSquare, Smartphone, ChevronRight, RotateCcw,
  Package, CreditCard, Truck
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

// ── Helpers ───────────────────────────────────────────────────────────────────

const timeAgo = (date) => {
  const diff = Date.now() - new Date(date).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const NOTIF_ICONS = {
  order_confirmation: <ShoppingBag className="w-4 h-4 text-blue-500" />,
  order_shipped: <Truck className="w-4 h-4 text-blue-500" />,
  order_delivered: <Package className="w-4 h-4 text-emerald-500" />,
  payment_success: <CreditCard className="w-4 h-4 text-emerald-500" />,
  payment_failed: <CreditCard className="w-4 h-4 text-red-500" />,
  otp: <ShieldCheck className="w-4 h-4 text-amber-500" />,
  offer: <Percent className="w-4 h-4 text-orange-500" />,
  general: <Bell className="w-4 h-4 text-purple-500" />,
};

const NOTIF_COLORS = {
  order_confirmation: 'bg-blue-50 dark:bg-blue-950/20',
  order_shipped: 'bg-blue-50 dark:bg-blue-950/20',
  order_delivered: 'bg-emerald-50 dark:bg-emerald-950/20',
  payment_success: 'bg-emerald-50 dark:bg-emerald-950/20',
  payment_failed: 'bg-red-50 dark:bg-red-950/20',
  otp: 'bg-amber-50 dark:bg-amber-950/20',
  offer: 'bg-orange-50 dark:bg-orange-950/20',
  general: 'bg-purple-50 dark:bg-purple-950/20',
};

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'order', label: 'Orders', types: ['order_confirmation', 'order_shipped', 'order_delivered'] },
  { id: 'payment', label: 'Payments', types: ['payment_success', 'payment_failed'] },
  { id: 'offer', label: 'Offers', types: ['offer'] },
  { id: 'security', label: 'Security', types: ['otp'] },
];

// ── Preferences Panel ─────────────────────────────────────────────────────────

function PreferencesPanel({ preferences, onUpdate }) {
  const [saving, setSaving] = useState(false);
  const [localPrefs, setLocalPrefs] = useState(preferences);

  const toggle = (channel, key) => {
    setLocalPrefs((prev) => ({
      ...prev,
      [channel]: { ...prev[channel], [key]: !prev[channel][key] },
    }));
  };

  const save = async () => {
    setSaving(true);
    try {
      await onUpdate(localPrefs);
      toast.success('Notification preferences saved!');
    } catch {
      toast.error('Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const Toggle = ({ checked, onChange, id }) => (
    <button
      id={id}
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`relative w-10 h-5.5 rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 ${checked ? 'bg-brand-600' : 'bg-surface-300 dark:bg-surface-600'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 bg-white rounded-full shadow transition-transform duration-200 ${checked ? 'translate-x-4.5' : 'translate-x-0'}`} />
    </button>
  );

  const PrefRow = ({ label, channelKey, prefKey }) => (
    <div className="flex items-center justify-between py-2.5">
      <span className="text-sm text-surface-700 dark:text-surface-300">{label}</span>
      <Toggle
        id={`pref-${channelKey}-${prefKey}`}
        checked={localPrefs?.[channelKey]?.[prefKey] ?? true}
        onChange={() => toggle(channelKey, prefKey)}
      />
    </div>
  );

  if (!localPrefs) return null;

  const channels = [
    {
      key: 'email', icon: <Mail className="w-4 h-4 text-blue-500" />, label: 'Email Notifications',
      rows: [
        { label: 'Order updates', prefKey: 'orderUpdates' },
        { label: 'Payment alerts', prefKey: 'paymentAlerts' },
        { label: 'Delivery updates', prefKey: 'deliveryUpdates' },
        { label: 'OTP codes', prefKey: 'otp' },
        { label: 'Offers & promotions', prefKey: 'offers' },
      ]
    },
    {
      key: 'sms', icon: <MessageSquare className="w-4 h-4 text-emerald-500" />, label: 'SMS Notifications',
      rows: [
        { label: 'Order updates', prefKey: 'orderUpdates' },
        { label: 'Delivery updates', prefKey: 'deliveryUpdates' },
        { label: 'OTP codes', prefKey: 'otp' },
        { label: 'Offers & promotions', prefKey: 'offers' },
      ]
    },
    {
      key: 'push', icon: <Smartphone className="w-4 h-4 text-purple-500" />, label: 'Push Notifications',
      rows: [
        { label: 'Order tracking', prefKey: 'orderTracking' },
        { label: 'Offers & promotions', prefKey: 'offers' },
        { label: 'System announcements', prefKey: 'system' },
      ]
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-surface-100 dark:border-surface-800 flex items-center gap-2">
        <Settings className="w-4 h-4 text-brand-600" />
        <h2 className="text-sm font-bold text-surface-900 dark:text-white">Notification Preferences</h2>
      </div>

      <div className="p-5 space-y-6">
        {channels.map((channel) => (
          <div key={channel.key}>
            {/* Channel Header Toggle */}
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                {channel.icon}
                <span className="text-sm font-semibold text-surface-800 dark:text-surface-200">{channel.label}</span>
              </div>
              <Toggle
                id={`pref-${channel.key}-enabled`}
                checked={localPrefs?.[channel.key]?.enabled ?? true}
                onChange={() => toggle(channel.key, 'enabled')}
              />
            </div>

            {/* Sub-preferences */}
            {localPrefs?.[channel.key]?.enabled && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="ml-6 border-l-2 border-surface-100 dark:border-surface-800 pl-4 divide-y divide-surface-50 dark:divide-surface-800"
              >
                {channel.rows.map((row) => (
                  <PrefRow key={row.prefKey} label={row.label} channelKey={channel.key} prefKey={row.prefKey} />
                ))}
              </motion.div>
            )}
          </div>
        ))}
      </div>

      <div className="px-5 py-3 border-t border-surface-100 dark:border-surface-800 flex justify-end gap-2">
        <button
          onClick={() => setLocalPrefs(preferences)}
          className="px-4 py-2 text-xs font-semibold text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 rounded-xl transition-colors"
        >
          Reset
        </button>
        <button
          onClick={save}
          disabled={saving}
          className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save Preferences'}
        </button>
      </div>
    </motion.div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function NotificationsPage() {
  const { isAuthenticated } = useAuth();
  const {
    notifications,
    unreadCount,
    loading,
    page,
    totalPages,
    preferences,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    loadMore,
    updatePreferences,
    fetchNotifications,
  } = useNotifications();

  const [filter, setFilter] = useState('all');
  const [showPrefs, setShowPrefs] = useState(false);

  // Filter notifications by tab
  const filteredList = (() => {
    if (filter === 'all') return notifications;
    const tab = FILTER_TABS.find((t) => t.id === filter);
    if (tab?.types) return notifications.filter((n) => tab.types.includes(n.type));
    return notifications;
  })();

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center">
        <Bell className="w-12 h-12 text-surface-300 dark:text-surface-600 mx-auto mb-4" />
        <h2 className="text-lg font-bold text-surface-800 dark:text-surface-200">Sign in to see notifications</h2>
        <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">Log in to view your order updates, offers, and alerts.</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-24 transition-colors duration-300">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brand-600/10 text-brand-600 rounded-xl flex items-center justify-center">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-surface-900 dark:text-white">Notifications</h1>
            <p className="text-sm text-surface-500 dark:text-surface-400">
              {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            onClick={() => fetchNotifications(1, true)}
            className="p-2 rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-surface-500 hover:text-brand-600 transition-all"
            title="Refresh"
          >
            <RotateCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => setShowPrefs((p) => !p)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${showPrefs ? 'bg-brand-600 text-white border-brand-600' : 'bg-surface-50 dark:bg-surface-800 border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-300 hover:border-brand-300 hover:text-brand-600'}`}
          >
            <Settings className="w-3.5 h-3.5" />
            Preferences
          </button>

          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="flex items-center gap-1.5 px-3 py-2 bg-surface-50 hover:bg-brand-50 hover:text-brand-600 dark:bg-surface-800 dark:hover:bg-brand-900/30 dark:hover:text-brand-400 border border-surface-200 dark:border-surface-700 rounded-xl text-xs font-semibold text-surface-600 dark:text-surface-300 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {/* Preferences Panel */}
      <AnimatePresence>
        {showPrefs && preferences && (
          <motion.div className="mb-6" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <PreferencesPanel preferences={preferences} onUpdate={updatePreferences} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter Tabs */}
      <div className="flex gap-1.5 overflow-x-auto scrollbar-hide mb-6 border-b border-surface-200 dark:border-surface-800 pb-px">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all -mb-px whitespace-nowrap ${
              filter === tab.id
                ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-bold'
                : 'border-transparent text-surface-500 hover:text-surface-800 dark:hover:text-white'
            }`}
          >
            {tab.label}
            {tab.id === 'all' && notifications.length > 0 && (
              <span className="ml-1.5 text-[10px] bg-surface-200 dark:bg-surface-700 text-surface-600 dark:text-surface-400 rounded-full px-1.5 py-0.5">
                {notifications.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Notification List */}
      <div className="space-y-2">
        <AnimatePresence mode="popLayout">
          {loading && notifications.length === 0 ? (
            // Skeleton loaders
            [1, 2, 3].map((i) => (
              <motion.div
                key={`skeleton-${i}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex gap-4 p-4 rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 animate-pulse"
              >
                <div className="w-9 h-9 bg-surface-200 dark:bg-surface-700 rounded-xl flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 bg-surface-200 dark:bg-surface-700 rounded-full w-3/4" />
                  <div className="h-2.5 bg-surface-100 dark:bg-surface-800 rounded-full w-1/2" />
                </div>
              </motion.div>
            ))
          ) : filteredList.length > 0 ? (
            filteredList.map((notif) => (
              <motion.div
                key={notif._id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={`flex gap-4 p-4 rounded-2xl border transition-all group ${
                  notif.isRead
                    ? 'bg-white dark:bg-surface-900 border-surface-200/80 dark:border-surface-800'
                    : 'bg-brand-50/30 dark:bg-brand-950/10 border-brand-100/50 dark:border-brand-900/30 shadow-sm'
                }`}
              >
                {/* Icon */}
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${NOTIF_COLORS[notif.type] || 'bg-surface-100 dark:bg-surface-800'}`}>
                  {NOTIF_ICONS[notif.type] || NOTIF_ICONS.general}
                </div>

                {/* Content */}
                <div className="flex-1 space-y-1 min-w-0" onClick={() => !notif.isRead && markAsRead(notif._id)} style={{ cursor: notif.isRead ? 'default' : 'pointer' }}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className={`text-sm font-semibold leading-tight ${notif.isRead ? 'text-surface-700 dark:text-surface-300' : 'text-surface-900 dark:text-white'}`}>
                      {notif.title}
                      {!notif.isRead && <span className="ml-2 inline-block w-2 h-2 bg-brand-500 rounded-full align-middle" />}
                    </h3>
                    <span className="text-[10px] text-surface-400 dark:text-surface-500 whitespace-nowrap flex-shrink-0">
                      {timeAgo(notif.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-surface-500 dark:text-surface-400 leading-relaxed">
                    {notif.message}
                  </p>
                  {/* Delivery status badges */}
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    {notif.emailSent && <span className="text-[10px] px-1.5 py-0.5 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 rounded-md font-medium">📧 Email sent</span>}
                    {notif.smsSent && <span className="text-[10px] px-1.5 py-0.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 rounded-md font-medium">📱 SMS sent</span>}
                    {notif.pushSent && <span className="text-[10px] px-1.5 py-0.5 bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-400 rounded-md font-medium">🔔 Push sent</span>}
                    {notif.status === 'retrying' && <span className="text-[10px] px-1.5 py-0.5 bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 rounded-md font-medium">⏳ Retrying</span>}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-1 flex-shrink-0">
                  {!notif.isRead && (
                    <button
                      onClick={() => markAsRead(notif._id)}
                      className="p-1.5 text-surface-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition-all"
                      title="Mark as read"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => deleteNotification(notif._id)}
                    className="p-1.5 text-surface-400 hover:text-danger-600 dark:hover:text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/20 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            ))
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-16 bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 rounded-2xl"
            >
              <div className="w-14 h-14 bg-surface-50 dark:bg-surface-800 text-surface-400 rounded-full flex items-center justify-center mx-auto mb-4">
                <Bell className="w-7 h-7" />
              </div>
              <h3 className="text-sm font-bold text-surface-800 dark:text-surface-200">
                {filter === 'all' ? 'No notifications yet' : `No ${filter} notifications`}
              </h3>
              <p className="text-xs text-surface-450 dark:text-surface-500 mt-1 max-w-xs mx-auto">
                {filter === 'all'
                  ? 'Order updates, payment confirmations, and offers will appear here.'
                  : `Switch to "All" to see all your notifications.`}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Load more */}
        {page < totalPages && filteredList.length > 0 && (
          <motion.div className="text-center pt-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <button
              onClick={loadMore}
              disabled={loading}
              className="px-6 py-2.5 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-sm font-medium text-surface-600 dark:text-surface-300 rounded-xl hover:border-brand-300 hover:text-brand-600 dark:hover:text-brand-400 transition-all disabled:opacity-60 flex items-center gap-2 mx-auto"
            >
              <ChevronRight className="w-4 h-4 rotate-90" />
              {loading ? 'Loading…' : 'Load more'}
            </button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
