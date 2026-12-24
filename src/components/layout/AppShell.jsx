import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  PenSquare,
  History,
  CheckSquare,
  CalendarDays,
  Bell,
  BarChart3,
  Wallet,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Plus,
} from 'lucide-react';
import { Logo } from './Logo';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { getOnThisDayMemories } from '../../lib/onThisDay';
import { GlobalSearchBar } from '../search/GlobalSearchBar';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/write', label: 'Write Diary', icon: PenSquare },
  { to: '/on-this-day', label: 'On This Day', icon: History, highlight: true },
  { to: '/tasks', label: 'Work Tracker', icon: CheckSquare },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/finance', label: 'Finance Tracker', icon: Wallet },
  { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notifications' },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, entries, preferences, todayDateStr, unreadCount, logout } = useApp();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const otdCount = getOnThisDayMemories(entries, todayDateStr, {
    includeLeapDayOnFeb28: preferences.includeLeapDayOnFeb28,
  }).memories.length;

  const navItems = user?.isAdmin
    ? [...NAV_ITEMS, { to: '/admin', label: 'Admin Dashboard', icon: ShieldCheck }]
    : NAV_ITEMS;

  const initials = (user?.name || 'DT')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#101828] text-slate-300 border-r border-[#263247]/80">
      <div className="px-4 pt-6 pb-5 flex items-center justify-between">
        <Logo dark showTagline />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-navy-800"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 mb-4">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            navigate('/write');
          }}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-medium text-sm py-2.5 px-4 shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          New Diary Entry
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 space-y-1 pb-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const badgeCount =
            item.badge === 'notifications'
              ? unreadCount
              : item.highlight
              ? otdCount
              : 0;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-brand-600/20 text-white ring-1 ring-inset ring-brand-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-navy-800/80'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 transition ${
                      isActive ? 'text-brand-300' : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  />
                  <span className="flex-1 truncate">{item.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                        item.highlight
                          ? 'bg-brand-500/25 text-brand-200'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom user profile card */}
      <div className="p-3.5 border-t border-slate-800/80">
        <div className="flex items-center gap-3 rounded-xl bg-navy-800/60 p-2.5">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-9 h-9 rounded-lg object-cover shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-brand-600/30 text-brand-200 font-semibold text-xs flex items-center justify-center shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-white truncate">{user?.name || 'DayTrace User'}</div>
            <div className="text-[11px] text-slate-400 truncate">Cloud Synced</div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-navy-700/80 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1120]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="absolute inset-0 bg-navy-950/60 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative w-[272px] max-w-[82vw] h-full shadow-2xl"
            >
              {SidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Minimal Topbar */}
        <header className="sticky top-0 z-30 h-16 bg-[#F8FAFC]/85 dark:bg-[#0B1120]/85 backdrop-blur-md border-b border-slate-200/70 dark:border-[#263247]/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white dark:bg-navy-850 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block flex-1 max-w-[360px]">
              <GlobalSearchBar />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 px-3 py-1 text-xs font-medium border border-emerald-200/70 dark:border-emerald-800/50">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Cloud Synced
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-2.5 rounded-xl bg-white dark:bg-navy-850 border border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-300 transition"
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
              className="relative p-2.5 rounded-xl bg-white dark:bg-navy-850 border border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-300 transition"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-navy-850" />
              )}
            </button>
          </div>
        </header>

        {/* Page View with Subtle Transition */}
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
