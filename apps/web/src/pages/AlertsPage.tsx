import { useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  ExternalLink,
  Send,
  Smartphone,
  Trash2
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { NotificationSeverity } from '@atmos/shared';
import { AtmosMark } from '../components/AtmosMark';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { atmosApi } from '../services/apiClient';
import { useAtmosStore } from '../stores/atmosStore';

export function AlertsPage() {
  const [filter, setFilter] = useState<'all' | NotificationSeverity>('all');
  const notifications = useAtmosStore((s) => s.notifications);
  const unreadCount = useAtmosStore((s) => s.unreadCount);
  const setNotifications = useAtmosStore((s) => s.setNotifications);
  const monitoringStatus = useAtmosStore((s) => s.monitoringStatus);

  const push = usePushNotifications();

  const filtered =
    filter === 'all'
      ? notifications
      : notifications.filter((n) => n.severity === filter);

  const handleMarkRead = async (id: string) => {
    const next = notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
    setNotifications(next);
    try {
      await atmosApi.markNotificationRead(id);
    } catch {
      // noop
    }
  };

  const handleMarkAllRead = async () => {
    const next = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(next, 0);
    try {
      await atmosApi.markAllNotificationsRead();
    } catch {
      // noop
    }
  };

  const handleDelete = async (id: string) => {
    const next = notifications.filter((n) => n.id !== id);
    setNotifications(next);
    try {
      await atmosApi.deleteNotification(id);
    } catch {
      // noop
    }
  };

  const handleClearAll = async () => {
    setNotifications([], 0);
    try {
      await atmosApi.clearNotifications();
    } catch {
      // noop
    }
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-14">
      {/* Native Web Push Activation Card */}
      <section className="rounded-[24px] border border-[var(--border-hairline)] bg-[#151B20] p-6 text-[#F4F5EF] sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 font-mono text-xs text-[#D5FA52]">
              <BellRing className="h-4 w-4" />
              <span>NATIVE SYSTEM PUSH NOTIFICATIONS</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Smart Alerts & Background Protection
            </h1>
            <p className="mt-2 text-sm text-[#A4AEA9] leading-relaxed">
              Receive real operating-system banner and lock-screen notifications when your monitored location enters unhealthy AQI or when rain approaches — even while ATMOS is minimised or closed. Closed-app monitoring evaluates your authorised last-known or saved Home/Work location.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!push.isSubscribed ? (
              <button
                type="button"
                disabled={push.busy}
                onClick={push.enableSmartAlerts}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#D5FA52] px-6 py-2.5 text-sm font-bold text-[#111518] transition-transform hover:brightness-95 active:scale-96 disabled:opacity-60"
              >
                <Bell className="h-4 w-4" />
                <span>{push.busy ? 'Activating...' : 'Enable Smart Alerts'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={push.busy}
                onClick={push.disableSmartAlerts}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-[#F4F5EF] hover:bg-white/15"
              >
                <BellOff className="h-4 w-4" />
                <span>Pause Push Alerts</span>
              </button>
            )}

            <button
              type="button"
              disabled={push.busy}
              onClick={push.sendTestAlert}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold text-[#F4F5EF] hover:bg-white/10"
            >
              <Send className="h-4 w-4" />
              <span>Send Test Notification</span>
            </button>
          </div>
        </div>

        {/* Platform & Status Feedback */}
        <div className="mt-5 flex flex-wrap items-center gap-3 font-mono text-xs">
          <span className="rounded-full bg-white/10 px-3 py-1">
            Browser Permission: {push.permission}
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1">
            Background Monitor: {monitoringStatus}
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1">
            Web Push API: {push.isSupported ? 'Supported' : 'Unsupported'}
          </span>
        </div>

        {push.iosInstallRequired && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-[#D5FA52]/40 bg-[#D5FA52]/10 p-4 text-xs text-[#F4F5EF]">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#D5FA52]" />
            <p>
              <strong>iOS / iPadOS Note:</strong> Apple requires installing ATMOS to your Home Screen (Share → Add to Home Screen) before Web Push notifications can be subscribed.
            </p>
          </div>
        )}

        {push.statusMessage && (
          <p role="status" className="mt-4 text-xs font-medium text-[#D5FA52]">
            {push.statusMessage}
          </p>
        )}
        {push.error && (
          <p role="alert" className="mt-4 text-xs font-medium text-[#FF785B]">
            {push.error}
          </p>
        )}
      </section>

      {/* Notification History & Controls */}
      <section className="rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-2xl font-bold">
              Alert Centre{' '}
              <span className="ml-2 rounded-full bg-[#D5FA52] px-2.5 py-0.5 font-mono text-xs font-bold text-[#111518] tabular-nums">
                {unreadCount} unread
              </span>
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Synchronized across background monitoring and active GPS location transitions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FF785B]/35 px-3.5 py-2 text-xs font-semibold text-[#FF785B]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear history</span>
              </button>
            )}
          </div>
        </div>

        {/* Severity Filter Pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          {(['all', 'critical', 'warning', 'advisory', 'info'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setFilter(sev)}
              className={`rounded-full px-3.5 py-1.5 font-mono text-xs uppercase transition-colors ${
                filter === sev
                  ? 'bg-[#111518] text-[#D5FA52] dark:bg-[#D5FA52] dark:text-[#111518]'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        {/* Notification Cards */}
        <div className="mt-5 space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-hairline)] p-10 text-center">
              <Bell className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <p className="mt-3 font-display text-lg font-bold">No notifications in this view</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Use &ldquo;Send Test Notification&rdquo; above or adjust alert thresholds in Settings.
              </p>
            </div>
          ) : (
            filtered.map((n) => (
              <article
                key={n.id}
                className={`rounded-2xl border p-4 transition-colors sm:p-5 ${
                  n.read
                    ? 'border-[var(--border-hairline)] bg-[var(--bg-page)]/50'
                    : 'border-[#D5FA52] bg-[#1D2429] text-[#F4F5EF]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <AtmosMark className="h-6 w-6 shrink-0" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold tracking-wide uppercase">
                          ATMOS
                        </span>
                        <span className="font-mono text-[11px] opacity-70">
                          · {n.locationName}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                            n.severity === 'critical' || n.severity === 'warning'
                              ? 'bg-[#FF785B] text-[#111518]'
                              : n.severity === 'advisory'
                                ? 'bg-[#91B6E5] text-[#111518]'
                                : 'bg-[#D5FA52] text-[#111518]'
                          }`}
                        >
                          {n.severity}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-[11px] opacity-75">
                    <span>{new Date(n.createdAt).toLocaleString()}</span>
                    <span>·</span>
                    <span>{n.deliveryStatus === 'sent' ? 'OS Push Sent' : 'In-App'}</span>
                  </div>
                </div>

                <h3 className="mt-3 font-display text-lg font-bold">{n.title}</h3>
                <p className="mt-1 text-sm opacity-90 leading-relaxed">{n.message}</p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-current/10 pt-3">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] opacity-75">
                    <span>{n.sourceLabel}</span>
                    {typeof n.environmentalSnapshot?.aqiValue === 'number' && (
                      <span>
                        · AQI {n.environmentalSnapshot.aqiValue} ({n.environmentalSnapshot.aqiStandard})
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={n.deepLink || '/dashboard'}
                      className="inline-flex items-center gap-1 rounded-full bg-current/10 px-3 py-1.5 text-xs font-semibold hover:bg-current/15"
                    >
                      <span>View details</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        aria-label="Mark notification as read"
                        className="inline-flex items-center gap-1 rounded-full border border-current/20 px-3 py-1.5 text-xs font-medium"
                      >
                        <Check className="h-3 w-3" />
                        <span>Read</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(n.id)}
                      aria-label="Delete notification"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-current/20 hover:text-[#FF785B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
