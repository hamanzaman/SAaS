import {
  AlertTriangle,
  Bell,
  Briefcase,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCheck,
  CheckSquare,
  FileText,
  FolderKanban,
  FolderOpen,
  History,
  Menu,
  Moon,
  Package,
  Receipt,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useTranslations } from '../../data/i18n';
import type { AppNotification, NavSection, NotificationCategory } from '../../types';
import { formatRelativeTime } from '../../utils/format';
import { ROLE_META, getRoleLabel, getRoleShortLabel } from '../../utils/permissions';
import {
  NotificationCenterDrawer,
  type NotificationDrawerTab,
} from '../notifications/NotificationCenterDrawer';
import { Avatar } from '../ui/Avatar';

interface HeaderProps {
  onOpenMobile: () => void;
}

export function Header({ onOpenMobile }: HeaderProps) {
  const {
    activeSection,
    setActiveSection,
    globalSearch,
    setGlobalSearch,
    clients,
    projects,
    tasks,
    staff,
    packs,
    events,
    quotes,
    invoices,
    payments,
    financeEntries,
    documents,
    notifications,
    unreadNotificationCount,
    criticalNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    preferences,
    toggleTheme,
    platformUsers,
    currentUser,
    canAccessSection,
    switchActiveUser,
  } = useApp();
  const t = useTranslations(preferences.language);

  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'client' | 'echeance' | 'tache' | 'facture'>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<NotificationDrawerTab>('alerts');
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const activeUsers = useMemo(
    () => platformUsers.filter((u) => u.isActive !== false),
    [platformUsers]
  );

  const popoverNotifications = useMemo(() => {
    const list =
      notifFilter === 'all'
        ? notifications
        : notifications.filter((n) => n.category === notifFilter);
    return list.slice(0, 8);
  }, [notifFilter, notifications]);

  const unreadByCategory = useMemo(() => {
    const counts = { all: 0, client: 0, echeance: 0, tache: 0, facture: 0 };
    for (const n of notifications) {
      if (n.read) continue;
      counts.all += 1;
      if (n.category === 'client' || n.category === 'echeance' || n.category === 'tache' || n.category === 'facture') {
        counts[n.category] += 1;
      }
    }
    return counts;
  }, [notifications]);

  const openNotifDrawer = (tab: NotificationDrawerTab) => {
    setNotifOpen(false);
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  const handleNotificationClick = (item: AppNotification) => {
    markNotificationRead(item.id);
    setNotifOpen(false);
    setActiveSection(item.targetSection);
  };

  const renderNotifIcon = (category: NotificationCategory, severity: AppNotification['severity']) => {
    if (severity === 'critique') {
      return (
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
          <AlertTriangle className="h-4 w-4" />
        </div>
      );
    }
    switch (category) {
      case 'client':
        return (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
            <Briefcase className="h-4 w-4" />
          </div>
        );
      case 'echeance':
        return (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
            <CalendarClock className="h-4 w-4" />
          </div>
        );
      case 'tache':
        return (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <CheckSquare className="h-4 w-4" />
          </div>
        );
      case 'facture':
        return (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <Receipt className="h-4 w-4" />
          </div>
        );
      default:
        return (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <Sparkles className="h-4 w-4" />
          </div>
        );
    }
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return { clients: [], projects: [], tasks: [], staff: [], packs: [], events: [], quotes: [], invoices: [], payments: [], finances: [], documents: [], total: 0 };
    const matchedClients = canAccessSection('clients')
      ? clients
          .filter((c) => c.companyName.toLowerCase().includes(q) || c.contactName.toLowerCase().includes(q))
          .slice(0, 4)
      : [];
    const matchedProjects = canAccessSection('projects')
      ? projects
          .filter(
            (pr) =>
              pr.code.toLowerCase().includes(q) ||
              pr.name.toLowerCase().includes(q) ||
              pr.clientName.toLowerCase().includes(q) ||
              (pr.description ?? '').toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    const matchedTasks = canAccessSection('tasks')
      ? tasks
          .filter((tk) => {
            const assigneeName = tk.assigneeId
              ? staff.find((s) => s.id === tk.assigneeId)?.fullName ?? ''
              : '';
            return (
              tk.code.toLowerCase().includes(q) ||
              tk.title.toLowerCase().includes(q) ||
              tk.description.toLowerCase().includes(q) ||
              assigneeName.toLowerCase().includes(q) ||
              tk.tags.some((tag) => tag.toLowerCase().includes(q))
            );
          })
          .slice(0, 4)
      : [];
    const matchedStaff = canAccessSection('staff')
      ? staff
          .filter((s) => s.fullName.toLowerCase().includes(q) || s.role.toLowerCase().includes(q))
          .slice(0, 4)
      : [];
    const matchedPacks = canAccessSection('packs')
      ? packs
          .filter((p) => p.name.toLowerCase().includes(q) || p.shortName.toLowerCase().includes(q))
          .slice(0, 3)
      : [];
    const matchedEvents = canAccessSection('calendar')
      ? events
          .filter(
            (ev) =>
              ev.title.toLowerCase().includes(q) ||
              (ev.location ?? '').toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    const matchedQuotes = canAccessSection('quotes')
      ? quotes
          .filter(
            (qt) =>
              qt.number.toLowerCase().includes(q) ||
              qt.title.toLowerCase().includes(q) ||
              qt.clientName.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    const matchedInvoices = canAccessSection('invoices')
      ? invoices
          .filter(
            (inv) =>
              inv.number.toLowerCase().includes(q) ||
              inv.title.toLowerCase().includes(q) ||
              inv.clientName.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    const matchedPayments = canAccessSection('payments')
      ? payments
          .filter(
            (p) =>
              p.clientName.toLowerCase().includes(q) ||
              p.invoiceNumber.toLowerCase().includes(q) ||
              (p.reference ?? '').toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    const matchedFinances = canAccessSection('finances')
      ? financeEntries
          .filter(
            (f) =>
              f.title.toLowerCase().includes(q) ||
              f.counterparty.toLowerCase().includes(q) ||
              f.category.toLowerCase().includes(q) ||
              (f.reference ?? '').toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    const matchedDocuments = canAccessSection('documents')
      ? documents
          .filter(
            (d) =>
              d.name.toLowerCase().includes(q) ||
              (d.clientName ?? '').toLowerCase().includes(q) ||
              d.category.toLowerCase().includes(q) ||
              d.tags.some((tag) => tag.toLowerCase().includes(q))
          )
          .slice(0, 4)
      : [];
    return {
      clients: matchedClients,
      projects: matchedProjects,
      tasks: matchedTasks,
      staff: matchedStaff,
      packs: matchedPacks,
      events: matchedEvents,
      quotes: matchedQuotes,
      invoices: matchedInvoices,
      payments: matchedPayments,
      finances: matchedFinances,
      documents: matchedDocuments,
      total:
        matchedClients.length +
        matchedProjects.length +
        matchedTasks.length +
        matchedStaff.length +
        matchedPacks.length +
        matchedEvents.length +
        matchedQuotes.length +
        matchedInvoices.length +
        matchedPayments.length +
        matchedFinances.length +
        matchedDocuments.length,
    };
  }, [canAccessSection, clients, documents, events, financeEntries, globalSearch, invoices, packs, payments, projects, quotes, staff, tasks]);

  const jumpTo = (section: NavSection) => {
    setActiveSection(section);
    setSearchFocused(false);
    setProfileOpen(false);
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 sm:px-6 lg:px-8">
      {/* Left: Mobile Trigger + Global Search */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Ouvrir le menu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div ref={searchRef} className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={globalSearch}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:border-indigo-500 dark:focus:bg-slate-800"
          />
          {globalSearch && (
            <button
              type="button"
              onClick={() => setGlobalSearch('')}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Global Search Results Popover */}
          {searchFocused && globalSearch.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-12 z-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {searchResults.total === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  Aucun résultat pour « {globalSearch} »
                </div>
              ) : (
                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {searchResults.clients.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Clients</p>
                      {searchResults.clients.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => jumpTo('clients')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Briefcase className="h-4 w-4 shrink-0 text-indigo-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">{c.companyName}</p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{c.contactName}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.projects.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Projets</p>
                      {searchResults.projects.map((pr) => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => jumpTo('projects')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <FolderKanban className="h-4 w-4 shrink-0 text-indigo-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {pr.code} — {pr.name}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {pr.clientName} · {pr.progress}%
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.tasks.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Tâches</p>
                      {searchResults.tasks.map((tk) => (
                        <button
                          key={tk.id}
                          type="button"
                          onClick={() => jumpTo('tasks')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <CheckSquare className="h-4 w-4 shrink-0 text-amber-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {tk.code} — {tk.title}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {tk.dueDate} · {tk.priority}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.staff.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Équipe</p>
                      {searchResults.staff.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => jumpTo('staff')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Users className="h-4 w-4 shrink-0 text-violet-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">{s.fullName}</p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{s.role}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.events.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Calendrier</p>
                      {searchResults.events.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => jumpTo('calendar')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <CalendarDays className="h-4 w-4 shrink-0 text-rose-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">{ev.title}</p>
                            <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {ev.date} {ev.allDay ? '· Journée' : `· ${ev.startTime}`}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.quotes.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Devis</p>
                      {searchResults.quotes.map((qt) => (
                        <button
                          key={qt.id}
                          type="button"
                          onClick={() => jumpTo('quotes')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <FileText className="h-4 w-4 shrink-0 text-indigo-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {qt.number} — {qt.clientName}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {qt.title}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.invoices.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Facturation</p>
                      {searchResults.invoices.map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => jumpTo('invoices')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Receipt className="h-4 w-4 shrink-0 text-emerald-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {inv.number} — {inv.clientName}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {inv.title}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.payments.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Paiements</p>
                      {searchResults.payments.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => jumpTo('payments')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Wallet className="h-4 w-4 shrink-0 text-emerald-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {p.clientName} — {p.invoiceNumber}
                            </p>
                            <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {p.date}{p.reference ? ` · ${p.reference}` : ''}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.finances.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Finances</p>
                      {searchResults.finances.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => jumpTo('finances')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <TrendingUp className="h-4 w-4 shrink-0 text-indigo-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {f.title}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {f.category} · {f.counterparty}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.documents.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Documents</p>
                      {searchResults.documents.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => jumpTo('documents')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <FolderOpen className="h-4 w-4 shrink-0 text-sky-500" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {doc.name}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {doc.clientName || 'Interne'} · {doc.category}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.packs.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-xs font-medium text-slate-400">Packs</p>
                      {searchResults.packs.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => jumpTo('packs')}
                          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Package className="h-4 w-4 shrink-0 text-sky-500" />
                          <p className="truncate font-medium text-slate-900 dark:text-slate-100">{p.name}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: AI Assistant + Theme Toggle + Notifications + Profile */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => jumpTo('assistant')}
          aria-label={t.nav.assistant}
          title={t.nav.assistant}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
            activeSection === 'assistant'
              ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400'
              : 'text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-300 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-400'
          }`}
        >
          <Sparkles className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={preferences.theme === 'dark' ? t.lightMode : t.darkMode}
          title={preferences.theme === 'dark' ? t.lightMode : t.darkMode}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          {preferences.theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </button>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label={t.notifications}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <Bell className="h-[18px] w-[18px]" />
            {unreadNotificationCount > 0 && (
              <span
                className={`absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white tabular-nums ${
                  criticalNotificationCount > 0 ? 'bg-rose-600' : 'bg-indigo-600'
                }`}
              >
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-12 z-40 w-[340px] max-w-[92vw] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 sm:w-[400px]">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.notifications}
                  </h3>
                  {criticalNotificationCount > 0 && (
                    <span className="inline-flex items-center rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 tabular-nums">
                      {criticalNotificationCount} urgente{criticalNotificationCount > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {unreadNotificationCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 whitespace-nowrap"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Tout lire
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openNotifDrawer('settings')}
                    title="Préférences de notifications"
                    aria-label="Préférences de notifications"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Quick Category Pills */}
              <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                {(
                  [
                    { id: 'all', label: 'Toutes' },
                    { id: 'client', label: 'Clients' },
                    { id: 'echeance', label: 'Échéances' },
                    { id: 'tache', label: 'Tâches' },
                    { id: 'facture', label: 'Factures' },
                  ] as const
                ).map((tab) => {
                  const active = notifFilter === tab.id;
                  const count = unreadByCategory[tab.id];
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setNotifFilter(tab.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {count > 0 && (
                        <span
                          className={`inline-flex min-w-[15px] items-center justify-center rounded px-1 text-[10px] font-semibold tabular-nums ${
                            active
                              ? 'bg-white/25 text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {popoverNotifications.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">
                    {t.noNotifications}
                  </p>
                ) : (
                  popoverNotifications.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleNotificationClick(item)}
                      className={`group relative flex cursor-pointer items-start gap-2.5 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                        item.read ? '' : 'bg-indigo-50/35 dark:bg-indigo-950/20'
                      }`}
                    >
                      {renderNotifIcon(item.category, item.severity)}
                      <div className="min-w-0 flex-1 pr-5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {!item.read && (
                              <span
                                className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                                  item.severity === 'critique'
                                    ? 'bg-rose-500'
                                    : item.severity === 'attention'
                                    ? 'bg-amber-500'
                                    : 'bg-indigo-500'
                                }`}
                              />
                            )}
                            {item.title}
                          </p>
                          <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                            {formatRelativeTime(item.timestamp, preferences.language)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {item.description}
                        </p>
                        {item.metaLabel && (
                          <span
                            className={`mt-1.5 inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              item.severity === 'critique'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : item.severity === 'attention'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {item.metaLabel}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          dismissNotification(item.id);
                        }}
                        title="Masquer"
                        aria-label="Masquer cette notification"
                        className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 opacity-0 transition-opacity hover:bg-slate-200/70 hover:text-slate-700 group-hover:opacity-100 dark:hover:bg-slate-700"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => openNotifDrawer('alerts')}
                  className="w-full rounded-lg py-1 text-center text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                >
                  Ouvrir le centre de notifications ({notifications.length})
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2.5 rounded-xl p-1 pr-2 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Avatar name={currentUser.name} src={currentUser.avatarUrl} size="sm" />
            <div className="hidden text-left sm:block">
              <p className="text-sm font-medium leading-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {currentUser.name}
              </p>
              <p className="text-xs leading-tight text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {getRoleLabel(currentUser.role)}
              </p>
            </div>
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-12 z-40 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-3 py-2.5 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {currentUser.name}
                  </p>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                      (ROLE_META[currentUser.role] ?? ROLE_META.employe).badgeClass
                    }`}
                  >
                    {getRoleShortLabel(currentUser.role)}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {currentUser.jobTitle ? `${currentUser.jobTitle} · ` : ''}
                  {currentUser.email}
                </p>
              </div>

              {activeUsers.length > 1 && (
                <div className="border-b border-slate-100 py-1.5 dark:border-slate-800">
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Changer de session
                  </p>
                  <div className="max-h-44 space-y-0.5 overflow-y-auto px-1">
                    {activeUsers.map((user) => {
                      const isActive = user.id === currentUser.id;
                      const roleMeta = ROLE_META[user.role] ?? ROLE_META.employe;
                      return (
                        <button
                          key={user.id}
                          type="button"
                          onClick={() => {
                            if (!isActive) switchActiveUser(user.id);
                            setProfileOpen(false);
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors ${
                            isActive
                              ? 'bg-indigo-50/80 dark:bg-indigo-950/50'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Avatar name={user.name} src={user.avatarUrl} size="xs" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                              {user.name}
                            </p>
                            <span
                              className={`inline-flex items-center rounded border px-1 py-0 text-[9px] font-semibold ${roleMeta.badgeClass}`}
                            >
                              {getRoleShortLabel(user.role)}
                            </span>
                          </div>
                          {isActive && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-1">
                {canAccessSection('activity') && (
                  <button
                    type="button"
                    onClick={() => jumpTo('activity')}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                      activeSection === 'activity'
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <History className="h-4 w-4" />
                    {t.nav.activity}
                  </button>
                )}
                {canAccessSection('settings') && (
                  <button
                    type="button"
                    onClick={() => jumpTo('settings')}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                      activeSection === 'settings'
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Settings className="h-4 w-4" />
                    {t.nav.settings}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    toggleTheme();
                    setProfileOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {preferences.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  {preferences.theme === 'dark' ? t.lightMode : t.darkMode}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <NotificationCenterDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        onClose={() => setDrawerOpen(false)}
      />
    </header>
  );
}
