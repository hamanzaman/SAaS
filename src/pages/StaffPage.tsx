import { Download, Pencil, RotateCcw, Save, Search, Trash2, Upload, Users } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { DataExchangeModal } from '../components/data/DataExchangeModal';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import { STAFF_ROLES } from '../data/seedData';
import type { StaffMember, StaffRole, StaffStatus } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

interface StaffFormState {
  fullName: string;
  email: string;
  phone: string;
  role: StaffRole;
  hireDate: string;
  salary: string;
  status: StaffStatus;
}

const EMPTY_FORM: StaffFormState = {
  fullName: '',
  email: '',
  phone: '',
  role: 'Community Manager',
  hireDate: new Date().toISOString().slice(0, 10),
  salary: '',
  status: 'actif',
};

export function StaffPage() {
  const { staff, addStaff, updateStaff, deleteStaff, preferences, addToast } = useApp();
  const t = useTranslations(preferences.language);
  const formRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState<StaffFormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingAvatar, setEditingAvatar] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [pendingDelete, setPendingDelete] = useState<StaffMember | null>(null);
  const [exchangeTab, setExchangeTab] = useState<'import' | 'export' | null>(null);

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return staff.filter((member) => {
      const matchesQuery =
        !q ||
        member.fullName.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        member.role.toLowerCase().includes(q) ||
        member.phone.toLowerCase().includes(q);
      const matchesRole = roleFilter === 'all' || member.role === roleFilter;
      const matchesStatus = statusFilter === 'all' || member.status === statusFilter;
      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [roleFilter, searchQuery, staff, statusFilter]);

  const activeCount = useMemo(() => staff.filter((s) => s.status === 'actif').length, [staff]);
  const totalPayroll = useMemo(
    () => staff.filter((s) => s.status === 'actif').reduce((sum, s) => sum + s.salary, 0),
    [staff]
  );

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setEditingAvatar(undefined);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const salaryNum = Number(form.salary);
    if (!form.fullName.trim() || !form.email.trim()) {
      addToast('Veuillez renseigner le nom complet et l\'email.', 'error');
      return;
    }
    if (!Number.isFinite(salaryNum) || salaryNum <= 0) {
      addToast('Veuillez saisir un salaire mensuel valide.', 'error');
      return;
    }

    const payload = {
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || '—',
      role: form.role,
      hireDate: form.hireDate,
      salary: salaryNum,
      status: form.status,
      avatarUrl: editingAvatar,
    };

    if (editingId) {
      updateStaff(editingId, payload);
    } else {
      addStaff(payload);
    }
    resetForm();
  };

  const handleEdit = (member: StaffMember) => {
    setEditingId(member.id);
    setEditingAvatar(member.avatarUrl);
    setForm({
      fullName: member.fullName,
      email: member.email,
      phone: member.phone === '—' ? '' : member.phone,
      role: member.role,
      hireDate: member.hireDate,
      salary: String(member.salary),
      status: member.status,
    });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.staffTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.staffSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            <span>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">{activeCount}</strong> actifs
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Masse salariale :{' '}
              <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {formatCurrency(totalPayroll, preferences.currency)}
              </strong>
              /mois
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExchangeTab('import')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Importer</span>
            </button>
            <button
              type="button"
              onClick={() => setExchangeTab('export')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exporter</span>
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Staff Form */}
      <div
        ref={formRef}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-5 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {editingId ? 'Modifier le collaborateur' : 'Ajouter un collaborateur'}
          </h2>
          {editingId && (
            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              Édition en cours
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Nom complet *
              </label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Ex : Camille Laurent"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Email professionnel *
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="prenom@expert-digital.fr"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Téléphone
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="06 42 18 75 90"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Poste
              </label>
              <select
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as StaffRole }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {STAFF_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Date d'embauche
              </label>
              <input
                type="date"
                value={form.hireDate}
                onChange={(e) => setForm((f) => ({ ...f, hireDate: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Salaire mensuel ({preferences.currency}) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="50"
                value={form.salary}
                onChange={(e) => setForm((f) => ({ ...f, salary: e.target.value }))}
                placeholder="3500"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Statut
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as StaffStatus }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="actif">Actif</option>
                <option value="inactif">Inactif</option>
              </select>
            </div>

            <div className="flex items-end gap-2.5">
              <button
                type="submit"
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap"
              >
                <Save className="h-4 w-4" />
                <span>{editingId ? 'Mettre à jour' : t.save}</span>
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.reset}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Staff Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un collaborateur…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filtrer par poste"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">Tous les postes</option>
              {STAFF_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>

            <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(['all', 'actif', 'inactif'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {status === 'all' ? t.all : status === 'actif' ? t.active : t.inactive}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                <th className="px-5 py-3">Collaborateur</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Poste</th>
                <th className="px-4 py-3">Téléphone</th>
                <th className="px-4 py-3 text-right">Salaire</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center">
                    <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
                      <Users className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Aucun collaborateur trouvé
                      </p>
                      <p className="text-xs">Ajustez vos filtres ou ajoutez un nouveau membre.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredStaff.map((member) => (
                  <tr
                    key={member.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={member.fullName} src={member.avatarUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                            {member.fullName}
                          </p>
                          <p className="text-xs text-slate-400 tabular-nums">
                            Depuis le {formatDate(member.hireDate, preferences.language)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{member.email}</td>
                    <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200">{member.role}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {member.phone}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(member.salary, preferences.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                          member.status === 'actif'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {member.status === 'actif' ? t.active : t.inactive}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(member)}
                          title={t.edit}
                          aria-label={`Modifier ${member.fullName}`}
                          className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(member)}
                          title={t.delete}
                          aria-label={`Supprimer ${member.fullName}`}
                          className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Supprimer ce collaborateur ?"
        description={
          pendingDelete
            ? `${pendingDelete.fullName} (${pendingDelete.role}) sera définitivement retiré de la liste des personnels Expert Digital.`
            : ''
        }
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            deleteStaff(pendingDelete.id);
            if (editingId === pendingDelete.id) resetForm();
          }
          setPendingDelete(null);
        }}
      />
      <DataExchangeModal
        open={exchangeTab !== null}
        initialTab={exchangeTab ?? 'export'}
        initialExportEntity="staff"
        initialImportEntity="staff"
        onClose={() => setExchangeTab(null)}
      />
    </div>
  );
}
