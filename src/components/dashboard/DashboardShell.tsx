import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  Users,
  Shield,
  BarChart3,
  FileClock,
  Settings,
  Home,
  UserCheck,
  QrCode,
  MessageSquareWarning,
  Wrench,
  Receipt,
  CreditCard,
  Wallet,
  FileCheck2,
  Briefcase,
  CalendarClock,
  Car,
  TrendingDown,
  Megaphone,
  Bell,
  GitBranch,
  UserPlus,
  LogIn,
  LogOut,
  History,
  AlertTriangle,
  Clock,
  CheckSquare,
  Search,
  Sun,
  Moon,
  Menu,
  X,
  Power,
} from 'lucide-react';
import { BrandMark } from '../ui/Primitives.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { SessionUser } from '../../lib/api.ts';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const ROLE_NAVIGATION: Record<SessionUser['role'], NavItem[]> = {
  super_admin: [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'societies', label: 'Societies', icon: Building2 },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'roles', label: 'Roles & Permissions', icon: Shield },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'audit', label: 'Audit Logs', icon: FileClock },
    { id: 'settings', label: 'Settings', icon: Settings },
  ],
  society_admin: [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'residents', label: 'Residents', icon: Users },
    { id: 'properties', label: 'Properties', icon: Home },
    { id: 'visitors', label: 'Visitors', icon: QrCode },
    { id: 'complaints', label: 'Complaints', icon: MessageSquareWarning },
    { id: 'maintenance', label: 'Maintenance', icon: Wrench },
    { id: 'billing', label: 'Billing & Invoices', icon: Receipt },
    { id: 'pos', label: 'POS Collection', icon: CreditCard },
    { id: 'payments', label: 'Payments', icon: Wallet },
    { id: 'receipts', label: 'Receipts', icon: FileCheck2 },
    { id: 'staff', label: 'Staff', icon: Briefcase },
    { id: 'facilities', label: 'Facilities', icon: CalendarClock },
    { id: 'parking', label: 'Parking', icon: Car },
    { id: 'expenses', label: 'Expenses', icon: TrendingDown },
    { id: 'notices', label: 'Notices', icon: Megaphone },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'audit', label: 'Audit Logs', icon: FileClock },
    { id: 'workflows', label: 'SOP Workflows', icon: GitBranch },
    { id: 'settings', label: 'Settings', icon: Settings },
  ],
  resident: [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'my-property', label: 'My Property', icon: Home },
    { id: 'family', label: 'Family Members', icon: UserPlus },
    { id: 'my-visitors', label: 'My Visitors', icon: QrCode },
    { id: 'complaints', label: 'Complaints', icon: MessageSquareWarning },
    { id: 'maintenance', label: 'Maintenance Requests', icon: Wrench },
    { id: 'my-invoices', label: 'My Invoices', icon: Receipt },
    { id: 'payment-history', label: 'Payment History', icon: Wallet },
    { id: 'receipts', label: 'Receipts', icon: FileCheck2 },
    { id: 'facilities', label: 'Facility Bookings', icon: CalendarClock },
    { id: 'vehicles', label: 'My Vehicles', icon: Car },
    { id: 'notices', label: 'Notices', icon: Megaphone },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Profile', icon: Settings },
  ],
  security_guard: [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'expected-visitors', label: 'Expected Visitors', icon: UserCheck },
    { id: 'visitor-entry', label: 'Visitor Entry', icon: LogIn },
    { id: 'visitor-exit', label: 'Visitor Exit', icon: LogOut },
    { id: 'visitor-history', label: 'Visitor History', icon: History },
    { id: 'incidents', label: 'Security Incidents', icon: AlertTriangle },
    { id: 'shifts', label: 'My Shifts', icon: Clock },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Profile', icon: Settings },
  ],
  staff: [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'my-tasks', label: 'My Tasks', icon: CheckSquare },
    { id: 'maintenance', label: 'Maintenance Assignments', icon: Wrench },
    { id: 'task-history', label: 'Task History', icon: History },
    { id: 'attendance', label: 'Attendance', icon: Clock },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Profile', icon: Settings },
  ],
};

export function DashboardShell({
  user,
  activeTab,
  onSelectTab,
  searchQuery,
  onSearchChange,
  theme,
  onToggleTheme,
  onLogout,
  children,
}: {
  user: SessionUser;
  activeTab: string;
  onSelectTab: (id: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const navItems = ROLE_NAVIGATION[user.role] || [];
  const activeItem = navItems.find((n) => n.id === activeTab) ?? navItems[0];

  useEffect(() => {
    apiRequest<Array<{ is_read: number }>>('/api/notifications')
      .then((rows) => setUnreadCount(rows.filter((r) => !r.is_read).length))
      .catch(() => {});
  }, [activeTab]);

  const roleBadge: Record<SessionUser['role'], string> = {
    super_admin: 'Super Admin',
    society_admin: 'Society Admin',
    resident: 'Resident',
    security_guard: 'Security Guard',
    staff: 'Staff Member',
  };

  const defaultAvatar =
    user.role === 'super_admin'
      ? '/src/assets/images/avatar_super_admin_1797363392738.jpg'
      : user.role === 'society_admin'
      ? '/src/assets/images/avatar_society_admin_1797363392692.jpg'
      : '/src/assets/images/avatar_resident_user_1797363395868.jpg';

  return (
    <div className="min-h-screen flex bg-[#F7F7F7] dark:bg-[#111111] text-[#111111] dark:text-[#F5F5F5] transition-colors duration-200">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (Reference Image 1 inspired dark charcoal sidebar) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[264px] shrink-0 flex flex-col bg-white dark:bg-[#151515] border-r border-neutral-200 dark:border-neutral-800/90 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800/90">
          <BrandMark />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-neutral-500 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800/80">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">Workspace</p>
          <p className="text-xs font-medium text-[#111111] dark:text-neutral-200 truncate mt-0.5">
            {user.society_name || 'Platform Governance'}
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all text-left whitespace-nowrap ${
                  active
                    ? 'bg-[#E8490F] text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-[#1F1F1F] hover:text-[#111111] dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Theme Switcher & Sign Out */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800/90 space-y-3">
          <div className="flex items-center p-1 rounded-lg bg-[#F7F7F7] dark:bg-[#111111] border border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => theme === 'dark' && onToggleTheme()}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'light' ? 'bg-white text-[#111111] shadow-xs' : 'text-neutral-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> Light
            </button>
            <button
              type="button"
              onClick={() => theme === 'light' && onToggleTheme()}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'dark' ? 'bg-[#222222] text-white shadow-xs' : 'text-neutral-500'
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> Dark
            </button>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:border-rose-500/60 hover:text-rose-500 transition-colors"
          >
            <Power className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/90 dark:bg-[#151515]/90 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-neutral-200 dark:border-neutral-800"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-lg font-semibold text-[#111111] dark:text-white truncate">
              {activeItem?.label || 'Dashboard'}
            </h1>
          </div>

          <div className="hidden md:flex items-center flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-white/80 dark:text-white/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search records in current view..."
                className="w-full pl-10 pr-4 py-2 rounded-lg bg-[#E8490F] text-white placeholder:text-white/75 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#FF6A2B]"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user.role !== 'super_admin' || navItems.some((n) => n.id === 'notifications') ? (
              <button
                type="button"
                onClick={() =>
                  onSelectTab(navItems.some((n) => n.id === 'notifications') ? 'notifications' : 'audit')
                }
                className="relative p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-[#E8490F] transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-[#E8490F] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            ) : null}

            <div className="flex items-center gap-2.5 pl-2 border-l border-neutral-200 dark:border-neutral-800">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-semibold text-[#111111] dark:text-white leading-tight">{user.full_name}</p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{roleBadge[user.role]}</p>
              </div>
              <img
                src={user.avatar_url || defaultAvatar}
                alt={user.full_name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-neutral-300 dark:border-neutral-700"
              />
            </div>
          </div>
        </header>

        {/* Active Module Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto animate-fade-slide">
          {children}
        </main>
      </div>
    </div>
  );
}
