import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Calendar,
  CheckCheck,
  Clock,
  Download,
  Edit2,
  FileDown,
  FileUp,
  History,
  List,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { ActivityAction, ActivityItem, ActivityModule } from '../types';
import {
  ACTION_META,
  MODULE_META,
  resolveActivityAction,
  resolveActivityModule,
} from '../utils/activityMeta';
import { downloadCsv, formatDate, formatRelativeTime } from '../utils/format';
import { getTodayIso } from '../utils/paymentMath';
import { ROLE_META, getRoleLabel, getRoleShortLabel } from '../utils/permissions';

type PeriodFilter = 'all' | 'today' | '7d' | '30d';
type ViewMode = 'timeline' | 'table';

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function getDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Inconnu';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatDayGroupLabel(dateKey: string, todayIso: string, lang: 'fr' | 'en' | 'es'): string {
  if (dateKey === todayIso) return "Aujourd'hui";
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(
    yesterday.getDate()
  ).padStart(2, '0')}`;
  if (dateKey === yIso) return 'Hier';
  return formatDate(dateKey, lang);
}

function ActionIcon({ action }: { action: ActivityAction }) {
  switch (action) {
    case 'create':
      return <Plus className="h-4 w-4" />;
    case 'update':
      return <Edit2 className="h-3.5 w-3.5" />;
    case 'delete':
      return <Trash2 className="h-3.5 w-3.5" />;
    case 'status':
      return <RefreshCw className="h-3.5 w-3.5" />;
    case 'import':
      return <FileUp className="h-3.5 w-3.5" />;
    case 'export':
      return <FileDown className="h-3.5 w-3.5" />;
    case 'settings':
      return <Settings className="h-3.5 w-3.5" />;
    default:
      return <Activity className="h-3.5 w-3.5" />;
  }
}

function getActionIconBg(action: ActivityAction): string {
  switch (action) {
    case 'create':
      return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400';
    case 'update':
      return 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400';
    case 'delete':
      return 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400';
    case 'status':
      return 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400';
    case 'import':
      return 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400';
    case 'export':
      return 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400';
    default:
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  }
}

export function ActivityLogPage() {
  const {
    activities,
    platformUsers,
    currentUser,
    preferences,
    setActiveSection,
    markActivityRead,
    markAllActivitiesRead,
    clearActivities,
    addToast,
  } = useApp();
  const t = useTranslations(preferences.language);

  const [viewMode, setViewMode] = useState<ViewMode>('timeline');
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<'all' | ActivityModule>('all');
  const [actionFilter, setActionFilter] = useState<'all' | ActivityAction>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [selectedActivity, setSelectedActivity] = useState<ActivityItem | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const todayIso = useMemo(() => getTodayIso(), []);
  const userAvatarMap = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const u of platformUsers) {
      map.set(u.name.toLowerCase(), u.avatarUrl);
      map.set(u.email.toLowerCase(), u.avatarUrl);
    }
    return map;
  }, [platformUsers]);

  const actorOptions = useMemo(() => {
    const names = new Set<string>();
    for (const u of platformUsers) names.add(u.name);
    for (const a of activities) {
      if (a.actorName) names.add(a.actorName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [activities, platformUsers]);

  const enrichedActivities = useMemo(
    () =>
      activities.map((item) => ({
        item,
        module: resolveActivityModule(item),
        action: resolveActivityAction(item),
        actorName: item.actorName || currentUser.name,
        actorRole: item.actorRole || currentUser.role,
        actorEmail: item.actorEmail || currentUser.email,
      })),
    [activities, currentUser]
  );

  // KPI metrics
  const kpis = useMemo(() => {
    const total = enrichedActivities.length;
    const todayCount = enrichedActivities.filter(
      (e) => getDateKey(e.item.timestamp) === todayIso
    ).length;
    const creates = enrichedActivities.filter((e) => e.action === 'create').length;
    const updates = enrichedActivities.filter(
      (e) => e.action === 'update' || e.action === 'status' || e.action === 'settings'
    ).length;
    const deletes = enrichedActivities.filter((e) => e.action === 'delete').length;
    const distinctActors = new Set(enrichedActivities.map((e) => e.actorName)).size;
    const unread = enrichedActivities.filter((e) => !e.item.read).length;
    return { total, todayCount, creates, updates, deletes, distinctActors, unread };
  }, [enrichedActivities, todayIso]);

  // Filtered entries
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const nowMs = Date.now();
    return enrichedActivities.filter(({ item, module, action, actorName, actorEmail }) => {
      if (moduleFilter !== 'all' && module !== moduleFilter) return false;
      if (actionFilter !== 'all' && action !== actionFilter) return false;
      if (actorFilter !== 'all' && actorName !== actorFilter) return false;
      if (periodFilter !== 'all') {
        const ts = new Date(item.timestamp).getTime();
        if (periodFilter === 'today' && getDateKey(item.timestamp) !== todayIso) return false;
        if (periodFilter === '7d' && nowMs - ts > 7 * 86400000) return false;
        if (periodFilter === '30d' && nowMs - ts > 30 * 86400000) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        actorName.toLowerCase().includes(q) ||
        actorEmail.toLowerCase().includes(q) ||
        MODULE_META[module].label.toLowerCase().includes(q) ||
        ACTION_META[action].label.toLowerCase().includes(q)
      );
    });
  }, [actionFilter, actorFilter, enrichedActivities, moduleFilter, periodFilter, search, todayIso]);

  // Group by day for Timeline mode
  const groupedByDay = useMemo(() => {
    const groups: { dateKey: string; label: string; entries: typeof filtered }[] = [];
    const map = new Map<string, typeof filtered>();
    for (const entry of filtered) {
      const key = getDateKey(entry.item.timestamp);
      const bucket = map.get(key) ?? [];
      bucket.push(entry);
      map.set(key, bucket);
    }
    for (const [dateKey, entries] of map.entries()) {
      groups.push({
        dateKey,
        label: formatDayGroupLabel(dateKey, todayIso, preferences.language),
        entries,
      });
    }
    return groups;
  }, [filtered, preferences.language, todayIso]);

  const hasFilters =
    Boolean(search.trim()) ||
    moduleFilter !== 'all' ||
    actionFilter !== 'all' ||
    actorFilter !== 'all' ||
    periodFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setModuleFilter('all');
    setActionFilter('all');
    setActorFilter('all');
    setPeriodFilter('all');
  };

  const handleExportCsv = () => {
    downloadCsv(
      `journal-activite-${todayIso}.csv`,
      ['Date', 'Heure', 'Utilisateur', 'Rôle', 'Module', 'Action', 'Titre', 'Description', 'Statut'],
      filtered.map(({ item, module, action, actorName, actorRole }) => [
        getDateKey(item.timestamp),
        formatTime(item.timestamp),
        actorName,
        getRoleLabel(actorRole),
        MODULE_META[module].label,
        ACTION_META[action].label,
        item.title,
        item.description,
        item.read ? 'Lu' : 'Non lu',
      ])
    );
    addToast('Export CSV du journal d’activité téléchargé.');
  };

  const handleOpenDetail = (entry: ActivityItem) => {
    if (!entry.read) markActivityRead(entry.id);
    setSelectedActivity(entry);
  };

  const selectedMeta = selectedActivity
    ? {
        module: resolveActivityModule(selectedActivity),
        action: resolveActivityAction(selectedActivity),
        actorName: selectedActivity.actorName || currentUser.name,
        actorRole: selectedActivity.actorRole || currentUser.role,
        actorEmail: selectedActivity.actorEmail || currentUser.email,
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.activityTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.activitySubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {kpis.unread > 0 && (
            <button
              type="button"
              onClick={markAllActivitiesRead}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <CheckCheck className="h-4 w-4 text-indigo-500" />
              Tout marquer lu
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-slate-500" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={activities.length === 0}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-rose-200 bg-white px-3.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40 whitespace-nowrap"
          >
            <Trash2 className="h-4 w-4" />
            Vider
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Opérations enregistrées
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <History className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.total}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.unread} non lue{kpis.unread > 1 ? 's' : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Activité aujourd'hui
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.todayCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            opérations tracées ce jour
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Répartition des actions
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-3 font-display text-xl font-bold tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400">+{kpis.creates}</span>
            <span className="text-indigo-600 dark:text-indigo-400">~{kpis.updates}</span>
            <span className="text-rose-600 dark:text-rose-400">-{kpis.deletes}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            créations · modifs · suppressions
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Utilisateurs actifs
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.distinctActors}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            contributeur{kpis.distinctActors > 1 ? 's' : ''} identifié{kpis.distinctActors > 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[210px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher opération, utilisateur, module…"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Effacer"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as 'all' | ActivityModule)}
            aria-label="Filtrer par module"
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">Tous les modules</option>
            {(Object.keys(MODULE_META) as ActivityModule[]).map((mod) => (
              <option key={mod} value={mod}>
                {MODULE_META[mod].label}
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as 'all' | ActivityAction)}
            aria-label="Filtrer par action"
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">Toutes les actions</option>
            {(Object.keys(ACTION_META) as ActivityAction[]).map((act) => (
              <option key={act} value={act}>
                {ACTION_META[act].label}
              </option>
            ))}
          </select>

          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            aria-label="Filtrer par utilisateur"
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">Tous les utilisateurs</option>
            {actorOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
            aria-label="Filtrer par période"
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">Toutes les dates</option>
            <option value="today">Aujourd'hui</option>
            <option value="7d">7 derniers jours</option>
            <option value="30d">30 derniers jours</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
            >
              <X className="h-3.5 w-3.5" />
              Réinitialiser
            </button>
          )}
        </div>

        {/* View mode toggle */}
        <div className="inline-flex shrink-0 self-start rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800 lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === 'timeline'
                ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Chronologie
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === 'table'
                ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Tableau
          </button>
        </div>
      </div>

      {/* Main Content */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
          <History className="h-10 w-10 text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
            Aucune opération trouvée
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activities.length === 0
              ? 'Les prochaines actions effectuées par vos utilisateurs apparaîtront automatiquement ici.'
              : 'Ajustez vos filtres pour afficher d’autres événements.'}
          </p>
        </div>
      ) : viewMode === 'timeline' ? (
        <div className="space-y-6">
          {groupedByDay.map((group) => (
            <section key={group.dateKey} className="space-y-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {group.label}
                </h2>
                <span className="inline-flex min-w-[20px] items-center justify-center rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300 tabular-nums">
                  {group.entries.length}
                </span>
                <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
              </div>

              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                {group.entries.map(({ item, module, action, actorName, actorRole, actorEmail }) => {
                  const modMeta = MODULE_META[module];
                  const actMeta = ACTION_META[action];
                  const avatarSrc =
                    userAvatarMap.get(actorEmail.toLowerCase()) ??
                    userAvatarMap.get(actorName.toLowerCase());

                  return (
                    <div
                      key={item.id}
                      onClick={() => handleOpenDetail(item)}
                      className={`group flex cursor-pointer items-start gap-3.5 px-5 py-4 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                        item.read ? '' : 'bg-indigo-50/25 dark:bg-indigo-950/15'
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${getActionIconBg(
                          action
                        )}`}
                      >
                        <ActionIcon action={action} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {!item.read && (
                              <span className="h-2 w-2 rounded-full bg-indigo-500" />
                            )}
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {item.title}
                            </p>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${actMeta.badgeClass}`}
                            >
                              {actMeta.label}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-medium ${modMeta.badgeClass}`}
                            >
                              {modMeta.label}
                            </span>
                          </div>

                          <span className="font-mono text-xs text-slate-400 tabular-nums">
                            {formatTime(item.timestamp)} ·{' '}
                            {formatRelativeTime(item.timestamp, preferences.language)}
                          </span>
                        </div>

                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {item.description}
                        </p>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Avatar name={actorName} src={avatarSrc} size="xs" />
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {actorName}
                            </span>
                            <span
                              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                (ROLE_META[actorRole] ?? ROLE_META.employe).badgeClass
                              }`}
                            >
                              {getRoleLabel(actorRole)}
                            </span>
                          </div>

                          {modMeta.navSection !== 'activity' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveSection(modMeta.navSection);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 opacity-0 transition-opacity hover:text-indigo-700 group-hover:opacity-100 dark:text-indigo-400"
                            >
                              Ouvrir {modMeta.label}
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3">Date & Heure</th>
                  <th className="px-4 py-3">Utilisateur</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Opération</th>
                  <th className="px-4 py-3 text-right">Accès</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map(({ item, module, action, actorName, actorRole, actorEmail }) => {
                  const modMeta = MODULE_META[module];
                  const actMeta = ACTION_META[action];
                  const avatarSrc =
                    userAvatarMap.get(actorEmail.toLowerCase()) ??
                    userAvatarMap.get(actorName.toLowerCase());

                  return (
                    <tr
                      key={item.id}
                      onClick={() => handleOpenDetail(item)}
                      className={`cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                        item.read ? '' : 'bg-indigo-50/20 dark:bg-indigo-950/15'
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatDate(item.timestamp, preferences.language)}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {formatTime(item.timestamp)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Avatar name={actorName} src={avatarSrc} size="xs" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                              {actorName}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {getRoleShortLabel(actorRole)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${modMeta.badgeClass}`}
                        >
                          {modMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${actMeta.badgeClass}`}
                        >
                          {actMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-0.5 max-w-md truncate text-xs text-slate-500 dark:text-slate-400">
                          {item.description}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        {modMeta.navSection !== 'activity' && (
                          <button
                            type="button"
                            onClick={() => setActiveSection(modMeta.navSection)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                          >
                            Voir
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <AnimatePresence>
        {selectedActivity && selectedMeta && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Détail de l'opération"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedActivity(null)}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => setSelectedActivity(null)}
                aria-label="Fermer"
                className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex items-start gap-3 pr-6">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${getActionIconBg(
                    selectedMeta.action
                  )}`}
                >
                  <ActionIcon action={selectedMeta.action} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                        ACTION_META[selectedMeta.action].badgeClass
                      }`}
                    >
                      {ACTION_META[selectedMeta.action].label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-medium ${
                        MODULE_META[selectedMeta.module].badgeClass
                      }`}
                    >
                      {MODULE_META[selectedMeta.module].label}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-slate-100">
                    {selectedActivity.title}
                  </h3>
                </div>
              </div>

              <p className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                {selectedActivity.description}
              </p>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                  <dt className="text-slate-400">Auteur</dt>
                  <dd className="mt-1 flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                    <Avatar
                      name={selectedMeta.actorName}
                      src={
                        userAvatarMap.get(selectedMeta.actorEmail.toLowerCase()) ??
                        userAvatarMap.get(selectedMeta.actorName.toLowerCase())
                      }
                      size="xs"
                    />
                    <span className="truncate">{selectedMeta.actorName}</span>
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                  <dt className="text-slate-400">Rôle</dt>
                  <dd className="mt-1.5">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        (ROLE_META[selectedMeta.actorRole] ?? ROLE_META.employe).badgeClass
                      }`}
                    >
                      {getRoleLabel(selectedMeta.actorRole)}
                    </span>
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                  <dt className="text-slate-400">Horodatage</dt>
                  <dd className="mt-1 font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                    {formatDate(selectedActivity.timestamp, preferences.language)} ·{' '}
                    {formatTime(selectedActivity.timestamp)}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                  <dt className="text-slate-400">Identifiant</dt>
                  <dd className="mt-1 truncate font-mono text-slate-600 dark:text-slate-300">
                    {selectedActivity.id}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex items-center justify-end gap-2">
                {MODULE_META[selectedMeta.module].navSection !== 'activity' && (
                  <button
                    type="button"
                    onClick={() => {
                      const dest = MODULE_META[selectedMeta.module].navSection;
                      setSelectedActivity(null);
                      setActiveSection(dest);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Ouvrir {MODULE_META[selectedMeta.module].label}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedActivity(null)}
                  className="inline-flex h-9 items-center rounded-xl bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Fermer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Clear Confirmation Modal */}
      <ConfirmModal
        open={confirmClear}
        title="Vider le journal d'activité ?"
        description="Toutes les entrées d'historique actuellement enregistrées seront supprimées. Les nouvelles opérations continueront d'être tracées."
        confirmLabel="Vider le journal"
        cancelLabel="Annuler"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          clearActivities();
          setConfirmClear(false);
        }}
      />
    </div>
  );
}
