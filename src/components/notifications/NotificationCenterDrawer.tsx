import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bell,
  Briefcase,
  CalendarClock,
  CheckCheck,
  CheckSquare,
  ChevronRight,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { AppNotification, NotificationCategory } from '../../types';
import { formatRelativeTime } from '../../utils/format';

export type NotificationDrawerTab = 'alerts' | 'settings';
type CategoryFilter = 'all' | 'client' | 'echeance' | 'tache' | 'facture';

interface NotificationCenterDrawerProps {
  open: boolean;
  initialTab?: NotificationDrawerTab;
  onClose: () => void;
}

const CATEGORY_META: Record<
  NotificationCategory,
  { label: string; icon: typeof Bell; iconClass: string }
> = {
  client: {
    label: 'Clients',
    icon: Briefcase,
    iconClass: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
  },
  echeance: {
    label: 'Échéances',
    icon: CalendarClock,
    iconClass: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
  },
  tache: {
    label: 'Tâches',
    icon: CheckSquare,
    iconClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
  },
  facture: {
    label: 'Factures',
    icon: Receipt,
    iconClass: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
  },
  systeme: {
    label: 'Activité',
    icon: Sparkles,
    iconClass: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
  },
};

const FILTER_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Toutes' },
  { id: 'client', label: 'Clients' },
  { id: 'echeance', label: 'Échéances' },
  { id: 'tache', label: 'Tâches' },
  { id: 'facture', label: 'Factures' },
];

const LEAD_DAY_OPTIONS = [1, 3, 7, 14] as const;

export function NotificationCenterDrawer({
  open,
  initialTab = 'alerts',
  onClose,
}: NotificationCenterDrawerProps) {
  const {
    notifications,
    unreadNotificationCount,
    dismissedNotificationCount,
    notificationSettings,
    updateNotificationSettings,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    restoreDismissedNotifications,
    setActiveSection,
    preferences,
  } = useApp();

  const [tab, setTab] = useState<NotificationDrawerTab>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [onlyUnread, setOnlyUnread] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  const unreadByCategory = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: 0,
      client: 0,
      echeance: 0,
      tache: 0,
      facture: 0,
    };
    for (const n of notifications) {
      if (n.read) continue;
      counts.all += 1;
      if (n.category === 'client' || n.category === 'echeance' || n.category === 'tache' || n.category === 'facture') {
        counts[n.category] += 1;
      }
    }
    return counts;
  }, [notifications]);

  const filtered = useMemo(
    () =>
      notifications.filter((n) => {
        if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
        if (onlyUnread && n.read) return false;
        return true;
      }),
    [categoryFilter, notifications, onlyUnread]
  );

  const handleOpenNotification = (item: AppNotification) => {
    markNotificationRead(item.id);
    setActiveSection(item.targetSection);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Centre de notifications"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <Bell className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Centre de notifications
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {unreadNotificationCount > 0
                      ? `${unreadNotificationCount} non lue${unreadNotificationCount > 1 ? 's' : ''}`
                      : 'Tout est à jour'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Primary Tabs: Alertes vs Préférences */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-2.5 dark:border-slate-800">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setTab('alerts')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === 'alerts'
                      ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <Bell className="h-3.5 w-3.5" />
                  Alertes
                </button>
                <button
                  type="button"
                  onClick={() => setTab('settings')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === 'settings'
                      ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Préférences
                </button>
              </div>

              {tab === 'alerts' && unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 whitespace-nowrap"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Tout lire
                </button>
              )}
            </div>

            {/* Body */}
            {tab === 'alerts' ? (
              <>
                {/* Category Filter Bar */}
                <div className="shrink-0 space-y-2.5 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
                  <div className="flex flex-wrap gap-1.5">
                    {FILTER_TABS.map((item) => {
                      const active = categoryFilter === item.id;
                      const count = unreadByCategory[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setCategoryFilter(item.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                          }`}
                        >
                          <span>{item.label}</span>
                          {count > 0 && (
                            <span
                              className={`inline-flex min-w-[16px] items-center justify-center rounded px-1 text-[10px] font-semibold tabular-nums ${
                                active
                                  ? 'bg-white/25 text-white'
                                  : 'bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200'
                              }`}
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <input
                        type="checkbox"
                        checked={onlyUnread}
                        onChange={(e) => setOnlyUnread(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      Afficher uniquement les non lues
                    </label>
                    {dismissedNotificationCount > 0 && (
                      <button
                        type="button"
                        onClick={restoreDismissedNotifications}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restaurer ({dismissedNotificationCount})
                      </button>
                    )}
                  </div>
                </div>

                {/* List */}
                <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                      <Bell className="h-10 w-10 text-slate-300 dark:text-slate-600" />
                      <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                        Aucune notification à afficher
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Les nouvelles alertes clients, échéances, tâches et factures impayées apparaîtront ici automatiquement.
                      </p>
                    </div>
                  ) : (
                    filtered.map((item) => {
                      const meta = CATEGORY_META[item.category];
                      const Icon = meta.icon;
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleOpenNotification(item)}
                          className={`group relative flex cursor-pointer items-start gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                            item.read ? '' : 'bg-indigo-50/35 dark:bg-indigo-950/20'
                          }`}
                        >
                          <div
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              item.severity === 'critique'
                                ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                                : meta.iconClass
                            }`}
                          >
                            {item.severity === 'critique' ? (
                              <AlertTriangle className="h-4 w-4" />
                            ) : (
                              <Icon className="h-4 w-4" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1 pr-6">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {!item.read && (
                                <span
                                  className={`h-2 w-2 shrink-0 rounded-full ${
                                    item.severity === 'critique'
                                      ? 'bg-rose-500'
                                      : item.severity === 'attention'
                                      ? 'bg-amber-500'
                                      : 'bg-indigo-500'
                                  }`}
                                />
                              )}
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {item.title}
                              </p>
                            </div>

                            <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                              {item.description}
                            </p>

                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                              <span
                                className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-medium ${
                                  item.severity === 'critique'
                                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                    : item.severity === 'attention'
                                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {item.metaLabel || meta.label}
                              </span>
                              <span className="text-slate-400 tabular-nums">
                                {formatRelativeTime(item.timestamp, preferences.language)}
                              </span>
                              <span className="inline-flex items-center gap-0.5 font-medium text-indigo-600 opacity-0 transition-opacity group-hover:opacity-100 dark:text-indigo-400">
                                Ouvrir
                                <ChevronRight className="h-3 w-3" />
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              dismissNotification(item.id);
                            }}
                            title="Masquer cette notification"
                            aria-label="Masquer"
                            className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-200/70 hover:text-slate-700 group-hover:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              /* Preferences Tab */
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Choisissez les types d’alertes calculées automatiquement à partir de vos clients, rendez-vous, projets, tâches et factures.
                </p>

                <div className="space-y-3">
                  {[
                    {
                      key: 'newClients' as const,
                      title: 'Nouveaux clients',
                      desc: 'Alerte à chaque ajout ou mise à jour de client dans le portefeuille.',
                      icon: Briefcase,
                      iconClass: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
                    },
                    {
                      key: 'deadlines' as const,
                      title: 'Échéances (Calendrier & Projets)',
                      desc: 'Rappels avant les rendez-vous, livraisons et dates limites de projets.',
                      icon: CalendarClock,
                      iconClass: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
                    },
                    {
                      key: 'tasks' as const,
                      title: 'Tâches & retards',
                      desc: 'Alertes sur les tâches urgentes, en retard ou dues aujourd’hui.',
                      icon: CheckSquare,
                      iconClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
                    },
                    {
                      key: 'unpaidInvoices' as const,
                      title: 'Factures impayées',
                      desc: 'Suivi automatique des factures en retard, partielles ou proches de l’échéance.',
                      icon: Receipt,
                      iconClass: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
                    },
                  ].map((row) => {
                    const Icon = row.icon;
                    const enabled = notificationSettings[row.key];
                    return (
                      <label
                        key={row.key}
                        className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 transition-colors hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-800/30 dark:hover:border-indigo-900/60"
                      >
                        <div className="flex items-start gap-3">
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${row.iconClass}`}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {row.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {row.desc}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          onClick={() => updateNotificationSettings({ [row.key]: !enabled })}
                          className={`relative mt-1 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            enabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                              enabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                            }`}
                          />
                        </button>
                      </label>
                    );
                  })}
                </div>

                {/* Lead Days Window */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Délai d’anticipation des échéances
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Déclencher un rappel pour les tâches, rendez-vous, projets et factures arrivant à échéance dans :
                  </p>
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {LEAD_DAY_OPTIONS.map((days) => {
                      const active = notificationSettings.leadDays === days;
                      return (
                        <button
                          key={days}
                          type="button"
                          onClick={() => updateNotificationSettings({ leadDays: days })}
                          className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-colors tabular-nums ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {days} jour{days > 1 ? 's' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
