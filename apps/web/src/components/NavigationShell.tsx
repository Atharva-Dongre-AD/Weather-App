import { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  CloudSun,
  Compass,
  Download,
  Home,
  Map as MapIcon,
  Moon,
  Settings,
  Sun,
  Wind,
  X,
  CheckCheck
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { atmosApi } from '../services/apiClient';
import { useAtmosStore } from '../stores/atmosStore';
import { AtmosMark } from './AtmosMark';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', mobileLabel: 'Home', icon: Home },
  { to: '/forecast', label: 'Forecast', mobileLabel: 'Forecast', icon: CloudSun },
  { to: '/air-quality', label: 'Air Quality', mobileLabel: 'Air', icon: Wind },
  { to: '/explore', label: 'Explore Map', mobileLabel: 'Explore', icon: MapIcon },
  { to: '/alerts', label: 'Alerts', mobileLabel: 'Alerts', icon: Bell },
  { to: '/settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings }
];

export function NavigationShell() {
  const location = useLocation();
  const unreadCount = useAtmosStore((s) => s.unreadCount);
  const notifications = useAtmosStore((s) => s.notifications);
  const drawerOpen = useAtmosStore((s) => s.notificationDrawerOpen);
  const setDrawerOpen = useAtmosStore((s) => s.setNotificationDrawerOpen);
  const setNotifications = useAtmosStore((s) => s.setNotifications);
  const preferences = useAtmosStore((s) => s.preferences);
  const setPreferences = useAtmosStore((s) => s.setPreferences);
  const installPrompt = useAtmosStore((s) => s.installPrompt);
  const setInstallPrompt = useAtmosStore((s) => s.setInstallPrompt);
  const isInstalledPwa = useAtmosStore((s) => s.isInstalledPwa);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, setDrawerOpen]);

  const toggleTheme = async () => {
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    const nextTheme = isCurrentlyDark ? 'light' : 'dark';
    const nextPrefs = { ...preferences, theme: nextTheme as 'light' | 'dark' };
    setPreferences(nextPrefs);
    try {
      await atmosApi.updatePreferences({ theme: nextTheme });
    } catch {
      // keep local state even offline
    }
  };

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const markAllRead = async () => {
    const next = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(next, 0);
    try {
      await atmosApi.markAllNotificationsRead();
    } catch {
      // noop
    }
  };

  return (
    <>
      {/* Floating Desktop & Tablet Header */}
      <header className="sticky top-0 z-40 px-4 pt-3 sm:px-6 lg:px-12">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 px-3 py-2 shadow-[var(--shadow-card)] backdrop-blur-md">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-full px-2 py-1 focus-visible:outline-none"
          >
            <AtmosMark className="h-7 w-7" />
            <span className="font-display text-sm font-bold tracking-tight text-[var(--text-primary)]">
              ATMOS<sup className="ml-0.5 text-[9px] font-medium">®</sup>
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[var(--text-primary)] text-[var(--bg-surface)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {!isInstalledPwa && installPrompt && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-transform hover:border-[var(--border-strong)] active:scale-96"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install ATMOS</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-transform active:scale-96"
            >
              <Sun className="hidden h-4 w-4 dark:block" />
              <Moon className="block h-4 w-4 dark:hidden" />
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={`Open notifications drawer (${unreadCount} unread)`}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-transform active:scale-96"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF785B] px-1 font-mono text-[10px] font-bold text-[#111518] tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <Link
              to="/dashboard"
              aria-label="Open environmental dashboard"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D5FA52] text-[#111518] transition-transform hover:scale-105 active:scale-95"
            >
              <ArrowUpRight className="h-4 w-4 stroke-[2.2]" />
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-2 pt-1.5 pb-safe backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {NAV_ITEMS.filter((i) => i.to !== '/air-quality').map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#D5FA52] text-[#111518]'
                      : 'text-[var(--text-muted)]'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.mobileLabel}</span>
                {item.to === '/alerts' && unreadCount > 0 && (
                  <span className="absolute top-1.5 right-3 h-2 w-2 rounded-full bg-[#FF785B]" />
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Slide-over Notification Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Environmental Notifications"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 340, damping: 32 }}
              className="fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold">Smart Alerts</h2>
                  <p className="font-mono text-xs text-[var(--text-muted)]">
                    {unreadCount} unread environmental events
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-medium hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>Mark read</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close notifications drawer"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
                {notifications.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-hairline)] p-6 text-center">
                    <Compass className="h-7 w-7 text-[var(--text-muted)]" />
                    <p className="mt-2 text-sm font-medium">No alerts recorded yet</p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Enable Smart Alerts in the Alerts or Settings view to verify native OS push delivery.
                    </p>
                  </div>
                ) : (
                  notifications.slice(0, 15).map((n) => (
                    <Link
                      key={n.id}
                      to={n.deepLink || '/alerts'}
                      className={`block rounded-2xl border p-3.5 transition-colors ${
                        n.read
                          ? 'border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60'
                          : 'border-[#D5FA52] bg-[#151B20] text-[#F4F5EF]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <AtmosMark className="h-5 w-5 shrink-0" />
                          <span className="font-mono text-[11px] uppercase tracking-wider opacity-75">
                            {n.locationName}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] opacity-65">
                          {new Date(n.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-semibold">{n.title}</p>
                      <p className="mt-1 text-xs opacity-85 leading-relaxed">{n.message}</p>
                    </Link>
                  ))
                )}
              </div>

              <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
                <Link
                  to="/alerts"
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#D5FA52] px-4 py-2.5 text-sm font-semibold text-[#111518]"
                >
                  <span>Open Full Alert Centre</span>
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
