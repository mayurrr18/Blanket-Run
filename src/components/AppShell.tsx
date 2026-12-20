import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  ClipboardList,
  CloudSnow,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Search,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatRelativeTime, ROLE_LABELS } from '../lib/format';
import type { AppNotification, Delivery, Donation, ShelterRequest, UserRole } from '../types';
import { JudgeTourBar } from './JudgeTourBar';
import { Avatar, BrandMark } from './ui/Primitives';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  section: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', to: '/', icon: LayoutDashboard, section: 'Operations' },
  { label: 'Donations', to: '/donations', icon: HeartHandshake, section: 'Operations' },
  { label: 'Inventory', to: '/inventory', icon: Boxes, section: 'Operations' },
  { label: 'Shelter Requests', to: '/requests', icon: ClipboardList, section: 'Operations' },
  { label: 'Network Map', to: '/network', icon: MapIcon, section: 'Dispatch' },
  { label: 'Deliveries', to: '/deliveries', icon: Truck, section: 'Dispatch' },
  { label: 'Volunteers', to: '/volunteers', icon: Users, section: 'Dispatch' },
  { label: 'Concurrency Lab', to: '/concurrency', icon: ShieldCheck, section: 'Engineering' },
  { label: 'Surge Planner', to: '/surge', icon: CloudSnow, section: 'Engineering' },
  { label: 'Reports', to: '/reports', icon: BarChart3, section: 'System' },
  { label: 'Settings', to: '/settings', icon: Settings, section: 'System' },
];

const ROUTE_META: Record<string, { title: string; breadcrumb: string }> = {
  '/': { title: 'Overview', breadcrumb: 'Operations' },
  '/donations': { title: 'Donations', breadcrumb: 'Operations' },
  '/inventory': { title: 'Inventory', breadcrumb: 'Operations' },
  '/requests': { title: 'Shelter Requests', breadcrumb: 'Operations' },
  '/network': { title: 'Network Map', breadcrumb: 'Dispatch' },
  '/deliveries': { title: 'Deliveries', breadcrumb: 'Dispatch' },
  '/volunteers': { title: 'Volunteers', breadcrumb: 'Dispatch' },
  '/concurrency': { title: 'Concurrency Lab', breadcrumb: 'Engineering' },
  '/surge': { title: 'Surge Planner', breadcrumb: 'Engineering' },
  '/reports': { title: 'Reports', breadcrumb: 'System' },
  '/settings': { title: 'Settings', breadcrumb: 'System' },
};

const ALL_ROLES: UserRole[] = ['admin', 'centre', 'volunteer', 'donor'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, switchRole, logout, dataVersion } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tourStep, setTourStep] = useState<number | null>(null);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [searchData, setSearchData] = useState<{
    donations: Donation[];
    requests: ShelterRequest[];
    deliveries: Delivery[];
  }>({ donations: [], requests: [], deliveries: [] });

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const meta = ROUTE_META[location.pathname] ?? { title: 'Blanket Run', breadcrumb: 'Workspace' };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    apiRequest<{ notifications: AppNotification[] }>('/api/notifications')
      .then((res) => {
        if (active) setNotifications(res.notifications);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user, dataVersion]);

  // Load search index lazily when search dialog opens
  useEffect(() => {
    if (!searchOpen || !user) return;
    window.setTimeout(() => searchInputRef.current?.focus(), 40);
    Promise.all([
      apiRequest<{ donations: Donation[] }>('/api/donations'),
      apiRequest<{ requests: ShelterRequest[] }>('/api/requests'),
      apiRequest<{ deliveries: Delivery[] }>('/api/deliveries'),
    ])
      .then(([dRes, rRes, delRes]) => {
        setSearchData({
          donations: dRes.donations,
          requests: rRes.requests,
          deliveries: delRes.deliveries,
        });
      })
      .catch(() => undefined);
  }, [searchOpen, user]);

  // Keyboard shortcuts: Cmd/Ctrl+K opens quick search; Escape closes popovers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    try {
      const res = await apiRequest<{ notifications: AppNotification[] }>('/api/notifications/read-all', {
        method: 'POST',
      });
      setNotifications(res.notifications);
    } catch {
      // Ignore silent failure
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        donations: searchData.donations.slice(0, 3),
        requests: searchData.requests.slice(0, 3),
        deliveries: searchData.deliveries.slice(0, 3),
      };
    }
    return {
      donations: searchData.donations
        .filter(
          (d) =>
            d.id.toLowerCase().includes(q) ||
            d.itemType.toLowerCase().includes(q) ||
            d.donorName.toLowerCase().includes(q) ||
            d.description.toLowerCase().includes(q)
        )
        .slice(0, 4),
      requests: searchData.requests
        .filter(
          (r) =>
            r.id.toLowerCase().includes(q) ||
            r.shelterName.toLowerCase().includes(q) ||
            r.itemType.toLowerCase().includes(q) ||
            r.district.toLowerCase().includes(q)
        )
        .slice(0, 4),
      deliveries: searchData.deliveries
        .filter(
          (del) =>
            del.id.toLowerCase().includes(q) ||
            del.shelterName.toLowerCase().includes(q) ||
            del.itemType.toLowerCase().includes(q) ||
            (del.volunteerName ?? '').toLowerCase().includes(q)
        )
        .slice(0, 4),
    };
  }, [searchQuery, searchData]);

  const sections = ['Operations', 'Dispatch', 'Engineering', 'System'];

  const renderNavContent = (isCompact: boolean) => (
    <div className="flex flex-col h-full">
      <div
        className={`flex items-center h-14 px-4 border-b border-[#E5E9EF] shrink-0 ${
          isCompact ? 'justify-center' : 'justify-between'
        }`}
      >
        <Link to="/" className="flex items-center gap-2.5 min-w-0">
          <BrandMark className="w-6 h-6 shrink-0" />
          {!isCompact && (
            <span className="text-[15px] font-semibold tracking-tight text-[#172B4D] whitespace-nowrap truncate">
              Blanket Run
            </span>
          )}
        </Link>
        {!isCompact && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
            className="hidden lg:inline-flex p-1 rounded text-[#475569] hover:text-[#172B4D] hover:bg-[#F2F4F7] transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5" aria-label="Primary navigation">
        {sections.map((section) => {
          const items = NAV_ITEMS.filter((i) => i.section === section);
          return (
            <div key={section}>
              {!isCompact && (
                <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[#64748B]">
                  {section}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.to === '/'
                      ? location.pathname === '/'
                      : location.pathname.startsWith(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      title={isCompact ? item.label : undefined}
                      className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                        isCompact ? 'justify-center' : ''
                      } ${
                        active
                          ? 'bg-[#EDF1F7] text-[#172B4D]'
                          : 'text-[#475569] hover:text-[#172B4D] hover:bg-[#F2F4F7]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#172B4D]' : 'text-[#64748B] group-hover:text-[#172B4D]'
                        }`}
                      />
                      {!isCompact && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E5E9EF] shrink-0">
        {isCompact ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            className="w-full flex items-center justify-center p-2 rounded-md text-[#475569] hover:text-[#172B4D] hover:bg-[#F2F4F7] cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        ) : (
          <div className="px-2 py-1.5 text-[11px] text-[#64748B] leading-relaxed">
            <div className="font-medium text-[#172B4D]">Delhi NCR Network</div>
            <div>Sample demonstration data</div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-full bg-[#F7F8FA] text-[#172B4D] overflow-hidden">
      {/* Desktop fixed sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-white border-r border-[#E5E9EF] shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        {renderNavContent(collapsed)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#172B4D]/30"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[260px] max-w-[82vw] bg-white h-full border-r border-[#E5E9EF] shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3.5 right-3 p-1.5 rounded-md text-[#475569] hover:bg-[#F2F4F7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            {renderNavContent(false)}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top bar */}
        <header className="h-14 bg-white border-b border-[#E5E9EF] px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1 rounded-md text-[#475569] hover:text-[#172B4D] hover:bg-[#F2F4F7] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#64748B] whitespace-nowrap">{meta.breadcrumb}</span>
              <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">/</span>
              <h1 className="font-semibold text-[#172B4D] truncate">{meta.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Guided Judge Tour trigger */}
            <button
              type="button"
              onClick={() => setTourStep((prev) => (prev === null ? 0 : null))}
              className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                tourStep !== null
                  ? 'bg-[#172B4D] text-white border-[#172B4D]'
                  : 'bg-white text-[#172B4D] border-[#E5E9EF] hover:border-[#172B4D]'
              }`}
            >
              <PlayCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{tourStep !== null ? 'Tour active' : 'Judge Tour'}</span>
            </button>

            {/* Quick search trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 h-8 px-2.5 sm:px-3 text-xs text-[#64748B] bg-[#F7F8FA] hover:bg-[#F2F4F7] border border-[#E5E9EF] rounded-md transition-colors cursor-pointer"
              aria-label="Search donations, requests, and deliveries"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Search network…</span>
              <kbd className="hidden md:inline font-mono text-[10px] text-[#64748B] border border-[#E5E9EF] bg-white rounded px-1">
                ⌘K
              </kbd>
            </button>

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                className="relative h-8 w-8 inline-flex items-center justify-center rounded-md text-[#475569] hover:text-[#172B4D] hover:bg-[#F2F4F7] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#D99A45] text-white text-[9px] font-semibold leading-[14px] text-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-[#E5E9EF] rounded-lg shadow-lg z-40 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#E5E9EF]">
                    <span className="text-xs font-semibold text-[#172B4D]">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-medium text-[#172B4D] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E5E9EF]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#64748B]">
                        You are all caught up.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-[#F7F8FA] transition-colors cursor-pointer ${
                            n.read ? 'bg-white' : 'bg-[#FBF8F3]'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs font-semibold text-[#172B4D] truncate">
                              {n.title}
                            </span>
                            <span className="text-[11px] text-[#64748B] whitespace-nowrap shrink-0 tabular-nums">
                              {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#475569] leading-snug">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile & Instant Role Switcher */}
            {user && (
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-md hover:bg-[#F2F4F7] transition-colors cursor-pointer"
                  aria-label="Account and role switcher"
                >
                  <Avatar name={user.name} initials={user.initials} src={user.avatarUrl} size="sm" />
                  <div className="hidden md:flex flex-col items-start text-left leading-tight">
                    <span className="text-xs font-semibold text-[#172B4D] whitespace-nowrap">
                      {user.name}
                    </span>
                    <span className="text-[11px] text-[#64748B] whitespace-nowrap">
                      {ROLE_LABELS[user.role]}
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#64748B] hidden md:block" />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-[#E5E9EF] rounded-lg shadow-lg z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#E5E9EF]">
                      <p className="text-xs font-semibold text-[#172B4D]">{user.name}</p>
                      <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
                    </div>
                    <div className="py-1.5 border-b border-[#E5E9EF]">
                      <div className="px-4 py-1 text-[11px] font-medium text-[#64748B]">
                        Switch role view
                      </div>
                      {ALL_ROLES.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={async () => {
                            setProfileOpen(false);
                            await switchRole(r);
                          }}
                          className={`w-full flex items-center justify-between px-4 py-2 text-xs transition-colors cursor-pointer ${
                            user.role === r
                              ? 'bg-[#EDF1F7] text-[#172B4D] font-semibold'
                              : 'text-[#475569] hover:bg-[#F7F8FA] hover:text-[#172B4D]'
                          }`}
                        >
                          <span>{ROLE_LABELS[r]}</span>
                          {user.role === r && (
                            <span className="text-[11px] text-[#172B4D]">Active</span>
                          )}
                        </button>
                      ))}
                    </div>
                    <div className="py-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          logout();
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#C45151] hover:bg-[#FBEEEE] transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Scrollable page body */}
        <main className="flex-1 overflow-y-auto px-4 lg:px-8 py-6">
          <div className="max-w-[1320px] mx-auto w-full">{children}</div>
        </main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Quick search"
        >
          <div className="fixed inset-0 bg-[#172B4D]/25 backdrop-blur-[1px]" onClick={() => setSearchOpen(false)} />
          <div className="relative z-10 w-full max-w-xl bg-white border border-[#E5E9EF] rounded-lg shadow-2xl overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#E5E9EF]">
              <Search className="w-4 h-4 text-[#64748B] shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by donation ID, shelter name, item, or volunteer..."
                className="flex-1 text-sm text-[#172B4D] placeholder:text-[#94A3B8] focus:outline-none bg-transparent"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-[11px] font-mono text-[#64748B] border border-[#E5E9EF] rounded px-1.5 py-0.5 cursor-pointer"
              >
                Esc
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-[#E5E9EF] py-1">
              {searchResults.donations.length > 0 && (
                <div className="py-1.5">
                  <div className="px-4 py-1 text-[11px] font-medium text-[#64748B]">Donations</div>
                  {searchResults.donations.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        navigate('/donations');
                      }}
                      className="w-full flex items-center justify-between px-4 py-2 text-left hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-xs text-[#64748B] mr-2">{d.id}</span>
                        <span className="text-xs font-medium text-[#172B4D]">{d.itemType}</span>
                        <span className="text-xs text-[#64748B]"> · {d.donorName}</span>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#475569] shrink-0">
                        {d.availableQuantity} avail
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.requests.length > 0 && (
                <div className="py-1.5">
                  <div className="px-4 py-1 text-[11px] font-medium text-[#64748B]">Shelter Requests</div>
                  {searchResults.requests.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        navigate('/requests');
                      }}
                      className="w-full flex items-center justify-between px-4 py-2 text-left hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-xs text-[#64748B] mr-2">{r.id}</span>
                        <span className="text-xs font-medium text-[#172B4D]">{r.shelterName}</span>
                        <span className="text-xs text-[#64748B]"> · {r.itemType}</span>
                      </div>
                      <span className="text-xs text-[#475569] shrink-0">{r.priority}</span>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.deliveries.length > 0 && (
                <div className="py-1.5">
                  <div className="px-4 py-1 text-[11px] font-medium text-[#64748B]">Deliveries</div>
                  {searchResults.deliveries.map((del) => (
                    <button
                      key={del.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        navigate('/deliveries');
                      }}
                      className="w-full flex items-center justify-between px-4 py-2 text-left hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-xs text-[#64748B] mr-2">{del.id}</span>
                        <span className="text-xs font-medium text-[#172B4D]">{del.shelterName}</span>
                        <span className="text-xs text-[#64748B]">
                          {' '}· {del.volunteerName || 'Unassigned'}
                        </span>
                      </div>
                      <span className="text-xs text-[#475569] shrink-0">{del.status}</span>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.donations.length === 0 &&
                searchResults.requests.length === 0 &&
                searchResults.deliveries.length === 0 && (
                  <div className="p-8 text-center text-xs text-[#64748B]">
                    No records matched “{searchQuery}”.
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      <JudgeTourBar
        stepIndex={tourStep}
        onStepChange={setTourStep}
        onExit={() => setTourStep(null)}
      />
    </div>
  );
}
