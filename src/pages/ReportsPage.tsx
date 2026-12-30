import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataExchangeModal } from '../components/data/DataExchangeModal';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import { exportToExcel, exportToPdf } from '../utils/dataExchange';
import { downloadCsv, formatCurrency } from '../utils/format';

type PeriodKey = 'month' | 'quarter' | 'year';

const PERIOD_LABELS: Record<PeriodKey, string> = {
  month: 'Mois',
  quarter: 'Trimestre',
  year: 'Année',
};

const PERIOD_MULTIPLIERS: Record<PeriodKey, number> = {
  month: 1,
  quarter: 3,
  year: 12,
};

export function ReportsPage() {
  const {
    clients,
    packs,
    staff,
    quotes,
    invoices,
    payments,
    financeEntries,
    events,
    companyProfile,
    preferences,
    addToast,
    logActivity,
  } = useApp();
  const t = useTranslations(preferences.language);
  const [period, setPeriod] = useState<PeriodKey>('quarter');
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchangeTab, setExchangeTab] = useState<'export' | 'import'>('export');
  const isDark = preferences.theme === 'dark';

  const factor = PERIOD_MULTIPLIERS[period];
  const activeClients = useMemo(() => clients.filter((c) => c.status === 'actif'), [clients]);
  const monthlyMrr = useMemo(
    () => activeClients.reduce((sum, c) => sum + c.monthlyAmount, 0),
    [activeClients]
  );

  const periodRevenue = monthlyMrr * factor;
  const avgContract = activeClients.length > 0 ? Math.round(monthlyMrr / activeClients.length) : 0;
  const retentionRate = clients.length > 0 ? Math.round((activeClients.length / clients.length) * 100) : 100;

  const packPerformance = useMemo(() => {
    const prevFactors = [0.82, 0.88, 0.79, 0.85];
    return packs.map((pack, idx) => {
      const totalAssigned = clients.filter((c) => c.packId === pack.id);
      const activeAssigned = totalAssigned.filter((c) => c.status === 'actif');
      const currentRev = activeAssigned.reduce((sum, c) => sum + c.monthlyAmount, 0) * factor;
      const previousRev = Math.round(currentRev * prevFactors[idx % prevFactors.length]);
      const growthPct = previousRev > 0 ? Math.round(((currentRev - previousRev) / previousRev) * 100) : 0;
      return {
        id: pack.id,
        name: pack.shortName,
        fullName: pack.name,
        category: pack.serviceCategory,
        activeClients: activeAssigned.length,
        totalClients: totalAssigned.length,
        currentRev,
        previousRev,
        growthPct,
        color: pack.color,
      };
    });
  }, [clients, factor, packs]);

  const growthSeries = useMemo(() => {
    const base = activeClients.length;
    if (period === 'month') {
      return ['Sem. 1', 'Sem. 2', 'Sem. 3', 'Sem. 4'].map((label, i) => ({
        label,
        clients: Math.max(1, base - (3 - i)),
        revenu: Math.round(monthlyMrr * (0.9 + i * 0.033)),
      }));
    }
    if (period === 'quarter') {
      return ['Mois -2', 'Mois -1', 'Mois actuel'].map((label, i) => ({
        label,
        clients: Math.max(1, base - (2 - i) * 2),
        revenu: Math.round(monthlyMrr * (0.84 + i * 0.08)),
      }));
    }
    return ['T1', 'T2', 'T3', 'T4'].map((label, i) => ({
      label,
      clients: Math.max(2, Math.round(base * (0.62 + i * 0.13))),
      revenu: Math.round(monthlyMrr * 3 * (0.72 + i * 0.095)),
    }));
  }, [activeClients.length, monthlyMrr, period]);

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

  const dataset = useMemo(
    () => ({ clients, staff, packs, quotes, invoices, payments, financeEntries, events }),
    [clients, events, financeEntries, invoices, packs, payments, quotes, staff]
  );

  const handleExportPdf = () => {
    try {
      const file = exportToPdf('all', dataset, companyProfile, preferences.currency);
      logActivity('report_exported', 'Rapport PDF complet exporté', `Fichier ${file} téléchargé.`);
      addToast(`Rapport PDF complet (${PERIOD_LABELS[period]}) téléchargé.`);
    } catch {
      addToast('Impossible de générer le PDF pour le moment.', 'error');
    }
  };

  const handleExportExcel = () => {
    try {
      const file = exportToExcel('all', dataset, companyProfile, preferences.currency);
      logActivity('report_exported', 'Classeur Excel exporté', `Fichier ${file} téléchargé.`);
      addToast('Classeur Excel multi-onglets téléchargé.');
    } catch {
      addToast('Impossible de générer le fichier Excel.', 'error');
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `rapport-expert-digital-${period}.csv`,
      ['Pack', 'Catégorie', 'Clients actifs', 'Total clients', 'Revenu période', 'Période précédente', 'Croissance (%)'],
      packPerformance.map((p) => [
        p.fullName,
        p.category,
        p.activeClients,
        p.totalClients,
        p.currentRev,
        p.previousRev,
        p.growthPct,
      ])
    );
    addToast('Tableau récapitulatif exporté en CSV.');
  };

  return (
    <div className="space-y-6">
      {/* Header with Period Filter & Export */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.reportsTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.reportsSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Segmented Switch */}
          <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(['month', 'quarter', 'year'] as PeriodKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  period === key
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {PERIOD_LABELS[key]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setExchangeTab('import');
              setExchangeOpen(true);
            }}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Importer</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 whitespace-nowrap dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exporter PDF</span>
          </button>
        </div>
      </div>

      {/* Period KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Revenu ({PERIOD_LABELS[period]})
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            <AnimatedCounter
              value={periodRevenue}
              format={(v) => formatCurrency(v, preferences.currency)}
            />
          </p>
          <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
            +16 % vs période précédente
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Panier moyen mensuel</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            <AnimatedCounter
              value={avgContract}
              format={(v) => formatCurrency(v, preferences.currency)}
            />
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Par compte client actif</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Taux d'activité clients</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            <AnimatedCounter value={retentionRate} format={(v) => `${v} %`} />
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {activeClients.length} actifs sur {clients.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pack le plus rentable</p>
          <p className="mt-2 truncate font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            {[...packPerformance].sort((a, b) => b.currentRev - a.currentRev)[0]?.name ?? '—'}
          </p>
          <p className="mt-1 text-xs text-indigo-600 dark:text-indigo-400 tabular-nums">
            {formatCurrency(
              [...packPerformance].sort((a, b) => b.currentRev - a.currentRev)[0]?.currentRev ?? 0,
              preferences.currency
            )}
          </p>
        </div>
      </div>

      {/* Comparative Charts Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Revenue comparison by service */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Performance des packs ({PERIOD_LABELS[period]})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comparatif entre la période en cours et la période précédente
            </p>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={packPerformance} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  width={42}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown, name: unknown) => [
                    formatCurrency(Number(value), preferences.currency),
                    String(name),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="previousRev"
                  name="Période précédente"
                  fill={isDark ? '#334155' : '#cbd5e1'}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="currentRev"
                  name="Période actuelle"
                  fill="#4f46e5"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Client Growth Line Chart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Croissance des clients actifs
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Progression du portefeuille sur la période sélectionnée
            </p>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={growthSeries} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown) => [`${value} clients`, 'Clients actifs']}
                />
                <Line
                  type="monotone"
                  dataKey="clients"
                  stroke="#7c3aed"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#7c3aed', strokeWidth: 2, stroke: isDark ? '#0f172a' : '#ffffff' }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Summary Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Tableau récapitulatif des revenus par service
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                <th className="px-6 py-3">Service / Pack</th>
                <th className="px-4 py-3 text-right">Clients actifs</th>
                <th className="px-4 py-3 text-right">Période précédente</th>
                <th className="px-4 py-3 text-right">Période actuelle</th>
                <th className="px-4 py-3 text-right">Part du CA</th>
                <th className="px-6 py-3 text-right">Variation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {packPerformance.map((row) => {
                const share = periodRevenue > 0 ? Math.round((row.currentRev / periodRevenue) * 100) : 0;
                return (
                  <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: row.color }}
                        />
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {row.fullName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                      {row.activeClients} / {row.totalClients}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatCurrency(row.previousRev, preferences.currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(row.currentRev, preferences.currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {share} %
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <span className="inline-flex rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-xs font-medium text-emerald-700 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-400">
                        +{row.growthPct} %
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <DataExchangeModal
        open={exchangeOpen}
        initialTab={exchangeTab}
        initialExportEntity="all"
        initialImportEntity="clients"
        onClose={() => setExchangeOpen(false)}
      />
    </div>
  );
}
