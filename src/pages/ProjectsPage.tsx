import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  FolderKanban,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  ProjectModal,
} from '../components/projects/ProjectModal';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { Project, ProjectPriority, ProjectStatus } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

type ViewMode = 'grid' | 'table';
type SortKey = 'dueDate' | 'progress' | 'budget';

const STATUS_BADGE_CLASSES: Record<ProjectStatus, string> = {
  planifie: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  en_cours: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  en_revue: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  termine: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  en_pause: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
};

const PROGRESS_BAR_CLASSES: Record<ProjectStatus, string> = {
  planifie: 'bg-slate-400',
  en_cours: 'bg-indigo-600',
  en_revue: 'bg-violet-600',
  termine: 'bg-emerald-500',
  en_pause: 'bg-amber-500',
};

const PRIORITY_BADGE_CLASSES: Record<ProjectPriority, string> = {
  basse: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  normale: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  haute: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
};

export function ProjectsPage() {
  const {
    projects,
    clients,
    staff,
    packs,
    preferences,
    deleteProject,
    updateProjectStatus,
    toggleProjectTask,
    addProjectTask,
    deleteProjectTask,
  } = useApp();
  const t = useTranslations(preferences.language);
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [clientFilter, setClientFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ProjectPriority>('all');
  const [sortKey, setSortKey] = useState<SortKey>('dueDate');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [detailProjectId, setDetailProjectId] = useState<string | null>(null);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskAssignee, setQuickTaskAssignee] = useState('');

  const detailProject = useMemo(
    () => projects.find((p) => p.id === detailProjectId) ?? null,
    [detailProjectId, projects]
  );

  const staffMap = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const packMap = useMemo(() => new Map(packs.map((p) => [p.id, p])), [packs]);

  const kpis = useMemo(() => {
    const active = projects.filter((p) => p.status === 'en_cours' || p.status === 'en_revue');
    const totalBudget = projects.reduce((s, p) => s + p.budget, 0);
    const totalSpent = projects.reduce((s, p) => s + p.spent, 0);
    const avgProgress =
      projects.length > 0
        ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length)
        : 0;
    const overdueCount = projects.filter(
      (p) => p.status !== 'termine' && p.dueDate < todayIso
    ).length;
    const budgetRatio = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
    return { activeCount: active.length, totalBudget, totalSpent, avgProgress, overdueCount, budgetRatio };
  }, [projects, todayIso]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (clientFilter && p.clientId !== clientFilter) return false;
        if (priorityFilter !== 'all' && p.priority !== priorityFilter) return false;
        if (q) {
          const hay = [p.code, p.name, p.clientName, p.description].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === 'progress') return b.progress - a.progress;
        if (sortKey === 'budget') return b.budget - a.budget;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [clientFilter, priorityFilter, projects, searchQuery, sortKey, statusFilter]);

  const openCreateModal = () => {
    setEditingProject(null);
    setModalOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditingProject(project);
    setModalOpen(true);
  };

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailProject || !quickTaskTitle.trim()) return;
    addProjectTask(detailProject.id, quickTaskTitle, quickTaskAssignee || undefined);
    setQuickTaskTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-[28px]">
            {t.projectsTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.projectsSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Vue cartes"
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                viewMode === 'grid'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Cartes</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Vue tableau"
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Tableau</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Nouveau projet</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <FolderKanban className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Projets actifs</p>
            <div className="mt-0.5 flex items-baseline gap-2">
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                <AnimatedCounter value={kpis.activeCount} />
              </p>
              <span className="text-xs text-slate-400 tabular-nums">sur {projects.length}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Budget total engagé</p>
            <p className="mt-0.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter
                value={kpis.totalBudget}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              kpis.budgetRatio > 95
                ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                : 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400'
            }`}
          >
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Consommation budget</p>
            <div className="mt-0.5 flex items-baseline gap-2">
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {kpis.budgetRatio}%
              </p>
              <span className="text-xs text-slate-400 tabular-nums">
                {formatCurrency(kpis.totalSpent, preferences.currency)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              kpis.overdueCount > 0
                ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                : 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400'
            }`}
          >
            {kpis.overdueCount > 0 ? (
              <AlertCircle className="h-5 w-5" />
            ) : (
              <CheckCircle2 className="h-5 w-5" />
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Avancement moyen</p>
            <div className="mt-0.5 flex items-baseline gap-2">
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {kpis.avgProgress}%
              </p>
              {kpis.overdueCount > 0 && (
                <span className="text-xs font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                  {kpis.overdueCount} en retard
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par nom, code ou client…"
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/70"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
            aria-label="Filtrer par statut"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="all">Tous les statuts</option>
            {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((k) => (
              <option key={k} value={k}>
                {PROJECT_STATUS_LABELS[k]}
              </option>
            ))}
          </select>

          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            aria-label="Filtrer par client"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">Tous les clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | ProjectPriority)}
            aria-label="Filtrer par priorité"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="all">Toutes priorités</option>
            {(Object.keys(PROJECT_PRIORITY_LABELS) as ProjectPriority[]).map((k) => (
              <option key={k} value={k}>
                {PROJECT_PRIORITY_LABELS[k]}
              </option>
            ))}
          </select>

          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            aria-label="Trier par"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="dueDate">Échéance</option>
            <option value="progress">Avancement</option>
            <option value="budget">Budget</option>
          </select>
        </div>
      </div>

      {/* Empty State */}
      {filteredProjects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <FolderKanban className="h-10 w-10 text-indigo-400" />
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            Aucun projet trouvé
          </h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            Ajustez vos filtres ou créez un nouveau projet client avec budget et jalons.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Nouveau projet</span>
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((project) => {
            const isOverdue = project.status !== 'termine' && project.dueDate < todayIso;
            const isOverBudget = project.budget > 0 && project.spent > project.budget;
            const budgetPct =
              project.budget > 0 ? Math.min(100, Math.round((project.spent / project.budget) * 100)) : 0;
            const doneTasks = project.tasks.filter((tk) => tk.done).length;
            const pack = project.packId ? packMap.get(project.packId) : undefined;

            return (
              <div
                key={project.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                      {project.code}
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${PRIORITY_BADGE_CLASSES[project.priority]}`}
                      >
                        {PROJECT_PRIORITY_LABELS[project.priority]}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE_CLASSES[project.status]}`}
                      >
                        {PROJECT_STATUS_LABELS[project.status]}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDetailProjectId(project.id)}
                    className="mt-2.5 block w-full text-left"
                  >
                    <h3 className="line-clamp-1 font-display text-base font-bold text-slate-900 transition-colors hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400">
                      {project.name}
                    </h3>
                  </button>

                  <p className="mt-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {project.clientName}
                    {pack ? ` · ${pack.shortName}` : ''}
                  </p>

                  {project.description && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {project.description}
                    </p>
                  )}

                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600 dark:text-slate-400">
                        Avancement
                        {project.tasks.length > 0 ? ` (${doneTasks}/${project.tasks.length} jalons)` : ''}
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                        {project.progress}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${PROGRESS_BAR_CLASSES[project.status]}`}
                        style={{ width: `${project.progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Budget Bar */}
                  <div className="mt-3.5 rounded-xl bg-slate-50/80 p-3 dark:bg-slate-800/50">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Budget / Engagé</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          isOverBudget
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatCurrency(project.spent, preferences.currency)} /{' '}
                        {formatCurrency(project.budget, preferences.currency)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full ${isOverBudget ? 'bg-rose-500' : 'bg-emerald-500'}`}
                        style={{ width: `${budgetPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="flex -space-x-2">
                      {project.teamIds.slice(0, 3).map((sid) => {
                        const member = staffMap.get(sid);
                        if (!member) return null;
                        return (
                          <div
                            key={sid}
                            title={member.fullName}
                            className="rounded-full ring-2 ring-white dark:ring-slate-900"
                          >
                            <Avatar name={member.fullName} src={member.avatarUrl} size="xs" />
                          </div>
                        );
                      })}
                      {project.teamIds.length > 3 && (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700 ring-2 ring-white dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-900">
                          +{project.teamIds.length - 3}
                        </span>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] tabular-nums ${
                        isOverdue
                          ? 'font-semibold text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Calendar className="h-3 w-3" />
                      {formatDate(project.dueDate, 'fr')}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(project)}
                      title="Modifier"
                      aria-label="Modifier"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(project)}
                      title="Supprimer"
                      aria-label="Supprimer"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3">Projet</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Échéance</th>
                  <th className="px-4 py-3 text-right">Budget / Engagé</th>
                  <th className="px-4 py-3">Avancement</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProjects.map((project) => {
                  const isOverdue = project.status !== 'termine' && project.dueDate < todayIso;
                  const isOverBudget = project.budget > 0 && project.spent > project.budget;
                  return (
                    <tr
                      key={project.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setDetailProjectId(project.id)}
                          className="text-left"
                        >
                          <p className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400">
                            {project.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {project.code}
                          </p>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        {project.clientName}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        <span
                          className={
                            isOverdue
                              ? 'font-semibold text-rose-600 dark:text-rose-400'
                              : 'text-slate-600 dark:text-slate-400'
                          }
                        >
                          {formatDate(project.dueDate, 'fr')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            isOverBudget
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {formatCurrency(project.spent, preferences.currency)}
                        </span>
                        <span className="text-slate-400">
                          {' '}
                          / {formatCurrency(project.budget, preferences.currency)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex w-32 items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className={`h-full rounded-full ${PROGRESS_BAR_CLASSES[project.status]}`}
                              style={{ width: `${project.progress}%` }}
                            />
                          </div>
                          <span className="w-8 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                            {project.progress}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={project.status}
                          onChange={(e) =>
                            updateProjectStatus(project.id, e.target.value as ProjectStatus)
                          }
                          aria-label={`Statut de ${project.name}`}
                          className={`rounded-lg px-2 py-1 text-xs font-semibold focus:outline-none ${STATUS_BADGE_CLASSES[project.status]}`}
                        >
                          {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((k) => (
                            <option key={k} value={k}>
                              {PROJECT_STATUS_LABELS[k]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(project)}
                            title="Modifier"
                            aria-label="Modifier"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(project)}
                            title="Supprimer"
                            aria-label="Supprimer"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-over Project Detail & Tasks Drawer */}
      <AnimatePresence>
        {detailProject && (
          <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDetailProjectId(null)}
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-5 dark:border-slate-800">
                <div className="min-w-0">
                  <span className="font-mono text-xs font-semibold text-slate-400">
                    {detailProject.code}
                  </span>
                  <h2 className="mt-0.5 truncate font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    {detailProject.name}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {detailProject.clientName}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      openEditModal(detailProject);
                      setDetailProjectId(null);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Modifier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailProjectId(null)}
                    aria-label="Fermer"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {detailProject.description && (
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {detailProject.description}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                    <p className="text-slate-400">Période</p>
                    <p className="mt-1 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatDate(detailProject.startDate, 'fr')} → {formatDate(detailProject.dueDate, 'fr')}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                    <p className="text-slate-400">Budget restant</p>
                    <p
                      className={`mt-1 font-mono font-bold tabular-nums ${
                        detailProject.budget - detailProject.spent < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatCurrency(detailProject.budget - detailProject.spent, preferences.currency)}
                    </p>
                  </div>
                </div>

                {/* Live Status & Progress */}
                <div className="space-y-3 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Statut du projet
                    </span>
                    <select
                      value={detailProject.status}
                      onChange={(e) =>
                        updateProjectStatus(detailProject.id, e.target.value as ProjectStatus)
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold focus:outline-none ${STATUS_BADGE_CLASSES[detailProject.status]}`}
                    >
                      {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((k) => (
                        <option key={k} value={k}>
                          {PROJECT_STATUS_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-slate-500">Progression globale</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                        {detailProject.progress}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${PROGRESS_BAR_CLASSES[detailProject.status]}`}
                        style={{ width: `${detailProject.progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Interactive Checklist */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Suivi des jalons ({detailProject.tasks.filter((tk) => tk.done).length}/
                    {detailProject.tasks.length})
                  </h3>

                  <form onSubmit={handleQuickAddTask} className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={quickTaskTitle}
                      onChange={(e) => setQuickTaskTitle(e.target.value)}
                      placeholder="Nouvelle tâche…"
                      className="h-9 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <select
                      value={quickTaskAssignee}
                      onChange={(e) => setQuickTaskAssignee(e.target.value)}
                      aria-label="Assigner à"
                      className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <option value="">Assigné</option>
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName.split(' ')[0]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center justify-center rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </form>

                  <div className="space-y-2">
                    {detailProject.tasks.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-700">
                        Ajoutez un jalon pour suivre l’avancement automatiquement.
                      </p>
                    ) : (
                      detailProject.tasks.map((task) => {
                        const assignee = task.assigneeId ? staffMap.get(task.assigneeId) : undefined;
                        return (
                          <div
                            key={task.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                          >
                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={task.done}
                                onChange={() => toggleProjectTask(detailProject.id, task.id)}
                                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-medium ${
                                    task.done
                                      ? 'text-slate-400 line-through'
                                      : 'text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  {task.title}
                                </p>
                                {(assignee || task.dueDate) && (
                                  <p className="text-[11px] text-slate-400">
                                    {[assignee?.fullName, task.dueDate ? formatDate(task.dueDate, 'fr') : '']
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                              </div>
                            </label>
                            <button
                              type="button"
                              onClick={() => deleteProjectTask(detailProject.id, task.id)}
                              aria-label="Supprimer la tâche"
                              className="rounded-md p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Create / Edit Modal */}
      <ProjectModal
        open={modalOpen}
        editingProject={editingProject}
        onClose={() => {
          setModalOpen(false);
          setEditingProject(null);
        }}
      />

      {/* Delete Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Supprimer ce projet ?"
        description={
          deleteTarget
            ? `Le projet « ${deleteTarget.name} » (${deleteTarget.code}) et tous ses jalons seront définitivement supprimés.`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) {
            deleteProject(deleteTarget.id);
            if (detailProjectId === deleteTarget.id) setDetailProjectId(null);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
