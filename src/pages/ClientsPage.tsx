import {
  Briefcase,
  Download,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { DataExchangeModal } from '../components/data/DataExchangeModal';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { Client, ClientStatus } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

interface ClientFormState {
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  packId: string;
  startDate: string;
  monthlyAmount: string;
  status: ClientStatus;
}

const PACK_BADGE_CLASSES: Record<string, string> = {
  'pack-social': 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  'pack-web': 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  'pack-seo': 'bg-cyan-50 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300',
  'pack-sea': 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
};

export function ClientsPage() {
  const { clients, packs, addClient, updateClient, deleteClient, preferences, addToast } = useApp();
  const t = useTranslations(preferences.language);
  const formRef = useRef<HTMLDivElement>(null);

  const defaultPack = packs[0];
  const createEmptyForm = (): ClientFormState => ({
    companyName: '',
    contactName: '',
    email: '',
    phone: '',
    packId: defaultPack?.id ?? '',
    startDate: new Date().toISOString().slice(0, 10),
    monthlyAmount: defaultPack ? String(defaultPack.price) : '',
    status: 'actif',
  });

  const [form, setForm] = useState<ClientFormState>(createEmptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [packFilter, setPackFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [pendingDelete, setPendingDelete] = useState<Client | null>(null);
  const [exchangeTab, setExchangeTab] = useState<'import' | 'export' | null>(null);

  const activeClients = useMemo(() => clients.filter((c) => c.status === 'actif'), [clients]);
  const mrr = useMemo(
    () => activeClients.reduce((sum, c) => sum + c.monthlyAmount, 0),
    [activeClients]
  );

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      const matchesQuery =
        !q ||
        c.companyName.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q);
      const matchesPack = packFilter === 'all' || c.packId === packFilter;
      const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
      return matchesQuery && matchesPack && matchesStatus;
    });
  }, [clients, packFilter, searchQuery, statusFilter]);

  const resetForm = () => {
    setForm(createEmptyForm());
    setEditingId(null);
  };

  const handlePackChange = (packId: string) => {
    const selected = packs.find((p) => p.id === packId);
    setForm((prev) => ({
      ...prev,
      packId,
      monthlyAmount: !editingId && selected ? String(selected.price) : prev.monthlyAmount,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(form.monthlyAmount);
    if (!form.companyName.trim() || !form.contactName.trim() || !form.email.trim()) {
      addToast('Veuillez renseigner l\'entreprise, le contact et l\'email.', 'error');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      addToast('Veuillez saisir un montant mensuel valide.', 'error');
      return;
    }

    const payload = {
      companyName: form.companyName.trim(),
      contactName: form.contactName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || '—',
      packId: form.packId,
      startDate: form.startDate,
      monthlyAmount: amountNum,
      status: form.status,
    };

    if (editingId) {
      updateClient(editingId, payload);
    } else {
      addClient(payload);
    }
    resetForm();
  };

  const handleEdit = (client: Client) => {
    setEditingId(client.id);
    setForm({
      companyName: client.companyName,
      contactName: client.contactName,
      email: client.email,
      phone: client.phone === '—' ? '' : client.phone,
      packId: client.packId,
      startDate: client.startDate,
      monthlyAmount: String(client.monthlyAmount),
      status: client.status,
    });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.clientsTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.clientsSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            <span>Exporter Excel / PDF</span>
          </button>
        </div>
      </div>

      {/* Summary Banner: Active Clients & MRR */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 sm:divide-x sm:divide-slate-100 dark:sm:divide-slate-800">
        <div className="flex items-center gap-4 sm:pr-6">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <Briefcase className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total de clients actifs
            </p>
            <div className="mt-0.5 flex items-baseline gap-2">
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                <AnimatedCounter value={activeClients.length} />
              </p>
              <span className="text-xs text-slate-400 tabular-nums">
                sur {clients.length} comptes
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 sm:border-t-0 sm:pt-0 sm:pl-6">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Revenu mensuel récurrent (MRR)
            </p>
            <div className="mt-0.5 flex items-baseline gap-2">
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                <AnimatedCounter
                  value={mrr}
                  format={(v) => formatCurrency(v, preferences.currency)}
                />
              </p>
              <span className="text-xs text-slate-400 tabular-nums">
                ARR {formatCurrency(mrr * 12, preferences.currency)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Client Form */}
      <div
        ref={formRef}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-5 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {editingId ? 'Modifier le client' : 'Ajouter un client'}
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
                Nom de l'entreprise *
              </label>
              <input
                type="text"
                required
                value={form.companyName}
                onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                placeholder="Ex : Maison Valmont"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Contact principal *
              </label>
              <input
                type="text"
                required
                value={form.contactName}
                onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
                placeholder="Ex : Claire Valmont"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Email *
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="contact@entreprise.fr"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                placeholder="01 42 65 89 10"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Pack souscrit
              </label>
              <select
                value={form.packId}
                onChange={(e) => handlePackChange(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {packs.map((pack) => (
                  <option key={pack.id} value={pack.id}>
                    {pack.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Début du contrat
              </label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Montant mensuel ({preferences.currency}) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="50"
                value={form.monthlyAmount}
                onChange={(e) => setForm((f) => ({ ...f, monthlyAmount: e.target.value }))}
                placeholder="1850"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Statut
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ClientStatus }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="actif">Actif</option>
                <option value="en_pause">En pause</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.reset}</span>
            </button>
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              <span>{editingId ? 'Mettre à jour' : t.save}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Clients Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une entreprise…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={packFilter}
              onChange={(e) => setPackFilter(e.target.value)}
              aria-label="Filtrer par pack"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">Tous les packs</option>
              {packs.map((pack) => (
                <option key={pack.id} value={pack.id}>
                  {pack.shortName}
                </option>
              ))}
            </select>

            <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(['all', 'actif', 'en_pause'] as const).map((status) => (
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
                  {status === 'all' ? t.all : status === 'actif' ? t.active : t.paused}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                <th className="px-5 py-3">Entreprise</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Pack</th>
                <th className="px-4 py-3 text-right">Montant mensuel</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center">
                    <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
                      <Briefcase className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Aucun client trouvé
                      </p>
                      <p className="text-xs">Modifiez vos critères de recherche ou ajoutez un client.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredClients.map((client) => {
                  const pack = packs.find((p) => p.id === client.packId);
                  const badgeClass =
                    PACK_BADGE_CLASSES[client.packId] ??
                    'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
                  return (
                    <tr
                      key={client.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {client.companyName}
                        </p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          Début : {formatDate(client.startDate, preferences.language)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-700 dark:text-slate-200">{client.contactName}</p>
                        <p className="text-xs text-slate-400">{client.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${badgeClass}`}
                        >
                          {pack?.shortName ?? '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCurrency(client.monthlyAmount, preferences.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            client.status === 'actif'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                              : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400'
                          }`}
                        >
                          {client.status === 'actif' ? t.active : t.paused}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleEdit(client)}
                            title={t.edit}
                            aria-label={`Modifier ${client.companyName}`}
                            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(client)}
                            title={t.delete}
                            aria-label={`Supprimer ${client.companyName}`}
                            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Supprimer ce client ?"
        description={
          pendingDelete
            ? `Le dossier de ${pendingDelete.companyName} (${formatCurrency(
                pendingDelete.monthlyAmount,
                preferences.currency
              )}/mois) sera supprimé définitivement.`
            : ''
        }
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            deleteClient(pendingDelete.id);
            if (editingId === pendingDelete.id) resetForm();
          }
          setPendingDelete(null);
        }}
      />
      <DataExchangeModal
        open={exchangeTab !== null}
        initialTab={exchangeTab ?? 'export'}
        initialExportEntity="clients"
        initialImportEntity="clients"
        onClose={() => setExchangeTab(null)}
      />
    </div>
  );
}
