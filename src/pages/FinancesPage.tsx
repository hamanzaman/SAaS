import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataExchangeModal } from '../components/data/DataExchangeModal';
import { FinanceEntryModal } from '../components/finances/FinanceEntryModal';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import { EXPENSE_CATEGORIES, REVENUE_CATEGORIES } from '../data/seedData';
import type { FinanceEntry, FinanceEntryType, FinanceStatus, PaymentMethod } from '../types';
import { exportFinanceReportToPdf } from '../utils/financePdf';
import { downloadCsv, formatCurrency, formatDate } from '../utils/format';
import { getTodayIso, PAYMENT_METHOD_LABELS } from '../utils/paymentMath';
import { formatExactCurrency, roundCurrency } from '../utils/quoteMath';

type PeriodKey = 'month' | 'quarter' | 'year' | 'all';
type FinanceTab = 'ledger' | 'revenues' | 'expenses' | 'analytics';

const PERIOD_LABELS: Record<PeriodKey, string> = {
  month: '30 jours',
  quarter: 'Trimestre',
  year: '12 mois',
  all: 'Tout',
};

const PERIOD_DAYS: Record<Exclude<PeriodKey, 'all'>, number> = {
  month: 30,
  quarter: 92,
  year: 365,
};

const EXPENSE_COLORS = [
  '#f43f5e',
  '#6366f1',
  '#f59e0b',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#10b981',
  '#64748b',
  '#3b82f6',
];

const MONTH_SHORT_FR = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

interface UnifiedRow {
  id: string;
  source: 'manual' | 'client_payment';
  type: FinanceEntryType;
  title: string;
  category: string;
  counterparty: string;
  amount: number;
  date: string;
  method: PaymentMethod;
  status: FinanceStatus;
  reference?: string;
  recurring?: boolean;
  notes?: string;
  manualEntry?: FinanceEntry;
}

function getCutoffDateIso(period: PeriodKey): string | null {
  if (period === 'all') return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - PERIOD_DAYS[period]);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7); // YYYY-MM
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const label = MONTH_SHORT_FR[(m || 1) - 1] ?? '';
  return `${label} ${String(y).slice(2)}`;
}

export function FinancesPage() {
  const {
    payments,
    financeEntries,
    staff,
    companyProfile,
    preferences,
    setActiveSection,
    addFinanceEntry,
    updateFinanceEntry,
    deleteFinanceEntry,
    addToast,
    logActivity,
  } = useApp();
  const t = useTranslations(preferences.language);
  const isDark = preferences.theme === 'dark';
  const today = useMemo(() => getTodayIso(), []);

  const [period, setPeriod] = useState<PeriodKey>('year');
  const [activeTab, setActiveTab] = useState<FinanceTab>('ledger');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'revenu' | 'depense' | 'client_payment'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FinanceStatus>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalDefaultType, setModalDefaultType] = useState<FinanceEntryType>('depense');
  const [editingEntry, setEditingEntry] = useState<FinanceEntry | null>(null);
  const [pendingDelete, setPendingDelete] = useState<FinanceEntry | null>(null);
  const [exchangeTab, setExchangeTab] = useState<'import' | 'export' | null>(null);

  // Merge synced client payments (read-only) with manual financeEntries
  const allRows = useMemo<UnifiedRow[]>(() => {
    const paymentRows: UnifiedRow[] = payments.map((p) => ({
      id: `cp-${p.id}`,
      source: 'client_payment',
      type: 'revenu',
      title: `Paiement facture ${p.invoiceNumber}`,
      category: 'Facturation client',
      counterparty: p.clientName,
      amount: p.amount,
      date: p.date,
      method: p.method,
      status: 'valide',
      reference: p.reference,
      notes: p.notes,
    }));

    const manualRows: UnifiedRow[] = financeEntries.map((entry) => ({
      id: entry.id,
      source: 'manual',
      type: entry.type,
      title: entry.title,
      category: entry.category,
      counterparty: entry.counterparty,
      amount: entry.amount,
      date: entry.date,
      method: entry.method,
      status: entry.status,
      reference: entry.reference,
      recurring: entry.recurring,
      notes: entry.notes,
      manualEntry: entry,
    }));

    return [...paymentRows, ...manualRows].sort((a, b) => b.date.localeCompare(a.date));
  }, [financeEntries, payments]);

  // Period-filtered rows
  const periodRows = useMemo(() => {
    const cutoff = getCutoffDateIso(period);
    if (!cutoff) return allRows;
    return allRows.filter((row) => row.date >= cutoff);
  }, [allRows, period]);

  // Core KPI metrics (only validated entries count toward realized totals; pending shown separately)
  const kpis = useMemo(() => {
    let clientRevenue = 0;
    let extraRevenue = 0;
    let totalExpense = 0;
    let recurringExpense = 0;
    let pendingRevenue = 0;
    let pendingExpense = 0;

    for (const row of periodRows) {
      if (row.type === 'revenu') {
        if (row.status === 'valide') {
          if (row.source === 'client_payment') {
            clientRevenue = roundCurrency(clientRevenue + row.amount);
          } else {
            extraRevenue = roundCurrency(extraRevenue + row.amount);
          }
        } else {
          pendingRevenue = roundCurrency(pendingRevenue + row.amount);
        }
      } else if (row.status === 'valide') {
        totalExpense = roundCurrency(totalExpense + row.amount);
        if (row.recurring) recurringExpense = roundCurrency(recurringExpense + row.amount);
      } else {
        pendingExpense = roundCurrency(pendingExpense + row.amount);
      }
    }

    const totalRevenue = roundCurrency(clientRevenue + extraRevenue);
    const netProfit = roundCurrency(totalRevenue - totalExpense);
    const marginPercent = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0;
    const pendingBalance = roundCurrency(pendingRevenue + pendingExpense);

    return {
      clientRevenue,
      extraRevenue,
      totalRevenue,
      totalExpense,
      recurringExpense,
      netProfit,
      marginPercent,
      pendingRevenue,
      pendingExpense,
      pendingBalance,
    };
  }, [periodRows]);

  // Expense breakdown by category
  const expenseByCategory = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of periodRows) {
      if (row.type !== 'depense' || row.status !== 'valide') continue;
      totals.set(row.category, roundCurrency((totals.get(row.category) ?? 0) + row.amount));
    }
    const entries = Array.from(totals.entries())
      .map(([name, value]) => ({
        name,
        value,
        share: kpis.totalExpense > 0 ? Math.round((value / kpis.totalExpense) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);
    return entries;
  }, [kpis.totalExpense, periodRows]);

  // Revenue source breakdown
  const revenueBySource = useMemo(() => {
    const data = [
      { name: 'Facturation clients', value: kpis.clientRevenue, color: '#6366f1' },
      { name: 'Revenus complémentaires', value: kpis.extraRevenue, color: '#10b981' },
    ].filter((d) => d.value > 0);
    return data;
  }, [kpis.clientRevenue, kpis.extraRevenue]);

  // Monthly evolution series (dynamic months covered by periodRows or minimum last 6 months)
  const monthlySeries = useMemo(() => {
    const buckets = new Map<string, { month: string; revenus: number; depenses: number }>();

    // Seed last 6 months so chart is always rich and readable
    const now = new Date();
    const monthsToSeed = period === 'month' ? 3 : period === 'quarter' ? 4 : 6;
    for (let i = monthsToSeed - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.set(key, { month: key, revenus: 0, depenses: 0 });
    }

    for (const row of periodRows) {
      if (row.status !== 'valide') continue;
      const key = getMonthKey(row.date);
      const existing = buckets.get(key) ?? { month: key, revenus: 0, depenses: 0 };
      if (row.type === 'revenu') {
        existing.revenus = roundCurrency(existing.revenus + row.amount);
      } else {
        existing.depenses = roundCurrency(existing.depenses + row.amount);
      }
      buckets.set(key, existing);
    }

    let runningTotal = 0;
    return Array.from(buckets.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((item) => {
        const benefice = roundCurrency(item.revenus - item.depenses);
        runningTotal = roundCurrency(runningTotal + benefice);
        const margin = item.revenus > 0 ? Math.round((benefice / item.revenus) * 100) : 0;
        return {
          ...item,
          label: formatMonthLabel(item.month),
          benefice,
          cumul: runningTotal,
          margin,
        };
      });
  }, [period, periodRows]);

  // Filtered table rows according to active tab + search + filters
  const tableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodRows.filter((row) => {
      if (activeTab === 'revenues' && row.type !== 'revenu') return false;
      if (activeTab === 'expenses' && row.type !== 'depense') return false;
      if (activeTab === 'ledger') {
        if (typeFilter === 'revenu' && row.type !== 'revenu') return false;
        if (typeFilter === 'depense' && row.type !== 'depense') return false;
        if (typeFilter === 'client_payment' && row.source !== 'client_payment') return false;
      }
      if (categoryFilter !== 'all' && row.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (q) {
        const hay = `${row.title} ${row.counterparty} ${row.category} ${row.reference ?? ''} ${row.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTab, categoryFilter, periodRows, searchQuery, statusFilter, typeFilter]);

  const availableCategories = useMemo(() => {
    if (activeTab === 'revenues') return ['Facturation client', ...REVENUE_CATEGORIES];
    if (activeTab === 'expenses') return EXPENSE_CATEGORIES;
    return ['Facturation client', ...Array.from(new Set([...REVENUE_CATEGORIES, ...EXPENSE_CATEGORIES]))];
  }, [activeTab]);

  const activePayrollTotal = useMemo(
    () =>
      roundCurrency(
        staff.filter((s) => s.status === 'actif').reduce((sum, s) => sum + s.salary, 0)
      ),
    [staff]
  );

  const handleImportPayroll = () => {
    const activeCount = staff.filter((s) => s.status === 'actif').length;
    if (activeCount === 0 || activePayrollTotal <= 0) {
      addToast('Aucun collaborateur actif avec un salaire valide.', 'error');
      return;
    }
    const monthKey = today.slice(0, 7);
    const alreadyExists = financeEntries.some(
      (e) => e.type === 'depense' && e.category === 'Salaires' && e.date.startsWith(monthKey) && e.reference === `PAIE-${monthKey}`
    );
    if (alreadyExists) {
      addToast(`La masse salariale de ${formatMonthLabel(monthKey)} est déjà importée.`, 'info');
      return;
    }
    addFinanceEntry({
      type: 'depense',
      title: `Masse salariale — ${formatMonthLabel(monthKey)} (${activeCount} actifs)`,
      category: 'Salaires',
      amount: activePayrollTotal,
      date: today,
      method: 'virement',
      status: 'valide',
      counterparty: 'Équipe Expert Digital',
      reference: `PAIE-${monthKey}`,
      recurring: true,
      notes: 'Importée automatiquement depuis la gestion du personnel.',
    });
  };

  const openNewModal = (defaultType: FinanceEntryType) => {
    setEditingEntry(null);
    setModalDefaultType(defaultType);
    setModalOpen(true);
  };

  const openEditModal = (entry: FinanceEntry) => {
    setEditingEntry(entry);
    setModalDefaultType(entry.type);
    setModalOpen(true);
  };

  const handleToggleStatus = (entry: FinanceEntry) => {
    const nextStatus: FinanceStatus = entry.status === 'valide' ? 'en_attente' : 'valide';
    updateFinanceEntry(entry.id, {
      type: entry.type,
      title: entry.title,
      category: entry.category,
      amount: entry.amount,
      date: entry.date,
      method: entry.method,
      status: nextStatus,
      counterparty: entry.counterparty,
      reference: entry.reference,
      recurring: entry.recurring,
      notes: entry.notes,
    });
  };

  const handleExportCsv = () => {
    downloadCsv(
      `finances-expert-digital-${period}-${today}.csv`,
      ['Date', 'Type', 'Source', 'Libellé', 'Catégorie', 'Contrepartie', 'Mode', 'Statut', 'Référence', 'Montant'],
      tableRows.map((r) => [
        r.date,
        r.type === 'revenu' ? 'Revenu' : 'Dépense',
        r.source === 'client_payment' ? 'Paiement client' : 'Saisie manuelle',
        r.title,
        r.category,
        r.counterparty,
        PAYMENT_METHOD_LABELS[r.method],
        r.status === 'valide' ? 'Validé' : 'En attente',
        r.reference ?? '',
        (r.type === 'revenu' ? r.amount : -r.amount).toFixed(2),
      ])
    );
    addToast('Journal financier exporté en CSV.');
  };

  const handleExportPdf = () => {
    try {
      exportFinanceReportToPdf(
        {
          periodLabel: PERIOD_LABELS[period],
          totalRevenue: kpis.totalRevenue,
          clientRevenue: kpis.clientRevenue,
          extraRevenue: kpis.extraRevenue,
          totalExpense: kpis.totalExpense,
          netProfit: kpis.netProfit,
          marginPercent: kpis.marginPercent,
          pendingBalance: kpis.pendingBalance,
          expenseByCategory,
          recentEntries: periodRows.map((r) => ({
            date: r.date,
            type: r.type,
            title: r.title,
            category: r.category,
            counterparty: r.counterparty,
            amount: r.amount,
          })),
        },
        companyProfile,
        preferences.currency
      );
      logActivity('report_exported', 'Rapport financier PDF exporté', `Bilan financier (${PERIOD_LABELS[period]}) téléchargé.`);
      addToast('Rapport financier PDF téléchargé.');
    } catch {
      addToast('Erreur lors de la génération du PDF.', 'error');
    }
  };

  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? '#1e293b' : '#f1f5f9';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334155' : '#e2e8f0',
    borderRadius: '12px',
    color: isDark ? '#f8fafc' : '#0f172a',
    fontSize: '12px',
    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.15)',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.financesTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.financesSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Filter */}
          <div className="flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            {(['month', 'quarter', 'year', 'all'] as PeriodKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  period === key
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {PERIOD_LABELS[key]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleImportPayroll}
            title={`Importer les salaires actifs (${formatCurrency(activePayrollTotal, preferences.currency)})`}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Users className="h-3.5 w-3.5 text-indigo-500" />
            <span>Importer paie</span>
          </button>

          <button
            type="button"
            onClick={() => setExchangeTab('import')}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Importer</span>
          </button>

          <button
            type="button"
            onClick={() => setExchangeTab('export')}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 whitespace-nowrap dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={() => openNewModal(activeTab === 'revenues' ? 'revenu' : 'depense')}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Nouvelle opération</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Revenus totaux</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              <AnimatedCounter
                value={kpis.totalRevenue}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              Clients : {formatCurrency(kpis.clientRevenue, preferences.currency)}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
            <ArrowDownLeft className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Dépenses totales</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-rose-600 dark:text-rose-400">
              <AnimatedCounter
                value={kpis.totalExpense}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              Dont récurrent : {formatCurrency(kpis.recurringExpense, preferences.currency)}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400">
            <ArrowUpRight className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bénéfice net</p>
            <p
              className={`mt-1.5 font-display text-2xl font-bold ${
                kpis.netProfit >= 0
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              <AnimatedCounter
                value={kpis.netProfit}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {kpis.netProfit >= 0 ? 'Résultat excédentaire' : 'Résultat déficitaire'}
            </p>
          </div>
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              kpis.netProfit >= 0
                ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400'
                : 'bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400'
            }`}
          >
            {kpis.netProfit >= 0 ? (
              <TrendingUp className="h-5 w-5" />
            ) : (
              <TrendingDown className="h-5 w-5" />
            )}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Marge nette</p>
            <p
              className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${
                kpis.marginPercent >= 20
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : kpis.marginPercent >= 0
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              <AnimatedCounter value={kpis.marginPercent} format={(v) => `${Math.round(v)} %`} />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              En attente : {formatCurrency(kpis.pendingBalance, preferences.currency)}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400">
            <PieChartIcon className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 xl:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Revenus, dépenses & bénéfice net
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Évolution mensuelle consolidée ({PERIOD_LABELS[period]})
              </p>
            </div>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => formatExactCurrency(Number(value), preferences.currency)}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenus" name="Revenus" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Bar dataKey="depenses" name="Dépenses" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Line
                  type="monotone"
                  dataKey="benefice"
                  name="Bénéfice net"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#6366f1' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 xl:col-span-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Répartition des dépenses
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Par catégorie sur la période
          </p>

          {expenseByCategory.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-12 text-xs text-slate-400">
              Aucune dépense sur cette période.
            </div>
          ) : (
            <>
              <div className="h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseByCategory}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={76}
                      paddingAngle={2}
                    >
                      {expenseByCategory.map((entry, idx) => (
                        <Cell key={entry.name} fill={EXPENSE_COLORS[idx % EXPENSE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value) => formatExactCurrency(Number(value), preferences.currency)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-2 overflow-y-auto max-h-[120px] pr-1">
                {expenseByCategory.slice(0, 6).map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: EXPENSE_COLORS[idx % EXPENSE_COLORS.length] }}
                      />
                      <span className="truncate text-slate-700 dark:text-slate-300">{item.name}</span>
                    </div>
                    <span className="ml-2 shrink-0 font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {item.share} %
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Main Card with Tabs */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'ledger', label: 'Journal financier' },
                { id: 'revenues', label: 'Revenus' },
                { id: 'expenses', label: 'Dépenses' },
                { id: 'analytics', label: 'Statistiques & P&L' },
              ] as { id: FinanceTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setCategoryFilter('all');
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab !== 'analytics' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher libellé, réf…"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {activeTab === 'ledger' && (
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                  aria-label="Filtrer par type"
                  className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="all">Tous les types</option>
                  <option value="revenu">Revenus (tous)</option>
                  <option value="client_payment">Encaissements clients</option>
                  <option value="depense">Dépenses</option>
                </select>
              )}

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filtrer par catégorie"
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">Toutes catégories</option>
                {availableCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | FinanceStatus)}
                aria-label="Filtrer par statut"
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">Tous statuts</option>
                <option value="valide">Validé</option>
                <option value="en_attente">En attente</option>
              </select>
            </div>
          )}
        </div>

        {/* ================= ANALYTICS & P&L TAB ================= */}
        {activeTab === 'analytics' ? (
          <div className="space-y-6 p-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-5 dark:border-slate-800 dark:bg-slate-800/30 lg:col-span-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Sources de revenus
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Part facturation clients vs revenus complémentaires
                </p>
                {revenueBySource.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">Aucun revenu validé.</p>
                ) : (
                  <div className="mt-2 h-[200px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={revenueBySource}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={80}
                          paddingAngle={3}
                        >
                          {revenueBySource.map((d) => (
                            <Cell key={d.name} fill={d.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(value) => formatExactCurrency(Number(value), preferences.currency)}
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-5 dark:border-slate-800 dark:bg-slate-800/30 lg:col-span-7">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Détail des postes de dépenses
                </h3>
                <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                  Classés du plus important au plus faible
                </p>
                {expenseByCategory.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">Aucune dépense validée.</p>
                ) : (
                  <div className="space-y-3">
                    {expenseByCategory.map((cat, idx) => (
                      <div key={cat.name}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700 dark:text-slate-300">{cat.name}</span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {formatExactCurrency(cat.value, preferences.currency)} ({cat.share} %)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${cat.share}%`,
                              backgroundColor: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Monthly P&L Summary Table */}
            <div>
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Compte de résultat mensuel (P&L)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <th className="px-4 py-3">Mois</th>
                      <th className="px-4 py-3 text-right">Revenus</th>
                      <th className="px-4 py-3 text-right">Dépenses</th>
                      <th className="px-4 py-3 text-right">Bénéfice net</th>
                      <th className="px-4 py-3 text-right">Marge</th>
                      <th className="px-4 py-3 text-right">Résultat cumulé</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {monthlySeries.map((row) => (
                      <tr key={row.month} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {row.label}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                          +{formatExactCurrency(row.revenus, preferences.currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                          -{formatExactCurrency(row.depenses, preferences.currency)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono text-xs font-bold tabular-nums ${
                            row.benefice >= 0
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {row.benefice >= 0 ? '+' : ''}
                          {formatExactCurrency(row.benefice, preferences.currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          {row.margin} %
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums ${
                            row.cumul >= 0
                              ? 'text-slate-900 dark:text-slate-100'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatExactCurrency(row.cumul, preferences.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* ================= OPERATIONS TABLE ================= */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Libellé & Contrepartie</th>
                  <th className="px-4 py-3">Catégorie</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3 text-right">Montant</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tableRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-14 text-center">
                      <Wallet className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                      <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                        Aucune opération financière trouvée
                      </p>
                      <button
                        type="button"
                        onClick={() => openNewModal(activeTab === 'revenues' ? 'revenu' : 'depense')}
                        className="mt-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        + Ajouter une opération
                      </button>
                    </td>
                  </tr>
                ) : (
                  tableRows.map((row) => (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDate(row.date, preferences.language)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                              row.type === 'revenu'
                                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                                : 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                            }`}
                          >
                            {row.type === 'revenu' ? (
                              <ArrowDownLeft className="h-3 w-3" />
                            ) : (
                              <ArrowUpRight className="h-3 w-3" />
                            )}
                          </span>
                          <p className="font-medium text-slate-900 dark:text-slate-100">{row.title}</p>
                          {row.recurring && (
                            <span
                              title="Opération récurrente"
                              className="inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                            >
                              <RefreshCw className="h-2.5 w-2.5" />
                              Récurrent
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 pl-7 text-xs text-slate-500 dark:text-slate-400">
                          {row.counterparty}
                          {row.reference ? ` · ${row.reference}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
                            row.source === 'client_payment'
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {row.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {PAYMENT_METHOD_LABELS[row.method]}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {row.source === 'manual' && row.manualEntry ? (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(row.manualEntry!)}
                            className={`rounded-md px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-80 ${
                              row.status === 'valide'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                            }`}
                          >
                            {row.status === 'valide'
                              ? row.type === 'revenu'
                                ? 'Encaissé'
                                : 'Payée'
                              : 'En attente'}
                          </button>
                        ) : (
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                            Synchronisé
                          </span>
                        )}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                          row.type === 'revenu'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {row.type === 'revenu' ? '+' : '-'}
                        {formatExactCurrency(row.amount, preferences.currency)}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {row.source === 'client_payment' ? (
                            <button
                              type="button"
                              onClick={() => setActiveSection('payments')}
                              className="rounded-lg px-2 py-1 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                            >
                              Voir paiement
                            </button>
                          ) : (
                            row.manualEntry && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(row.manualEntry!)}
                                  title={t.edit}
                                  aria-label={`Modifier ${row.title}`}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950/60"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDelete(row.manualEntry!)}
                                  title={t.delete}
                                  aria-label={`Supprimer ${row.title}`}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      <FinanceEntryModal
        open={modalOpen}
        defaultType={modalDefaultType}
        editingEntry={editingEntry}
        onClose={() => {
          setModalOpen(false);
          setEditingEntry(null);
        }}
      />

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Supprimer cette opération ?"
        description={
          pendingDelete
            ? `« ${pendingDelete.title} » (${formatExactCurrency(pendingDelete.amount, preferences.currency)}) sera retiré définitivement du journal financier.`
            : ''
        }
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteFinanceEntry(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
      <DataExchangeModal
        open={exchangeTab !== null}
        initialTab={exchangeTab ?? 'export'}
        initialExportEntity="finances"
        initialImportEntity="finances"
        onClose={() => setExchangeTab(null)}
      />
    </div>
  );
}
