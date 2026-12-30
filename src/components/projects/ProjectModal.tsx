import { AnimatePresence, motion } from 'framer-motion';
import { FolderKanban, Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Project, ProjectPriority, ProjectStatus, ProjectTask } from '../../types';
import { generateId } from '../../utils/format';

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planifie: 'Planifié',
  en_cours: 'En cours',
  en_revue: 'En revue',
  termine: 'Terminé',
  en_pause: 'En pause',
};

export const PROJECT_PRIORITY_LABELS: Record<ProjectPriority, string> = {
  basse: 'Basse',
  normale: 'Normale',
  haute: 'Haute',
};

export function getNextProjectCode(existingCodes: string[]): string {
  const year = new Date().getFullYear();
  let maxNum = 0;
  for (const code of existingCodes) {
    const m = code.match(/PRJ-(\d{4})-(\d+)/);
    if (m && Number(m[1]) === year) {
      maxNum = Math.max(maxNum, Number(m[2]));
    }
  }
  return `PRJ-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

interface ProjectModalProps {
  open: boolean;
  editingProject?: Project | null;
  onClose: () => void;
}

export function ProjectModal({ open, editingProject = null, onClose }: ProjectModalProps) {
  const { projects, clients, packs, staff, addProject, updateProject, addToast } = useApp();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [clientId, setClientId] = useState('');
  const [packId, setPackId] = useState('');
  const [managerId, setManagerId] = useState('');
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [budget, setBudget] = useState('');
  const [spent, setSpent] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('en_cours');
  const [priority, setPriority] = useState<ProjectPriority>('normale');
  const [progress, setProgress] = useState(0);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingProject) {
      setCode(editingProject.code);
      setName(editingProject.name);
      setDescription(editingProject.description);
      setClientId(editingProject.clientId ?? '');
      setPackId(editingProject.packId ?? '');
      setManagerId(editingProject.managerId ?? '');
      setTeamIds(editingProject.teamIds);
      setStartDate(editingProject.startDate);
      setDueDate(editingProject.dueDate);
      setBudget(String(editingProject.budget));
      setSpent(String(editingProject.spent));
      setStatus(editingProject.status);
      setPriority(editingProject.priority);
      setProgress(editingProject.progress);
      setTasks(editingProject.tasks);
      setNewTaskTitle('');
      return;
    }

    const today = new Date();
    const due = new Date(today.getTime() + 45 * 86400000);
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    setCode(getNextProjectCode(projects.map((p) => p.code)));
    setName('');
    setDescription('');
    setClientId(clients[0]?.id ?? '');
    setPackId(packs[0]?.id ?? '');
    setManagerId(staff.find((s) => s.status === 'actif')?.id ?? '');
    setTeamIds([]);
    setStartDate(iso(today));
    setDueDate(iso(due));
    setBudget('');
    setSpent('0');
    setStatus('planifie');
    setPriority('normale');
    setProgress(0);
    setTasks([]);
    setNewTaskTitle('');
  }, [clients, editingProject, open, packs, projects, staff]);

  const toggleTeamMember = (id: string) => {
    setTeamIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleAddTask = () => {
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    setTasks((prev) => [...prev, { id: generateId('tsk'), title: trimmed, done: false }]);
    setNewTaskTitle('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      addToast('Veuillez renseigner le nom du projet.', 'error');
      return;
    }
    if (!startDate || !dueDate) {
      addToast('Veuillez définir les dates de début et d’échéance.', 'error');
      return;
    }
    if (dueDate < startDate) {
      addToast('La date d’échéance doit être postérieure à la date de début.', 'error');
      return;
    }

    const client = clients.find((c) => c.id === clientId);
    const numericBudget = Math.max(0, Number(budget) || 0);
    const numericSpent = Math.max(0, Number(spent) || 0);
    const finalTeam = managerId && !teamIds.includes(managerId) ? [managerId, ...teamIds] : teamIds;

    const payload = {
      code: code.trim() || getNextProjectCode(projects.map((p) => p.code)),
      name: trimmedName,
      description: description.trim(),
      clientId: client?.id,
      clientName: client?.companyName ?? 'Interne Expert Digital',
      packId: packId || undefined,
      managerId: managerId || undefined,
      teamIds: finalTeam,
      startDate,
      dueDate,
      budget: numericBudget,
      spent: numericSpent,
      status,
      priority,
      progress: tasks.length > 0 ? Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100) : progress,
      tasks,
    };

    if (editingProject) {
      updateProject(editingProject.id, payload);
    } else {
      addProject(payload);
    }
    onClose();
  };

  const computedTaskProgress =
    tasks.length > 0 ? Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100) : progress;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 my-auto flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <FolderKanban className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {editingProject ? `Modifier ${editingProject.code}` : 'Nouveau projet'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Associez un client, un budget, une équipe et vos jalons d’avancement.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Code projet
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Nom du projet *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex : Refonte site vitrine & SEO"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Description / objectifs
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Périmètre, livrables attendus, KPIs cibles…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Client associé
                  </label>
                  <select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Projet interne</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Pack associé
                  </label>
                  <select
                    value={packId}
                    onChange={(e) => setPackId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Aucun pack spécifique</option>
                    {packs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortName || p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Date de début *
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Échéance *
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Budget total
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="10000"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Coût engagé
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={spent}
                    onChange={(e) => setSpent(e.target.value)}
                    placeholder="0"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Statut
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((key) => (
                      <option key={key} value={key}>
                        {PROJECT_STATUS_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Priorité
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ProjectPriority)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {(Object.keys(PROJECT_PRIORITY_LABELS) as ProjectPriority[]).map((key) => (
                      <option key={key} value={key}>
                        {PROJECT_PRIORITY_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Manager & Team */}
              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Chef de projet
                  </label>
                  <select
                    value={managerId}
                    onChange={(e) => setManagerId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Non assigné</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} — {s.role}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                    Équipe mobilisée
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {staff.map((member) => {
                      const active = teamIds.includes(member.id) || managerId === member.id;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => toggleTeamMember(member.id)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-indigo-600 text-white'
                              : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {member.fullName.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Tasks / Milestones Checklist */}
              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Jalons & tâches ({tasks.filter((t) => t.done).length}/{tasks.length})
                  </p>
                  <span className="font-mono text-xs font-bold text-indigo-600 tabular-nums dark:text-indigo-400">
                    Avancement : {computedTaskProgress}%
                  </span>
                </div>

                {tasks.length === 0 && (
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">
                      Avancement manuel (aucune tâche ajoutée) : {progress}%
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={progress}
                      onChange={(e) => setProgress(Number(e.target.value))}
                      className="w-full accent-indigo-600"
                    />
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTask();
                      }
                    }}
                    placeholder="Ajouter un jalon ou une tâche…"
                    className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleAddTask}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Ajouter</span>
                  </button>
                </div>

                {tasks.length > 0 && (
                  <div className="max-h-40 space-y-1.5 overflow-y-auto">
                    {tasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={task.done}
                            onChange={() =>
                              setTasks((prev) =>
                                prev.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t))
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span
                            className={`truncate ${
                              task.done
                                ? 'text-slate-400 line-through'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {task.title}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setTasks((prev) => prev.filter((t) => t.id !== task.id))}
                          aria-label="Retirer la tâche"
                          className="rounded p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
                >
                  <Save className="h-4 w-4" />
                  <span>{editingProject ? 'Mettre à jour' : 'Créer le projet'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
