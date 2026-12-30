import { AnimatePresence, motion } from 'framer-motion';
import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { ToastContainer } from './components/ui/ToastContainer';
import { AppProvider, useApp } from './context/AppContext';
import { ROLE_META, getRoleLabel } from './utils/permissions';
import { ActivityLogPage } from './pages/ActivityLogPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { CalendarPage } from './pages/CalendarPage';
import { ClientsPage } from './pages/ClientsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { FinancesPage } from './pages/FinancesPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { PacksPage } from './pages/PacksPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { QuotesPage } from './pages/QuotesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { StaffPage } from './pages/StaffPage';
import { TasksPage } from './pages/TasksPage';

function DashboardShell() {
  const { activeSection, setActiveSection, canAccessSection, currentUser } = useApp();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderSection = () => {
    if (!canAccessSection(activeSection)) {
      const roleMeta = ROLE_META[currentUser.role] ?? ROLE_META.employe;
      return (
        <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Accès restreint
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Votre profil <strong className="font-semibold text-slate-700 dark:text-slate-200">{currentUser.name}</strong> n’a pas l’autorisation d’accéder à ce module avec son rôle actuel.
          </p>
          <div className="mt-4 flex justify-center">
            <span className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${roleMeta.badgeClass}`}>
              {getRoleLabel(currentUser.role)}
            </span>
          </div>
          <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">
            Un Administrateur peut ajuster vos droits depuis les paramètres ou vous pouvez changer de session depuis le menu profil.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('dashboard')}
            className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
          >
            Retour au tableau de bord
          </button>
        </div>
      );
    }

    switch (activeSection) {
      case 'dashboard':
        return <DashboardPage />;
      case 'staff':
        return <StaffPage />;
      case 'clients':
        return <ClientsPage />;
      case 'projects':
        return <ProjectsPage />;
      case 'tasks':
        return <TasksPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'quotes':
        return <QuotesPage />;
      case 'invoices':
        return <InvoicesPage />;
      case 'payments':
        return <PaymentsPage />;
      case 'finances':
        return <FinancesPage />;
      case 'documents':
        return <DocumentsPage />;
      case 'assistant':
        return <AiAssistantPage />;
      case 'packs':
        return <PacksPage />;
      case 'reports':
        return <ReportsPage />;
      case 'activity':
        return <ActivityLogPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div
        className={`flex min-h-screen flex-col transition-[padding-left] duration-200 ease-out ${
          sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[260px]'
        }`}
      >
        <Header onOpenMobile={() => setMobileMenuOpen(true)} />

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {renderSection()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <DashboardShell />
    </AppProvider>
  );
}
