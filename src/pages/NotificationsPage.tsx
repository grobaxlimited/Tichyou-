import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bell, CheckCheck } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { apiRequest, formatDate } from '../lib/api';
import type { NotificationItem } from '../types';
import { EmptyState } from '../components/ui/Primitives';

export function NotificationsPage() {
  const { user, navigate, refreshMe } = useApp();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      const sorted = [...(res.notifications || [])].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setItems(sorted);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const markRead = async (item: NotificationItem) => {
    if (!item.isRead) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
      try {
        await apiRequest(`/api/notifications/${item.id}/read`, { method: 'POST' });
        await refreshMe();
      } catch {
        // Keep optimistic read state on transient error; server sync retries on next load
      }
    }
    if (item.actionRoute) {
      navigate(item.actionRoute);
    }
  };

  const markAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      await refreshMe();
    } catch {
      // Keep optimistic read state
    }
  };

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title="Sign in to view notifications"
          description="Stay updated on tutor approvals, invitations, exams, certificates, and subscriptions."
          action={
            <button
              type="button"
              onClick={() => navigate('/auth?next=/notifications')}
              className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold cursor-pointer"
            >
              Sign In
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <button
        type="button"
        onClick={() => navigate('/profile')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A5A73] hover:text-[#1769E8] mb-5 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Profile
      </button>

      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-extrabold text-[#172B4D]">Notifications</h1>
        {items.some((i) => !i.isRead) && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1769E8] hover:text-[#0B47A1] cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" /> Mark all as read
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-40 rounded-2xl bg-[#F3F5F8] animate-pulse" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title="All caught up"
          description="You have no notifications yet."
        />
      ) : (
        <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => markRead(n)}
              className={`w-full text-left p-5 transition-colors cursor-pointer ${
                n.isRead ? 'bg-white hover:bg-[#F8FAFC]' : 'bg-[#F1F6FF] hover:bg-[#E5F0FF]'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-bold text-[#172B4D]">{n.title}</p>
                <span className="text-xs text-[#64748B] shrink-0">{formatDate(n.createdAt)}</span>
              </div>
              <p className="text-sm text-[#4A5A73] mt-1 leading-relaxed">{n.message}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
