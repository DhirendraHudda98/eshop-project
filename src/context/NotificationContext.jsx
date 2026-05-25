import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import api from '../lib/api';

const NotificationContext = createContext(null);

const POLL_INTERVAL_MS = 30_000; // Poll every 30 seconds

export function NotificationProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [preferences, setPreferences] = useState(null);
  const pollRef = useRef(null);

  // ── Fetch Notifications ─────────────────────────────────────────────────────
  const fetchNotifications = useCallback(async (pageNum = 1, replace = true) => {
    if (!isAuthenticated) return;
    try {
      setLoading(true);
      const res = await api.get(`/notifications?page=${pageNum}&limit=20`);
      if (res?.success && res?.data) {
        const { notifications: data, unreadCount: count, totalPages: pages, total: tot } = res.data;
        setNotifications((prev) => replace ? (data || []) : [...prev, ...(data || [])]);
        setUnreadCount(count || 0);
        setTotalPages(pages || 1);
        setTotal(tot || 0);
        setPage(pageNum);
      }
    } catch (err) {
      // Silently fail — notification errors shouldn't break the UI
      console.warn('[NotificationContext] Fetch failed:', err?.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  // ── Fetch Preferences ───────────────────────────────────────────────────────
  const fetchPreferences = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await api.get('/notifications/preferences');
      if (res?.success) setPreferences(res.data?.preferences);
    } catch (err) {
      console.warn('[NotificationContext] Preferences fetch failed:', err.message);
    }
  }, [isAuthenticated]);

  // ── Update Preferences ──────────────────────────────────────────────────────
  const updatePreferences = useCallback(async (updates) => {
    try {
      const res = await api.put('/notifications/preferences', updates);
      if (res?.success) setPreferences(res.data?.preferences);
      return res?.data?.preferences;
    } catch (err) {
      console.warn('[NotificationContext] Preferences update failed:', err.message);
      throw err;
    }
  }, []);

  // ── Mark Single As Read ─────────────────────────────────────────────────────
  const markAsRead = useCallback(async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      console.warn('[NotificationContext] Mark read failed:', err.message);
    }
  }, []);

  // ── Mark All As Read ────────────────────────────────────────────────────────
  const markAllAsRead = useCallback(async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.warn('[NotificationContext] Mark all read failed:', err.message);
    }
  }, []);

  // ── Delete Notification ─────────────────────────────────────────────────────
  const deleteNotification = useCallback(async (id) => {
    try {
      await api.delete(`/notifications/${id}`);
      setNotifications((prev) => {
        const removed = prev.find((n) => n._id === id);
        if (removed && !removed.isRead) setUnreadCount((c) => Math.max(0, c - 1));
        return prev.filter((n) => n._id !== id);
      });
      setTotal((t) => Math.max(0, t - 1));
    } catch (err) {
      console.warn('[NotificationContext] Delete failed:', err.message);
    }
  }, []);

  // ── Load More ───────────────────────────────────────────────────────────────
  const loadMore = useCallback(() => {
    if (page < totalPages) fetchNotifications(page + 1, false);
  }, [page, totalPages, fetchNotifications]);

  // ── Start Polling ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      setPreferences(null);
      clearInterval(pollRef.current);
      return;
    }

    // Initial load
    fetchNotifications(1, true);
    fetchPreferences();

    // Poll for new notifications
    pollRef.current = setInterval(() => {
      fetchNotifications(1, true);
    }, POLL_INTERVAL_MS);

    return () => clearInterval(pollRef.current);
  }, [isAuthenticated, fetchNotifications, fetchPreferences]);

  const value = {
    notifications,
    unreadCount,
    loading,
    page,
    totalPages,
    total,
    preferences,
    fetchNotifications,
    fetchPreferences,
    updatePreferences,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    loadMore,
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
};
