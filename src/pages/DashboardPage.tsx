import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  CalendarDays,
  Package,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import { formatCurrency, formatDate, formatRelativeTime } from '../utils/format';

const MONTHS_FR = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

export function DashboardPage() {
  const { clients, staff, packs, events, activities, preferences, setActiveSection } = useApp();
  const t = useTranslations(preferences.language);
  const isDark = preferences.theme === 'dark';

  const activeClients = useMemo(() => clients.filter((c) => c.status === 'actif'), [clients]);
  const activeStaff = useMemo(() => staff.filter((s) => s.status === 'actif'), [staff]);
  const activePacks = useMemo(() => packs.filter((p) => p.isActive), [packs]);

  const currentMrr = useMemo(
    () => activeClients.reduce((sum, c) => sum + c.monthlyAmount, 0),
    [activeClients]
  );

  // Build 12-month revenue curve grounded on current active MRR
  const monthlyRevenueData = useMemo(() => {
    const multipliers = [0.58, 0.62, 0.66, 0.71, 0.75, 0.78, 0.81, 0.84, 0.89, 0.93, 0.96, 1.0];
    return MONTHS_FR.map((month, idx) => ({
      month,
      ca: Math.round(currentMrr * multipliers[idx]),
      clients: Math.max(2, Math.round(activeClients.length * (0.5 + idx * 0.045))),
    }));
  }, [activeClients.length, currentMrr]);

  const totalAnnualRevenue = useMemo(
    () => monthlyRevenueData.reduce((sum, m) => sum + m.ca, 0),
    [monthlyRevenueData]
  );

  // Clients & Revenue by Pack
  const packDistribution = useMemo(() => {
    return packs.map((pack) => {
      const packClients = clients.filter((c) => c.packId === pack.id);
      const packActiveRevenue = packClients
        .filter((c) => c.status === 'actif')
        .reduce((sum, c) => sum + c.monthlyAmount, 0);
      return {
        id: pack.id,
        name: pack.shortName,
        fullName: pack.name,
        category: pack.serviceCategory,
        clients: packClients.length,
        revenue: packActiveRevenue,
        color: pack.color,
      };
    });
  }, [clients, packs]);

  const recentClients = useMemo(
    () =>
      [...clients]
        .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())
        .slice(0, 4),
    [clients]
  );

  const upcomingEvents = useMemo(() => {
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    return [...events]
      .filter((ev) => ev.status === 'planifie' && ev.date >= todayIso)
      .sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.startTime.localeCompare(b.startTime)))
      .slice(0, 4);
  }, [events]);

  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? '#1e293b' : '#f1f5f9';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334155' : '#e2e8f0',
    borderRadius: '12px',
    color: isDark ? '#f8fafc' : '#0f172a',
    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.15)',
    fontSize: '12px',
  };

  const kpiCards = [
    {
      label: 'Clients totaux',
      value: clients.length,
      sub: `${activeClients.length} actifs actuellement`,
      icon: Briefcase,
      iconBg: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400',
      action: () => setActiveSection('clients'),
    },
    {
      label: 'Personnels actifs',
      value: activeStaff.length,
      sub: `sur ${staff.length} collaborateurs`,
      icon: Users,
      iconBg: 'bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400',
      action: () => setActiveSection('staff'),
    },
    {
      label: 'Packs actifs',
      value: activePacks.length,
      sub: 'Offres commerciales en ligne',
      icon: Package,
      iconBg: 'bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400',
      action: () => setActiveSection('packs'),
    },
    {
      label: 'Chiffre d\'affaires annuel',
      value: totalAnnualRevenue,
      format: (v: number) => formatCurrency(v, preferences.currency),
      sub: `MRR actuel : ${formatCurrency(currentMrr, preferences.currency)}`,
      icon: TrendingUp,
      iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400',
      action: () => setActiveSection('reports'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.dashboardTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.dashboardSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setActiveSection('clients')}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0"
        >
          <span>Gérer les clients</span>
          <ArrowUpRight className="h-4 w-4" />
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card, index) => {
          const Icon = card.icon;
          return (
            <motion.button
              key={card.label}
              type="button"
              onClick={card.action}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-900"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.iconBg}`}>
                  <Icon className="h-[18px] w-[18px]" />
                </div>
              </div>
              <div className="mt-4">
                <p className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-[26px]">
                  <AnimatedCounter value={card.value} format={card.format} />
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.sub}</p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Revenue Evolution 12 Months */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.15 }}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 xl:col-span-2"
        >
          <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Évolution du chiffre d'affaires
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Revenus mensuels consolidés sur les 12 derniers mois
              </p>
            </div>
            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 tabular-nums">
              +72 % sur 12 mois
            </span>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyRevenueData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="caGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  dy={8}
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
                  formatter={(value: unknown) => [
                    formatCurrency(Number(value), preferences.currency),
                    'Chiffre d\'affaires',
                  ]}
                  labelStyle={{ fontWeight: 600, marginBottom: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="ca"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  fill="url(#caGradient)"
                  animationDuration={900}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff', fill: '#4f46e5' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Donut: Revenue by Service */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
          className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Répartition du CA par service
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Contribution mensuelle des clients actifs
            </p>
          </div>

          <div className="relative h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={packDistribution}
                  dataKey="revenue"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={3}
                  stroke="none"
                  animationDuration={850}
                >
                  {packDistribution.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown, name: unknown) => [
                    formatCurrency(Number(value), preferences.currency),
                    String(name),
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] font-medium text-slate-400">MRR total</span>
              <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrency(currentMrr, preferences.currency)}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {packDistribution.map((item) => {
              const share = currentMrr > 0 ? Math.round((item.revenue / currentMrr) * 100) : 0;
              return (
                <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                      {item.category}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className="text-slate-400">{share}%</span>
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                      {formatCurrency(item.revenue, preferences.currency)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      {/* Secondary Row: Bar Chart + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        {/* Clients by Pack Bar Chart */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.24 }}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 xl:col-span-2"
        >
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Clients par pack
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nombre total de comptes souscrits par offre
            </p>
          </div>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={packDistribution} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  dy={6}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(99,102,241,0.06)' }}
                  formatter={(value: unknown) => [`${value} client(s)`, 'Comptes']}
                />
                <Bar dataKey="clients" radius={[8, 8, 0, 0]} maxBarSize={48} animationDuration={850}>
                  {packDistribution.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Recent Activity & Latest Clients */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.28 }}
          className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2 xl:col-span-3"
        >
          {/* Latest Clients */}
          <div className="flex flex-col">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Derniers clients ajoutés
              </h2>
              <button
                type="button"
                onClick={() => setActiveSection('clients')}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
              >
                Voir tout
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentClients.map((client) => {
                const pack = packs.find((p) => p.id === client.packId);
                return (
                  <div key={client.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {client.companyName}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {pack?.shortName ?? '—'} · {formatDate(client.startDate, preferences.language)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(client.monthlyAmount, preferences.currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Activity Feed */}
          <div className="flex flex-col md:border-l md:border-slate-100 md:pl-6 dark:md:border-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Activité récente
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">{activities.length} actions</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activities.slice(0, 4).map((act) => (
                <div key={act.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {act.title}
                    </p>
                    <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                      {formatRelativeTime(act.timestamp, preferences.language)}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {act.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
      {/* Upcoming Calendar Appointments & Deadlines */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.32 }}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
              <CalendarDays className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Prochains rendez-vous & échéances
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveSection('calendar')}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 whitespace-nowrap"
          >
            Ouvrir le calendrier
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {upcomingEvents.length === 0 ? (
          <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
            Aucun événement planifié prochainement.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {upcomingEvents.map((ev) => {
              const client = clients.find((c) => c.id === ev.clientId);
              const isDeadline = ev.type === 'echeance';
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setActiveSection('calendar')}
                  className="flex flex-col rounded-xl border border-slate-200/70 bg-slate-50/60 p-3.5 text-left transition-colors hover:border-indigo-200 hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-indigo-900 dark:hover:bg-slate-800/80"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        isDeadline
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      }`}
                    >
                      {isDeadline ? 'Échéance' : ev.type === 'reunion' ? 'Réunion' : ev.type === 'livraison' ? 'Livraison' : 'Rendez-vous'}
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {ev.allDay ? 'Journée' : ev.startTime}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {ev.title}
                  </p>
                  <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                    {formatDate(ev.date, preferences.language)}
                    {client ? ` · ${client.companyName}` : ''}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}
