import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  Leaf,
  LogOut,
  Menu,
  Moon,
  MoreHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useAppData } from '../context/AppDataContext';
import { MOBILE_PRIMARY_TABS, NAV_ITEMS } from '../utils/navigation';
import Badge from '../components/Badge';
import BotanicalBackground from '../components/BotanicalBackground';

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { alertCount, alertsSummary, settings } = useAppData();
  const navigate = useNavigate();
  const location = useLocation();

  const visibleNav = NAV_ITEMS.filter((item) =>
    item.roles.includes(user?.role || 'staff')
  );

  const mainNav = visibleNav.filter((item) => item.group === 'MAIN');
  const accountNav = visibleNav.filter((item) => item.group === 'ACCOUNT');

  const currentNav = visibleNav.find((item) => item.to === location.pathname);
  const pageTitle = currentNav?.label || 'FreshPlate';
  const isDashboard = location.pathname === '/';
  const displayName = user?.fullName || user?.name || 'Kitchen User';
  const displayKitchen = user?.kitchenName || user?.kitchen || settings.kitchenName;
  const firstName = displayName.split(' ')[0] || 'Chef';

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const renderNavGroup = (label, items, onItemClick) => (
    <div className="mb-5 last:mb-0">
      <p className="mb-2 px-3.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-muted dark:text-ink-muted">
        {label}
      </p>
      <div className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={onItemClick}
              className={({ isActive }) =>
                `relative flex min-h-[48px] items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-blush text-maroon shadow-xs before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-full before:bg-maroon dark:bg-blush/80 dark:text-cream dark:before:bg-copper'
                    : 'text-ink hover:bg-blush/40 hover:text-maroon dark:text-cream/85 dark:hover:bg-surface-darkElevated dark:hover:text-cream'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-5 w-5 shrink-0 text-copper" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {item.to === '/inventory' && alertCount > 0 && (
                <span className="num-tabular rounded-full bg-copper px-2 py-0.5 text-[11px] font-semibold text-white">
                  {alertCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </div>
    </div>
  );

  const renderNavLinks = (onItemClick) => (
    <nav aria-label="Main navigation">
      {renderNavGroup('MAIN', mainNav, onItemClick)}
      {renderNavGroup('ACCOUNT', accountNav, onItemClick)}
    </nav>
  );

  return (
    <div className="relative min-h-screen bg-cream text-ink dark:bg-surface-dark dark:text-cream">
      <BotanicalBackground />

      {/* Thin top maroon announcement strip (sticky full width above sidebar & content) */}
      <div className="no-print sticky top-0 z-40 flex min-h-[34px] items-center justify-center bg-maroon px-4 py-1.5 text-center text-[11px] font-medium tracking-[0.18em] text-cream">
        <span className="num-tabular truncate uppercase">
          {displayKitchen ? `${displayKitchen} · ` : ''}
          {alertCount > 0
            ? `${alertCount} item${alertCount === 1 ? '' : 's'} expiring soon`
            : 'All stock items fresh'}
          {alertsSummary.predictedDemandTomorrowMeals > 0
            ? ` · Tomorrow's predicted demand: ${alertsSummary.predictedDemandTomorrowMeals} meals`
            : ''}
        </span>
      </div>

      <div className="relative z-10 flex min-h-[calc(100vh-34px)]">
        {/* Desktop sticky sidebar positioned in flow below the announcement bar so it never overlaps */}
        <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-copper/25 bg-cream-card dark:border-copper/20 dark:bg-surface-darkCard lg:sticky lg:top-[34px] lg:flex lg:h-[calc(100vh-34px)]">
          <div className="flex items-center gap-3 border-b border-blush px-5 pb-4 pt-6 dark:border-copper/20">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-copper/45 bg-maroon text-cream shadow-soft">
              <Leaf className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-[22px] font-semibold leading-tight text-maroon-heading dark:text-cream">
                FreshPlate
              </p>
              <p className="truncate text-[12px] text-ink-muted dark:text-ink-muted">
                {displayKitchen}
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-5">
            {renderNavLinks(undefined)}
          </div>

          <div className="border-t border-blush p-4 dark:border-copper/20">
            <div className="mb-3 flex items-center gap-3 rounded-2xl border border-copper/25 bg-gradient-to-br from-cream-card to-blush/55 p-3 dark:border-copper/20 dark:from-surface-darkElevated dark:to-surface-darkCard">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-maroon font-display text-base font-semibold text-cream shadow-xs">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-ink dark:text-cream">
                  {displayName}
                </p>
                <p className="truncate text-[12px] capitalize text-ink-muted dark:text-ink-muted">
                  {user?.role} · {displayKitchen}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-maroon/55 px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-maroon transition-colors hover:bg-blush/45 dark:border-copper/50 dark:text-cream dark:hover:bg-surface-darkElevated"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

      {/* Mobile / Tablet slide-in drawer */}
      {drawerOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#3B2A2F]/45 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-copper/30 bg-cream-card shadow-2xl dark:border-copper/20 dark:bg-surface-darkCard">
            <div className="flex items-center justify-between border-b border-blush px-5 pb-4 pt-5 dark:border-copper/20">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-maroon text-cream">
                  <Leaf className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <span className="block font-display text-[22px] font-semibold leading-tight text-maroon-heading dark:text-cream">
                    FreshPlate
                  </span>
                  <span className="block text-[12px] text-ink-muted">
                    {displayKitchen}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-11 w-11 items-center justify-center rounded-full text-ink-muted hover:bg-blush/50 hover:text-maroon dark:text-cream dark:hover:bg-surface-darkElevated"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-5">
              {renderNavLinks(() => setDrawerOpen(false))}
            </div>

            <div className="border-t border-blush p-4 dark:border-copper/20">
              <div className="mb-3 flex items-center justify-between rounded-2xl border border-copper/25 bg-gradient-to-br from-cream-card to-blush/50 p-3 dark:border-copper/20 dark:from-surface-darkElevated dark:to-surface-darkCard">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-maroon font-display text-sm font-semibold text-cream">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink dark:text-cream">
                      {displayName}
                    </p>
                    <p className="text-xs capitalize text-ink-muted">
                      {user?.role}
                    </p>
                  </div>
                </div>
                <Badge variant={user?.role === 'manager' ? 'info' : 'success'}>
                  {user?.role === 'manager' ? 'Manager' : 'Staff'}
                </Badge>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-maroon/55 px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-maroon hover:bg-blush/45 dark:border-copper/50 dark:text-cream dark:hover:bg-surface-darkElevated"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content shell */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="no-print sticky top-[34px] z-30 border-b border-copper/20 bg-cream/85 backdrop-blur-md dark:border-copper/20 dark:bg-surface-dark/85">
          <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-3 px-4 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-11 w-11 items-center justify-center rounded-full text-maroon hover:bg-blush/50 dark:text-cream dark:hover:bg-surface-darkElevated lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-[24px] font-semibold leading-tight text-maroon-heading dark:text-cream sm:text-[28px]">
                  {pageTitle}
                </h1>
                {isDashboard && (
                  <p className="hidden text-[13px] text-ink-muted dark:text-ink-muted sm:block">
                    {getTimeGreeting()}, {firstName}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden items-center gap-1.5 rounded-full border border-copper/25 bg-cream-card px-3 py-1.5 text-[13px] text-ink-muted dark:border-copper/20 dark:bg-surface-darkCard md:flex">
                <CalendarDays className="h-3.5 w-3.5 text-copper" aria-hidden="true" />
                <span>{todayFormatted}</span>
              </div>

              <span className="hidden sm:inline-flex">
                <Badge variant={user?.role === 'manager' ? 'info' : 'success'}>
                  {user?.role === 'manager' ? 'Manager' : 'Staff'}
                </Badge>
              </span>

              <button
                type="button"
                onClick={() => navigate('/inventory')}
                aria-label={`Inventory expiry alerts: ${alertCount} items need attention`}
                className="relative flex h-11 w-11 items-center justify-center rounded-full text-maroon transition-colors hover:bg-blush/50 dark:text-cream dark:hover:bg-surface-darkElevated"
              >
                <Bell className="h-5 w-5" />
                {alertCount > 0 && (
                  <span className="num-tabular absolute right-1.5 top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-status-expired px-1 text-[11px] font-semibold text-white shadow-sm">
                    {alertCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
                }
                className="flex h-11 w-11 items-center justify-center rounded-full text-maroon transition-colors hover:bg-blush/50 dark:text-cream dark:hover:bg-surface-darkElevated"
              >
                {theme === 'dark' ? (
                  <Sun className="h-5 w-5 text-copper" />
                ) : (
                  <Moon className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Page body: max-w-[1440px], 16px mobile / 32px desktop side padding */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-7 pb-24 lg:px-8 lg:py-9 lg:pb-12">
          <Outlet />
        </main>
      </div>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-copper/25 bg-cream-card/95 backdrop-blur-md dark:border-copper/20 dark:bg-surface-darkCard/95 lg:hidden"
      >
        {MOBILE_PRIMARY_TABS.map((path) => {
          const item = visibleNav.find((n) => n.to === path);
          if (!item) return null;
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'text-maroon dark:text-cream after:absolute after:bottom-1 after:h-0.5 after:w-7 after:rounded-full after:bg-maroon dark:after:bg-copper'
                    : 'text-ink-muted hover:text-maroon dark:text-ink-muted dark:hover:text-cream'
                }`
              }
            >
              <div className="relative">
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.to === '/inventory' && alertCount > 0 && (
                  <span className="num-tabular absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-status-expired px-1 text-[10px] font-bold text-white">
                    {alertCount}
                  </span>
                )}
              </div>
              <span className="truncate">{item.shortLabel}</span>
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium text-ink-muted hover:text-maroon dark:text-ink-muted dark:hover:text-cream"
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
