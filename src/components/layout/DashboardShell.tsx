import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  SlidersHorizontal,
  Target,
  Timer,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { STUDENTOS_MODULES } from '../../config/modules';
import { useAuth } from '../../context/AuthContext';
import { Logo } from '../common/Logo';
import { ModuleIcon } from '../common/ModuleIcon';
import { ThemeToggle } from '../common/ThemeToggle';
import { GlobalSearchModal } from '../dashboard/GlobalSearchModal';
import { NotificationBellMenu } from '../notifications/NotificationBellMenu';

interface DashboardShellProps {
  title: string;
  children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'studentos-sidebar-collapsed';

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DashboardShell({ title, children }: DashboardShellProps) {
  const { profile, user, signOut, syncThemePreference } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState<boolean>(() => readSidebarCollapsed());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const notificationsRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const displayName =
    profile?.full_name ||
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name) ||
    user?.email?.split('@')[0] ||
    'Student';
  const displayEmail = profile?.email || user?.email || '';
  const initials = getInitials(displayName);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    setMobileMenuOpen(false);
    setNotificationsOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const renderNavLink = (
    to: string,
    label: string,
    icon: ReactNode,
    options?: { end?: boolean; isCollapsed?: boolean },
  ) => {
    const isCollapsed = options?.isCollapsed ?? false;
    return (
      <NavLink
        key={to}
        to={to}
        end={options?.end}
        title={isCollapsed ? label : undefined}
        aria-label={isCollapsed ? label : undefined}
        className={({ isActive }) =>
          `group relative flex items-center rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            isCollapsed ? 'h-9 w-9 justify-center mx-auto' : 'gap-3 px-3 py-2'
          } ${
            isActive
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
          }`
        }
      >
        {icon}
        {!isCollapsed && <span className="truncate">{label}</span>}
        {isCollapsed && (
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 rounded-md border border-slate-200 bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 dark:border-slate-700 dark:bg-slate-800"
          >
            {label}
          </span>
        )}
      </NavLink>
    );
  };

  const buildSidebarContent = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-slate-200 dark:border-slate-800 ${
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <Link
          to="/app"
          aria-label="StudentOS Dashboard"
          title={isCollapsed ? 'StudentOS' : undefined}
          className="rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
        >
          {isCollapsed ? (
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect
                x="2"
                y="2"
                width="20"
                height="20"
                rx="5"
                className="fill-slate-900 dark:fill-slate-100"
              />
              <rect
                x="6.5"
                y="6.5"
                width="4.5"
                height="4.5"
                rx="1"
                className="fill-white dark:fill-slate-950"
              />
              <rect
                x="13"
                y="6.5"
                width="4.5"
                height="4.5"
                rx="1"
                className="fill-blue-500 dark:fill-blue-600"
              />
              <rect
                x="6.5"
                y="13"
                width="11"
                height="4.5"
                rx="1"
                className="fill-white/90 dark:fill-slate-900/80"
              />
            </svg>
          ) : (
            <Logo />
          )}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          !isCollapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          )
        )}
      </div>

      {/* Expand toggle when collapsed */}
      {!isMobile && isCollapsed && (
        <div className="flex justify-center border-b border-slate-200 py-2.5 dark:border-slate-800">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Navigation */}
      <nav
        aria-label="Workspace navigation"
        className={`flex-1 space-y-5 py-4 ${
          isCollapsed ? 'overflow-visible px-2' : 'overflow-y-auto px-3'
        }`}
      >
        <div className="space-y-1">
          {renderNavLink(
            '/app',
            'Dashboard',
            <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />,
            { end: true, isCollapsed },
          )}
          {renderNavLink(
            '/app/assistant',
            'AI Assistant',
            <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />,
            { isCollapsed },
          )}
        </div>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          {!isCollapsed && (
            <p className="px-3 pb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              Modules
            </p>
          )}
          <div className="space-y-1">
            {STUDENTOS_MODULES.slice(0, 1).map((mod) =>
              renderNavLink(
                mod.route,
                mod.sidebarLabel,
                <ModuleIcon moduleKey={mod.key} className="h-4 w-4 shrink-0" />,
                { isCollapsed },
              ),
            )}
            {renderNavLink(
              '/app/modules/assignments',
              'Assignments',
              <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />,
              { isCollapsed },
            )}
            {STUDENTOS_MODULES.slice(1).map((mod) =>
              renderNavLink(
                mod.route,
                mod.sidebarLabel,
                <ModuleIcon moduleKey={mod.key} className="h-4 w-4 shrink-0" />,
                { isCollapsed },
              ),
            )}
            {renderNavLink(
              '/app/modules/study-sessions',
              'Study Sessions',
              <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />,
              { isCollapsed },
            )}
            {renderNavLink(
              '/app/modules/study-analytics',
              'Study Analytics',
              <TrendingUp className="h-4 w-4 shrink-0" aria-hidden="true" />,
              { isCollapsed },
            )}
            {renderNavLink(
              '/app/modules/study-goals',
              'Study Goals',
              <Target className="h-4 w-4 shrink-0" aria-hidden="true" />,
              { isCollapsed },
            )}
            {renderNavLink(
              '/app/modules/notifications',
              'Notifications',
              <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />,
              { isCollapsed },
            )}
            {renderNavLink(
              '/app/modules/notification-settings',
              'Notification Settings',
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />,
              { isCollapsed },
            )}
          </div>
        </div>

        <div className="space-y-1 border-t border-slate-200 pt-4 dark:border-slate-800">
          {!isCollapsed && (
            <p className="px-3 pb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              Account
            </p>
          )}
          {renderNavLink(
            '/app/profile',
            'Profile',
            <User className="h-4 w-4 shrink-0" aria-hidden="true" />,
            { isCollapsed },
          )}
          {renderNavLink(
            '/app/settings',
            'Settings',
            <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />,
            { isCollapsed },
          )}
        </div>
      </nav>

      {/* Bottom User Profile Section */}
      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2">
            <Link
              to="/app/profile"
              title={`${displayName} (${displayEmail})`}
              aria-label={`Open profile for ${displayName}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-slate-100 dark:text-slate-950"
            >
              {initials}
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-950 disabled:opacity-60 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <Link
              to="/app/profile"
              className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/70"
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-950">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                  {displayName}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {displayEmail}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 disabled:opacity-60 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const mobileBottomLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors ${
      isActive
        ? 'text-blue-700 dark:text-blue-400'
        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
    }`;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`sticky top-0 z-20 hidden h-screen shrink-0 border-r border-slate-200 bg-white transition-[width] duration-200 ease-out dark:border-slate-800 dark:bg-slate-900 lg:block ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {buildSidebarContent(collapsed)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {buildSidebarContent(false, true)}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/90 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <h1 className="truncate font-[family-name:var(--font-display)] text-base font-semibold tracking-tight text-slate-950 dark:text-white sm:text-lg">
              {title}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {/* Global Search trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search workspace"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-500 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-100 sm:w-52 sm:justify-between sm:px-3 md:w-64"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden truncate text-xs sm:inline">Search workspace...</span>
              </span>
              <span className="hidden shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400 sm:inline">
                ⌘K
              </span>
            </button>

            <ThemeToggle onThemeChange={(next) => void syncThemePreference(next)} />

            {/* Notifications */}
            <div ref={notificationsRef} className="relative">
              <NotificationBellMenu
                open={notificationsOpen}
                onToggle={() => {
                  setNotificationsOpen((prev) => !prev);
                  setProfileMenuOpen(false);
                }}
                onClose={() => setNotificationsOpen(false)}
              />
            </div>

            {/* Profile avatar menu */}
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((prev) => !prev);
                  setNotificationsOpen(false);
                }}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Open profile menu"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white pl-1.5 pr-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-[11px] font-semibold text-white dark:bg-slate-100 dark:text-slate-950">
                  {initials}
                </span>
                <span className="hidden max-w-[130px] truncate md:inline">{displayName}</span>
                <ChevronDown className="hidden h-3.5 w-3.5 text-slate-500 dark:text-slate-400 md:inline" aria-hidden="true" />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {displayName}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {displayEmail}
                    </p>
                  </div>
                  <Link
                    to="/app/profile"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <User className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    Profile
                  </Link>
                  <Link
                    to="/app/settings"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Settings className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    Settings
                  </Link>
                  <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <LogOut className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    {signingOut ? 'Signing out...' : 'Sign out'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content viewport (extra bottom padding on mobile for bottom nav) */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:pt-8 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-stretch border-t border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95 lg:hidden"
      >
        <NavLink to="/app" end className={mobileBottomLinkClass}>
          <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
          <span>Home</span>
        </NavLink>
        <NavLink to="/app/modules/study-planner" className={mobileBottomLinkClass}>
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          <span>Academics</span>
        </NavLink>
        <NavLink to="/app/assistant" className={mobileBottomLinkClass}>
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          <span>Assistant</span>
        </NavLink>
        <NavLink to="/app/profile" className={mobileBottomLinkClass}>
          <User className="h-4 w-4" aria-hidden="true" />
          <span>Profile</span>
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
