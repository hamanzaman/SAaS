import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit2,
  FolderKanban,
  LayoutGrid,
  List,
  Plus,
  Search,
  Tag,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { TaskModal } from '../components/tasks/TaskModal';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { TaskItem, TaskPriority, TaskStatus } from '../types';
import { downloadCsv, formatDate } from '../utils/format';
import { getTodayIso } from '../utils/paymentMath';

type ViewMode = 'kanban' | 'list';
type SortKey = 'manual' | 'dueDate' | 'priority' | 'updated';

const KANBAN_COLUMNS: {
  id: TaskStatus;
  label: string;
  dotClass: string;
  badgeClass: string;
  ringClass: string;
}[] = [
  {
    id: 'a_faire',
    label: 'À faire',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    ringClass: 'ring-slate-400/40 bg-slate-50/70 dark:bg-slate-900/60',
  },
  {
    id: 'en_cours',
    label: 'En cours',
    dotClass: 'bg-indigo-500',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
    ringClass: 'ring-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-950/25',
  },
  {
    id: 'en_revue',
    label: 'En revue',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
    ringClass: 'ring-amber-500/40 bg-amber-50/40 dark:bg-amber-950/25',
  },
  {
    id: 'termine',
    label: 'Terminé',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
    ringClass: 'ring-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/25',
  },
];

const COLUMN_ORDER: TaskStatus[] = ['a_faire', 'en_cours', 'en_revue', 'termine'];

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badge: string; weight: number }
> = {
  urgente: {
    label: 'Urgente',
    badge: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900/60',
    weight: 4,
  },
  haute: {
    label: 'Haute',
    badge: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60',
    weight: 3,
  },
  normale: {
    label: 'Normale',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900/60',
    weight: 2,
  },
  basse: {
    label: 'Basse',
    badge: 'bg-slate-100 text-slate-600 border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    weight: 1,
  },
};

function getDueState(task: TaskItem, todayIso: string): 'done' | 'overdue' | 'today' | 'upcoming' {
  if (task.status === 'termine') return 'done';
  if (!task.dueDate) return 'upcoming';
  if (task.dueDate < todayIso) return 'overdue';
  if (task.dueDate === todayIso) return 'today';
  return 'upcoming';
}

export function TasksPage() {
  const {
    tasks,
    staff,
    clients,
    projects,
    preferences,
    setActiveSection,
    updateTask,
    deleteTask,
    moveTask,
    toggleTaskChecklistItem,
    addTaskChecklistItem,
    deleteTaskChecklistItem,
    addToast,
  } = useApp();
  const t = useTranslations(preferences.language);

  const [viewMode, setViewMode] = useState<ViewMode>('kanban');
  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('manual');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [modalDefaultStatus, setModalDefaultStatus] = useState<TaskStatus>('a_faire');

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null);

  const todayIso = useMemo(() => getTodayIso(), []);

  const staffMap = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const selectedTask = useMemo(
    () => tasks.find((tk) => tk.id === selectedTaskId) ?? null,
    [selectedTaskId, tasks]
  );

  // KPI metrics
  const kpis = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((tk) => tk.status === 'termine').length;
    const active = total - completed;
    const inProgress = tasks.filter((tk) => tk.status === 'en_cours').length;
    const inReview = tasks.filter((tk) => tk.status === 'en_revue').length;
    const overdue = tasks.filter((tk) => getDueState(tk, todayIso) === 'overdue').length;
    const dueToday = tasks.filter((tk) => getDueState(tk, todayIso) === 'today').length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, active, inProgress, inReview, overdue, dueToday, completionRate };
  }, [tasks, todayIso]);

  // Filtered & sorted tasks
  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((tk) => {
      if (assigneeFilter === 'unassigned' && tk.assigneeId) return false;
      if (assigneeFilter !== 'all' && assigneeFilter !== 'unassigned' && tk.assigneeId !== assigneeFilter) {
        return false;
      }
      if (priorityFilter !== 'all' && tk.priority !== priorityFilter) return false;
      if (projectFilter === 'none' && tk.projectId) return false;
      if (projectFilter !== 'all' && projectFilter !== 'none' && tk.projectId !== projectFilter) {
        return false;
      }
      if (onlyOverdue && getDueState(tk, todayIso) !== 'overdue') return false;
      if (!q) return true;
      const assigneeName = tk.assigneeId ? staffMap.get(tk.assigneeId)?.fullName ?? '' : '';
      const clientName = tk.clientId ? clientMap.get(tk.clientId)?.companyName ?? '' : '';
      const projectName = tk.projectId ? projectMap.get(tk.projectId)?.name ?? '' : '';
      return (
        tk.code.toLowerCase().includes(q) ||
        tk.title.toLowerCase().includes(q) ||
        tk.description.toLowerCase().includes(q) ||
        assigneeName.toLowerCase().includes(q) ||
        clientName.toLowerCase().includes(q) ||
        projectName.toLowerCase().includes(q) ||
        tk.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'manual') {
      return viewMode === 'kanban'
        ? list
        : [...list].sort((a, b) => {
            const aDone = a.status === 'termine' ? 1 : 0;
            const bDone = b.status === 'termine' ? 1 : 0;
            if (aDone !== bDone) return aDone - bDone;
            return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
          });
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'priority') {
        return (
          PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight ||
          a.dueDate.localeCompare(b.dueDate)
        );
      }
      if (sortBy === 'updated') {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      const aDone = a.status === 'termine' ? 1 : 0;
      const bDone = b.status === 'termine' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
    });
  }, [
    assigneeFilter,
    clientMap,
    onlyOverdue,
    priorityFilter,
    projectFilter,
    projectMap,
    search,
    sortBy,
    staffMap,
    tasks,
    todayIso,
    viewMode,
  ]);

  const tasksByColumn = useMemo(() => {
    const grouped: Record<TaskStatus, TaskItem[]> = {
      a_faire: [],
      en_cours: [],
      en_revue: [],
      termine: [],
    };
    for (const tk of filteredTasks) {
      grouped[tk.status].push(tk);
    }
    return grouped;
  }, [filteredTasks]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    assigneeFilter !== 'all' ||
    priorityFilter !== 'all' ||
    projectFilter !== 'all' ||
    onlyOverdue;

  const resetFilters = () => {
    setSearch('');
    setAssigneeFilter('all');
    setPriorityFilter('all');
    setProjectFilter('all');
    setOnlyOverdue(false);
  };

  const openCreateModal = (defaultStatus: TaskStatus = 'a_faire') => {
    setEditingTask(null);
    setModalDefaultStatus(defaultStatus);
    setModalOpen(true);
  };

  const openEditModal = (task: TaskItem) => {
    setEditingTask(task);
    setModalDefaultStatus(task.status);
    setModalOpen(true);
  };

  const handleExportCsv = () => {
    const statusLabel: Record<TaskStatus, string> = {
      a_faire: 'À faire',
      en_cours: 'En cours',
      en_revue: 'En revue',
      termine: 'Terminé',
    };
    downloadCsv(
      `taches-expert-digital-${todayIso}.csv`,
      ['Code', 'Titre', 'Statut', 'Priorité', 'Employé assigné', 'Client', 'Projet', 'Échéance', 'Heures estimées', 'Checklist'],
      filteredTasks.map((tk) => {
        const assignee = tk.assigneeId ? staffMap.get(tk.assigneeId)?.fullName ?? '' : 'Non assignée';
        const client = tk.clientId ? clientMap.get(tk.clientId)?.companyName ?? '' : '';
        const project = tk.projectId ? projectMap.get(tk.projectId)?.name ?? '' : '';
        const doneCount = tk.checklist.filter((c) => c.done).length;
        return [
          tk.code,
          tk.title,
          statusLabel[tk.status],
          PRIORITY_META[tk.priority].label,
          assignee,
          client,
          project,
          tk.dueDate,
          tk.estimatedHours ?? '',
          tk.checklist.length > 0 ? `${doneCount}/${tk.checklist.length}` : '',
        ];
      })
    );
    addToast('Export CSV des tâches téléchargé.');
  };

  // Drag-and-drop handlers
  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    setDraggingId(taskId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverColumn(null);
    setDragOverTaskId(null);
  };

  const handleColumnDragOver = (e: React.DragEvent, colId: TaskStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== colId) setDragOverColumn(colId);
  };

  const handleColumnDrop = (e: React.DragEvent, colId: TaskStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggingId;
    if (taskId) {
      moveTask(taskId, colId, null);
    }
    handleDragEnd();
  };

  const handleCardDrop = (e: React.DragEvent, targetTask: TaskItem) => {
    e.preventDefault();
    e.stopPropagation();
    const taskId = e.dataTransfer.getData('text/plain') || draggingId;
    if (taskId && taskId !== targetTask.id) {
      if (sortBy !== 'manual') setSortBy('manual');
      moveTask(taskId, targetTask.status, targetTask.id);
    }
    handleDragEnd();
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !newSubtaskText.trim()) return;
    addTaskChecklistItem(selectedTask.id, newSubtaskText);
    setNewSubtaskText('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.tasksTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.tasksSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-slate-500" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('a_faire')}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Nouvelle tâche
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Tâches actives
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <CheckSquare className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.active}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            sur {kpis.total} tâche{kpis.total > 1 ? 's' : ''} au total
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              En cours / En revue
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.inProgress + kpis.inReview}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.inProgress} en cours · {kpis.inReview} en revue
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOnlyOverdue((prev) => !prev)}
          className={`rounded-2xl border p-5 text-left shadow-xs transition-colors ${
            onlyOverdue
              ? 'border-rose-400 bg-rose-50/70 dark:border-rose-700 dark:bg-rose-950/35'
              : 'border-slate-200/80 bg-white hover:border-rose-200 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-rose-900/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              En retard
            </span>
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                kpis.overdue > 0
                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                  : 'bg-slate-100 text-slate-400 dark:bg-slate-800'
              }`}
            >
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-3 font-display text-2xl font-bold tabular-nums ${
              kpis.overdue > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {kpis.overdue}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.dueToday > 0
              ? `${kpis.dueToday} à échéance aujourd'hui`
              : onlyOverdue
              ? 'Filtre actif — cliquer pour effacer'
              : 'Aucune échéance dépassée ce jour'}
          </p>
        </button>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Taux de complétion
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {kpis.completionRate}%
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${kpis.completionRate}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filters & View Switcher */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[210px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher tâche, code, tag, employé…"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            aria-label="Filtrer par employé"
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">Tous les employés</option>
            <option value="unassigned">Non assignées</option>
            {staff.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filtrer par priorité"
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">Toutes priorités</option>
            <option value="urgente">Urgente</option>
            <option value="haute">Haute</option>
            <option value="normale">Normale</option>
            <option value="basse">Basse</option>
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filtrer par projet"
            className="h-9 max-w-[200px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">Tous les projets</option>
            <option value="none">Sans projet</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Trier les tâches"
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="manual">Tri : Manuel</option>
            <option value="dueDate">Tri : Échéance</option>
            <option value="priority">Tri : Priorité</option>
            <option value="updated">Tri : Récemment modifiées</option>
          </select>

          {hasActiveFilters && (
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

        {/* View toggle */}
        <div className="inline-flex shrink-0 self-start rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800 lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === 'kanban'
                ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Kanban
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === 'list'
                ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Liste
          </button>
        </div>
      </div>

      {/* Kanban Board */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {KANBAN_COLUMNS.map((col) => {
            const colTasks = tasksByColumn[col.id];
            const isOver = dragOverColumn === col.id;
            const colIdx = COLUMN_ORDER.indexOf(col.id);

            return (
              <div
                key={col.id}
                onDragOver={(e) => handleColumnDragOver(e, col.id)}
                onDragLeave={() => {
                  if (dragOverColumn === col.id) setDragOverColumn(null);
                }}
                onDrop={(e) => handleColumnDrop(e, col.id)}
                className={`flex min-h-[420px] flex-col rounded-2xl border p-3 transition-all ${
                  isOver
                    ? `border-indigo-400 ring-2 ${col.ringClass}`
                    : 'border-slate-200/80 bg-slate-100/60 dark:border-slate-800 dark:bg-slate-900/50'
                }`}
              >
                {/* Column Header */}
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${col.dotClass}`} />
                    <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {col.label}
                    </h2>
                    <span
                      className={`inline-flex min-w-[22px] items-center justify-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${col.badgeClass}`}
                    >
                      {colTasks.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateModal(col.id)}
                    title={`Ajouter dans ${col.label}`}
                    aria-label={`Ajouter une tâche dans ${col.label}`}
                    className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {/* Cards */}
                <div className="flex flex-1 flex-col gap-2.5">
                  {colTasks.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/80 px-4 py-8 text-center dark:border-slate-700/80">
                      <p className="text-xs text-slate-400 dark:text-slate-500">
                        {isOver ? 'Déposer la tâche ici' : 'Aucune tâche'}
                      </p>
                      <button
                        type="button"
                        onClick={() => openCreateModal(col.id)}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Ajouter
                      </button>
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const assignee = task.assigneeId ? staffMap.get(task.assigneeId) : null;
                      const project = task.projectId ? projectMap.get(task.projectId) : null;
                      const client = task.clientId ? clientMap.get(task.clientId) : null;
                      const dueState = getDueState(task, todayIso);
                      const doneCount = task.checklist.filter((c) => c.done).length;
                      const totalCount = task.checklist.length;
                      const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
                      const isDragging = draggingId === task.id;
                      const isDragTarget = dragOverTaskId === task.id && draggingId !== task.id;

                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, task.id)}
                          onDragEnd={handleDragEnd}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (dragOverTaskId !== task.id) setDragOverTaskId(task.id);
                            if (dragOverColumn !== col.id) setDragOverColumn(col.id);
                          }}
                          onDrop={(e) => handleCardDrop(e, task)}
                          onClick={() => setSelectedTaskId(task.id)}
                          className={`group relative cursor-pointer rounded-xl border bg-white p-3.5 shadow-xs transition-all hover:border-indigo-300 hover:shadow-md dark:bg-slate-900 dark:hover:border-indigo-700/70 ${
                            isDragging
                              ? 'scale-[0.98] border-indigo-400 opacity-50'
                              : isDragTarget
                              ? 'border-t-2 border-t-indigo-500 border-slate-200 dark:border-slate-700'
                              : 'border-slate-200/90 dark:border-slate-800'
                          } ${
                            selectedTaskId === task.id
                              ? 'ring-2 ring-indigo-500/40'
                              : ''
                          }`}
                        >
                          {/* Top row: Code + Priority */}
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-medium text-slate-400">
                              {task.code}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${PRIORITY_META[task.priority].badge}`}
                            >
                              {PRIORITY_META[task.priority].label}
                            </span>
                          </div>

                          {/* Title */}
                          <h3
                            className={`mt-2 text-sm font-semibold leading-snug ${
                              task.status === 'termine'
                                ? 'text-slate-400 line-through dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {task.title}
                          </h3>

                          {/* Linked project / client */}
                          {(project || client) && (
                            <p className="mt-1.5 flex items-center gap-1.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {project ? (
                                <>
                                  <FolderKanban className="h-3 w-3 shrink-0 text-indigo-400" />
                                  <span className="truncate">{project.name}</span>
                                </>
                              ) : (
                                <>
                                  <Briefcase className="h-3 w-3 shrink-0 text-slate-400" />
                                  <span className="truncate">{client?.companyName}</span>
                                </>
                              )}
                            </p>
                          )}

                          {/* Checklist progress */}
                          {totalCount > 0 && (
                            <div className="mt-3">
                              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="inline-flex items-center gap-1">
                                  <CheckSquare className="h-3 w-3" />
                                  Sous-tâches
                                </span>
                                <span className="font-medium tabular-nums">
                                  {doneCount}/{totalCount}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    pct === 100 ? 'bg-emerald-500' : 'bg-indigo-500'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {/* Tags */}
                          {task.tags.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1">
                              {task.tags.slice(0, 2).map((tag) => (
                                <span
                                  key={tag}
                                  className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                >
                                  {tag}
                                </span>
                              ))}
                              {task.tags.length > 2 && (
                                <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                  +{task.tags.length - 2}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Footer: Due date + Hours + Assignee */}
                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                            <div className="flex items-center gap-2 text-[11px]">
                              <span
                                className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                                  dueState === 'overdue'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : dueState === 'today'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : dueState === 'done'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                <Calendar className="h-3 w-3" />
                                {dueState === 'today'
                                  ? "Aujourd'hui"
                                  : formatDate(task.dueDate, preferences.language)}
                              </span>
                              {task.estimatedHours !== undefined && (
                                <span className="inline-flex items-center gap-0.5 text-slate-400 tabular-nums">
                                  <Clock className="h-3 w-3" />
                                  {task.estimatedHours}h
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              {/* Quick move controls on hover / touch */}
                              <div
                                className="hidden items-center gap-0.5 group-hover:flex"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {colIdx > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => moveTask(task.id, COLUMN_ORDER[colIdx - 1])}
                                    title="Déplacer vers la colonne précédente"
                                    aria-label="Colonne précédente"
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                                  >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                {colIdx < COLUMN_ORDER.length - 1 && (
                                  <button
                                    type="button"
                                    onClick={() => moveTask(task.id, COLUMN_ORDER[colIdx + 1])}
                                    title="Déplacer vers la colonne suivante"
                                    aria-label="Colonne suivante"
                                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                                  >
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>

                              {assignee ? (
                                <div title={`${assignee.fullName} (${assignee.role})`}>
                                  <Avatar
                                    name={assignee.fullName}
                                    src={assignee.avatarUrl}
                                    size="xs"
                                  />
                                </div>
                              ) : (
                                <div
                                  title="Non assignée"
                                  className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 dark:border-slate-600"
                                >
                                  <UserX className="h-3 w-3" />
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List View */
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {filteredTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <CheckSquare className="h-10 w-10 text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                Aucune tâche trouvée
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Modifiez vos filtres ou créez une nouvelle tâche pour votre équipe.
              </p>
              <button
                type="button"
                onClick={() => openCreateModal('a_faire')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Nouvelle tâche
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                    <th className="w-10 px-4 py-3" />
                    <th className="px-4 py-3">Tâche</th>
                    <th className="px-4 py-3">Employé</th>
                    <th className="px-4 py-3">Priorité</th>
                    <th className="px-4 py-3">Statut</th>
                    <th className="px-4 py-3">Échéance</th>
                    <th className="px-4 py-3">Sous-tâches</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTasks.map((task) => {
                    const assignee = task.assigneeId ? staffMap.get(task.assigneeId) : null;
                    const project = task.projectId ? projectMap.get(task.projectId) : null;
                    const client = task.clientId ? clientMap.get(task.clientId) : null;
                    const dueState = getDueState(task, todayIso);
                    const doneCount = task.checklist.filter((c) => c.done).length;
                    const isDone = task.status === 'termine';

                    return (
                      <tr
                        key={task.id}
                        onClick={() => setSelectedTaskId(task.id)}
                        className="cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() =>
                              moveTask(task.id, isDone ? 'en_cours' : 'termine')
                            }
                            aria-label={isDone ? 'Rouvrir la tâche' : 'Marquer terminée'}
                            className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                              isDone
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white hover:border-indigo-500 dark:border-slate-600 dark:bg-slate-900'
                            }`}
                          >
                            {isDone && <Check className="h-3.5 w-3.5" />}
                          </button>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-400">
                              {task.code}
                            </span>
                          </div>
                          <p
                            className={`font-medium ${
                              isDone
                                ? 'text-slate-400 line-through'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {task.title}
                          </p>
                          {(project || client) && (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {project?.name}
                              {project && client ? ' · ' : ''}
                              {client?.companyName}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          {assignee ? (
                            <div className="flex items-center gap-2">
                              <Avatar
                                name={assignee.fullName}
                                src={assignee.avatarUrl}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                                  {assignee.fullName}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs italic text-slate-400">Non assignée</span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${PRIORITY_META[task.priority].badge}`}
                          >
                            {PRIORITY_META[task.priority].label}
                          </span>
                        </td>

                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <select
                            value={task.status}
                            onChange={(e) => moveTask(task.id, e.target.value as TaskStatus)}
                            aria-label={`Statut de ${task.title}`}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <option value="a_faire">À faire</option>
                            <option value="en_cours">En cours</option>
                            <option value="en_revue">En revue</option>
                            <option value="termine">Terminé</option>
                          </select>
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums ${
                              dueState === 'overdue'
                                ? 'text-rose-600 dark:text-rose-400'
                                : dueState === 'today'
                                ? 'text-amber-600 dark:text-amber-400'
                                : dueState === 'done'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {dueState === 'today'
                              ? "Aujourd'hui"
                              : formatDate(task.dueDate, preferences.language)}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          {task.checklist.length > 0 ? (
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                              {doneCount}/{task.checklist.length}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(task)}
                              aria-label="Modifier"
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(task)}
                              aria-label="Supprimer"
                              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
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
          )}
        </div>
      )}

      {/* Slide-over Detail Drawer */}
      <AnimatePresence>
        {selectedTask && (
          <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setSelectedTaskId(null)}
              className="absolute inset-0 bg-slate-950/35 backdrop-blur-[1px]"
            />

            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            >
              {/* Drawer Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    {selectedTask.code}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${PRIORITY_META[selectedTask.priority].badge}`}
                  >
                    {PRIORITY_META[selectedTask.priority].label}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedTask)}
                    aria-label="Modifier la tâche"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedTask)}
                    aria-label="Supprimer la tâche"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(null)}
                    aria-label="Fermer le panneau"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
                <div>
                  <h2 className="text-lg font-bold leading-snug text-slate-900 dark:text-slate-100">
                    {selectedTask.title}
                  </h2>
                  {selectedTask.description ? (
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {selectedTask.description}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs italic text-slate-400">
                      Aucune description renseignée.
                    </p>
                  )}
                </div>

                {/* Live Quick Controls */}
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/30">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Statut Kanban
                    </label>
                    <select
                      value={selectedTask.status}
                      onChange={(e) => moveTask(selectedTask.id, e.target.value as TaskStatus)}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="a_faire">À faire</option>
                      <option value="en_cours">En cours</option>
                      <option value="en_revue">En revue</option>
                      <option value="termine">Terminé</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Priorité
                    </label>
                    <select
                      value={selectedTask.priority}
                      onChange={(e) =>
                        updateTask(selectedTask.id, { priority: e.target.value as TaskPriority })
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="basse">Basse</option>
                      <option value="normale">Normale</option>
                      <option value="haute">Haute</option>
                      <option value="urgente">Urgente</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Attribuée à
                    </label>
                    <select
                      value={selectedTask.assigneeId ?? ''}
                      onChange={(e) =>
                        updateTask(selectedTask.id, { assigneeId: e.target.value || undefined })
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="">Non assignée</option>
                      {staff.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Échéance
                    </label>
                    <input
                      type="date"
                      value={selectedTask.dueDate}
                      onChange={(e) =>
                        updateTask(selectedTask.id, { dueDate: e.target.value })
                      }
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* Linked Metadata */}
                <div className="space-y-2">
                  {selectedTask.projectId && projectMap.get(selectedTask.projectId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTaskId(null);
                        setActiveSection('projects');
                      }}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left text-xs transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-800 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/30"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                        <FolderKanban className="h-4 w-4 text-indigo-500" />
                        {projectMap.get(selectedTask.projectId)?.name}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                  )}

                  {selectedTask.clientId && clientMap.get(selectedTask.clientId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTaskId(null);
                        setActiveSection('clients');
                      }}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left text-xs transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-800 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/30"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                        <Briefcase className="h-4 w-4 text-sky-500" />
                        {clientMap.get(selectedTask.clientId)?.companyName}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                  )}

                  {selectedTask.estimatedHours !== undefined && (
                    <div className="flex items-center gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        Charge estimée :{' '}
                        <strong className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                          {selectedTask.estimatedHours} h
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* Tags */}
                {selectedTask.tags.length > 0 && (
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <Tag className="h-3.5 w-3.5" />
                      Étiquettes
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedTask.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Interactive Checklist */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <CheckSquare className="h-3.5 w-3.5 text-indigo-500" />
                      Checklist des sous-tâches
                    </p>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {selectedTask.checklist.filter((c) => c.done).length}/
                      {selectedTask.checklist.length}
                    </span>
                  </div>

                  {selectedTask.checklist.length > 0 && (
                    <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{
                          width: `${Math.round(
                            (selectedTask.checklist.filter((c) => c.done).length /
                              selectedTask.checklist.length) *
                              100
                          )}%`,
                        }}
                      />
                    </div>
                  )}

                  <ul className="space-y-1.5">
                    {selectedTask.checklist.map((item) => (
                      <li
                        key={item.id}
                        className="group flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <button
                          type="button"
                          onClick={() => toggleTaskChecklistItem(selectedTask.id, item.id)}
                          aria-label={item.done ? 'Marquer à faire' : 'Marquer terminée'}
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                            item.done
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                          }`}
                        >
                          {item.done && <Check className="h-3 w-3" />}
                        </button>
                        <span
                          className={`flex-1 text-sm ${
                            item.done
                              ? 'text-slate-400 line-through'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {item.text}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteTaskChecklistItem(selectedTask.id, item.id)}
                          aria-label="Supprimer la sous-tâche"
                          className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>

                  <form onSubmit={handleAddSubtask} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newSubtaskText}
                      onChange={(e) => setNewSubtaskText(e.target.value)}
                      placeholder="Ajouter une sous-tâche…"
                      className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center justify-center rounded-xl bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="flex shrink-0 items-center justify-between border-t border-slate-100 px-5 py-3.5 dark:border-slate-800">
                <span className="text-[11px] text-slate-400">
                  Maj le {formatDate(selectedTask.updatedAt, preferences.language)}
                </span>
                <button
                  type="button"
                  onClick={() => openEditModal(selectedTask)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  Modifier
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Create / Edit Modal */}
      <TaskModal
        open={modalOpen}
        editingTask={editingTask}
        defaultStatus={modalDefaultStatus}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
      />

      {/* Delete Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Supprimer cette tâche ?"
        description={
          deleteTarget
            ? `La tâche « ${deleteTarget.title} » (${deleteTarget.code}) sera définitivement supprimée.`
            : ''
        }
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            if (selectedTaskId === deleteTarget.id) setSelectedTaskId(null);
            deleteTask(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
