import { useEffect, useState } from 'react';
import { LandingPage } from './components/LandingPage.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { DashboardShell } from './components/dashboard/DashboardShell.tsx';
import { OverviewModule } from './components/dashboard/OverviewModule.tsx';
import {
  SocietiesModule,
  UsersModule,
  RolesPermissionsModule,
  AuditLogsModule,
  NotificationsModule,
  SettingsProfileModule,
} from './components/dashboard/AdminGovModules.tsx';
import {
  PropertiesModule,
  ResidentsModule,
  FamilyModule,
  ParkingVehiclesModule,
  NoticesModule,
  WorkflowsModule,
} from './components/dashboard/CommunityModules.tsx';
import {
  VisitorsModule,
  SecurityModule,
  ComplaintsModule,
  MaintenanceModule,
  StaffAttendanceModule,
} from './components/dashboard/SecurityOpsModules.tsx';
import {
  BillingInvoicesModule,
  PosCollectionModule,
  PaymentsReceiptsModule,
  FacilitiesModule,
  ExpensesModule,
  AnalyticsModule,
} from './components/dashboard/FinanceAnalyticsModules.tsx';
import { ToastStack } from './components/ui/Primitives.tsx';
import type { ToastMessage } from './components/ui/Primitives.tsx';
import { apiRequest, setAuthToken } from './lib/api.ts';
import type { SessionUser } from './lib/api.ts';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = window.localStorage.getItem('societyhub_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [user, setUser] = useState<SessionUser | null>(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [authModal, setAuthModal] = useState<{ open: boolean; mode: 'login' | 'register' }>({
    open: false,
    mode: 'login',
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('societyhub_theme', theme);
  }, [theme]);

  const addToast = (type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleLoginSuccess = (loggedInUser: SessionUser) => {
    setUser(loggedInUser);
    setActiveTab('overview');
    setSearchQuery('');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore if token already expired
    }
    setAuthToken(null);
    setUser(null);
    setActiveTab('overview');
    addToast('info', 'Signed out cleanly.');
  };

  const renderDashboardModule = () => {
    if (!user) return null;
    switch (activeTab) {
      case 'overview':
        return <OverviewModule user={user} theme={theme} onNavigate={setActiveTab} />;
      case 'societies':
        return <SocietiesModule search={searchQuery} onToast={addToast} />;
      case 'users':
        return <UsersModule user={user} search={searchQuery} onToast={addToast} />;
      case 'roles':
        return <RolesPermissionsModule onToast={addToast} />;
      case 'audit':
        return <AuditLogsModule search={searchQuery} />;
      case 'notifications':
        return <NotificationsModule onToast={addToast} />;
      case 'settings':
        return <SettingsProfileModule user={user} theme={theme} onToggleTheme={toggleTheme} onToast={addToast} />;
      case 'properties':
      case 'my-property':
        return <PropertiesModule user={user} search={searchQuery} onToast={addToast} />;
      case 'residents':
        return <ResidentsModule search={searchQuery} onToast={addToast} />;
      case 'family':
        return <FamilyModule onToast={addToast} />;
      case 'parking':
      case 'vehicles':
        return <ParkingVehiclesModule user={user} onToast={addToast} />;
      case 'notices':
        return <NoticesModule user={user} onToast={addToast} />;
      case 'workflows':
        return <WorkflowsModule onToast={addToast} />;
      case 'visitors':
      case 'my-visitors':
        return <VisitorsModule user={user} mode="all" search={searchQuery} onToast={addToast} />;
      case 'expected-visitors':
        return <VisitorsModule user={user} mode="expected" search={searchQuery} onToast={addToast} />;
      case 'visitor-entry':
        return <VisitorsModule user={user} mode="entry" search={searchQuery} onToast={addToast} />;
      case 'visitor-exit':
        return <VisitorsModule user={user} mode="exit" search={searchQuery} onToast={addToast} />;
      case 'visitor-history':
        return <VisitorsModule user={user} mode="history" search={searchQuery} onToast={addToast} />;
      case 'incidents':
        return <SecurityModule view="incidents" onToast={addToast} />;
      case 'shifts':
        return <SecurityModule view="shifts" onToast={addToast} />;
      case 'complaints':
        return <ComplaintsModule user={user} search={searchQuery} onToast={addToast} />;
      case 'maintenance':
      case 'my-tasks':
        return <MaintenanceModule user={user} search={searchQuery} onToast={addToast} />;
      case 'task-history':
        return <MaintenanceModule user={user} historyOnly search={searchQuery} onToast={addToast} />;
      case 'staff':
      case 'attendance':
        return <StaffAttendanceModule user={user} onToast={addToast} />;
      case 'billing':
      case 'my-invoices':
        return <BillingInvoicesModule user={user} search={searchQuery} onToast={addToast} />;
      case 'pos':
        return <PosCollectionModule onToast={addToast} onNavigate={setActiveTab} />;
      case 'payments':
      case 'payment-history':
        return <PaymentsReceiptsModule view="payments" search={searchQuery} />;
      case 'receipts':
        return <PaymentsReceiptsModule view="receipts" search={searchQuery} />;
      case 'facilities':
        return <FacilitiesModule user={user} onToast={addToast} />;
      case 'expenses':
        return <ExpensesModule onToast={addToast} />;
      case 'analytics':
        return <AnalyticsModule theme={theme} />;
      default:
        return <OverviewModule user={user} theme={theme} onNavigate={setActiveTab} />;
    }
  };

  return (
    <>
      {!user ? (
        <LandingPage
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
          onToast={addToast}
        />
      ) : (
        <DashboardShell
          user={user}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            setSearchQuery('');
          }}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          theme={theme}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
        >
          {renderDashboardModule()}
        </DashboardShell>
      )}

      <AuthModal
        open={authModal.open}
        initialMode={authModal.mode}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        onSuccess={handleLoginSuccess}
        onToast={addToast}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
