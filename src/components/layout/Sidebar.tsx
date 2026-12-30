import {
  BarChart3,
  Briefcase,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderKanban,
  FolderOpen,
  History,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useTranslations } from '../../data/i18n';
import type { NavSection } from '../../types';
import { BrandLogo } from '../ui/BrandLogo';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavSection; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'assistant', icon: Sparkles },
  { id: 'staff', icon: Users },
  { id: 'clients', icon: Briefcase },
  { id: 'projects', icon: FolderKanban },
  { id: 'tasks', icon: CheckSquare },
  { id: 'calendar', icon: CalendarDays },
  { id: 'quotes', icon: FileText },
  { id: 'invoices', icon: Receipt },
  { id: 'payments', icon: Wallet },
  { id: 'finances', icon: TrendingUp },
  { id: 'documents', icon: FolderOpen },
  { id: 'packs', icon: Package },
  { id: 'reports', icon: BarChart3 },
  { id: 'activity', icon: History },
  { id: 'settings', icon: Settings },
];

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }: SidebarProps) {
  const { activeSection, setActiveSection, companyProfile, preferences, canAccessSection } = useApp();
  const t = useTranslations(preferences.language);
  const visibleNavItems = NAV_ITEMS.filter((item) => canAccessSection(item.id));

  const handleSelect = (id: NavSection) => {
    setActiveSection(id);
    onCloseMobile();
  };

  const renderNav = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-slate-200/80 dark:border-slate-800 ${
          isCollapsed ? 'justify-center px-3' : 'justify-between px-5'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex min-w-0 items-center gap-3 text-left focus-visible:outline-none"
        >
          <BrandLogo
            logoDataUrl={companyProfile.logoDataUrl}
            alt={companyProfile.name}
            size="sm"
          />
          {!isCollapsed && (
            <span className="truncate font-display text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {companyProfile.name}
            </span>
          )}
        </button>

        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fermer le menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5" aria-label="Navigation principale">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              title={isCollapsed ? t.nav[item.id] : undefined}
              className={`group flex w-full items-center rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5'
              } ${
                isActive
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                  isActive
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-400 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-200'
                }`}
              />
              {!isCollapsed && <span className="truncate">{t.nav[item.id]}</span>}
            </button>
          );
        })}
      </nav>

      {/* Desktop Collapse Control */}
      <div className="hidden shrink-0 border-t border-slate-200/80 p-3 dark:border-slate-800 lg:block">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCollapsed ? t.expandSidebar : t.collapseSidebar}
          className={`flex w-full items-center rounded-xl py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 ${
            isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
          }`}
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4 shrink-0" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span className="truncate whitespace-nowrap">{t.collapseSidebar}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-slate-200/80 bg-white transition-[width] duration-200 ease-out dark:border-slate-800 dark:bg-slate-900 lg:block ${
          collapsed ? 'w-[76px]' : 'w-[260px]'
        }`}
      >
        {renderNav(collapsed)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            onClick={onCloseMobile}
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 h-full w-[272px] max-w-[85vw] border-r border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {renderNav(false)}
          </aside>
        </div>
      )}
    </>
  );
}
