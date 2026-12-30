import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { InvoiceDocumentPreview } from '../components/invoices/InvoiceDocumentPreview';
import { PaymentModal } from '../components/payments/PaymentModal';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { ClientPayment, Invoice, PaymentMethod } from '../types';
import { downloadCsv, formatCurrency, formatDate } from '../utils/format';
import { exportInvoiceToPdf } from '../utils/invoicePdf';
import {
  buildClientBalanceSummaries,
  getInvoicePaymentSummary,
  getPaymentNatureLabel,
  getTodayIso,
  PAYMENT_METHOD_LABELS,
} from '../utils/paymentMath';
import { formatExactCurrency, roundCurrency } from '../utils/quoteMath';

type PaymentsTab = 'history' | 'invoices' | 'clients';

const NATURE_STYLES: Record<ReturnType<typeof getPaymentNatureLabel>, string> = {
  Intégral: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  Solde: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  Acompte: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
  Partiel: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
};

export function PaymentsPage() {
  const {
    invoices,
    payments,
    companyProfile,
    preferences,
    deletePayment,
    addToast,
    logActivity,
  } = useApp();
  const t = useTranslations(preferences.language);
  const today = useMemo(() => getTodayIso(), []);

  const [activeTab, setActiveTab] = useState<PaymentsTab>('history');
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'open' | 'partial' | 'overdue' | 'paid'>('all');
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalInvoiceId, setModalInvoiceId] = useState<string | undefined>(undefined);
  const [editingPayment, setEditingPayment] = useState<ClientPayment | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ClientPayment | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  const invoiceMap = useMemo(() => new Map(invoices.map((inv) => [inv.id, inv])), [invoices]);

  // Global KPIs
  const kpis = useMemo(() => {
    let totalBilledTTC = 0;
    let totalCollected = 0;
    let totalRemaining = 0;
    let overdueBalance = 0;
    let overdueCount = 0;
    let partialCount = 0;
    let openCount = 0;

    for (const inv of invoices) {
      if (inv.status === 'annulee' || inv.status === 'brouillon') continue;
      const s = getInvoicePaymentSummary(inv, payments, today);
      totalBilledTTC = roundCurrency(totalBilledTTC + s.totalTTC);
      totalCollected = roundCurrency(totalCollected + s.paidAmount);
      totalRemaining = roundCurrency(totalRemaining + s.remainingBalance);
      if (s.remainingBalance > 0) openCount += 1;
      if (s.isPartiallyPaid) partialCount += 1;
      if (s.isOverdue) {
        overdueBalance = roundCurrency(overdueBalance + s.remainingBalance);
        overdueCount += 1;
      }
    }

    const collectionRate =
      totalBilledTTC > 0 ? Math.min(100, Math.round((totalCollected / totalBilledTTC) * 100)) : 0;

    return {
      totalBilledTTC,
      totalCollected,
      totalRemaining,
      overdueBalance,
      overdueCount,
      partialCount,
      openCount,
      collectionRate,
    };
  }, [invoices, payments, today]);

  // Sorted & filtered payment history
  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...payments]
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.createdAt.localeCompare(a.createdAt);
      })
      .filter((p) => {
        const matchesMethod = methodFilter === 'all' || p.method === methodFilter;
        const matchesQuery =
          !q ||
          p.clientName.toLowerCase().includes(q) ||
          p.invoiceNumber.toLowerCase().includes(q) ||
          (p.reference ?? '').toLowerCase().includes(q) ||
          (p.notes ?? '').toLowerCase().includes(q);
        return matchesMethod && matchesQuery;
      });
  }, [methodFilter, payments, searchQuery]);

  // Invoice balance ledger
  const invoiceRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices
      .filter((inv) => inv.status !== 'annulee' && inv.status !== 'brouillon')
      .map((inv) => ({
        invoice: inv,
        summary: getInvoicePaymentSummary(inv, payments, today),
      }))
      .filter(({ invoice, summary }) => {
        const matchesQuery =
          !q ||
          invoice.number.toLowerCase().includes(q) ||
          invoice.clientName.toLowerCase().includes(q) ||
          invoice.title.toLowerCase().includes(q);
        const matchesBalance =
          balanceFilter === 'all' ||
          (balanceFilter === 'open' && summary.remainingBalance > 0) ||
          (balanceFilter === 'partial' && summary.isPartiallyPaid) ||
          (balanceFilter === 'overdue' && summary.isOverdue) ||
          (balanceFilter === 'paid' && summary.isFullyPaid);
        return matchesQuery && matchesBalance;
      })
      .sort((a, b) => b.summary.remainingBalance - a.summary.remainingBalance);
  }, [balanceFilter, invoices, payments, searchQuery, today]);

  // Grouped client balances
  const clientBalances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return buildClientBalanceSummaries(invoices, payments, today).filter(
      (c) => !q || c.clientName.toLowerCase().includes(q)
    );
  }, [invoices, payments, searchQuery, today]);

  const openNewPaymentModal = (invoiceId?: string) => {
    setEditingPayment(null);
    setModalInvoiceId(invoiceId);
    setModalOpen(true);
  };

  const openEditPaymentModal = (payment: ClientPayment) => {
    setEditingPayment(payment);
    setModalInvoiceId(payment.invoiceId);
    setModalOpen(true);
  };

  const handleExportCsv = () => {
    if (activeTab === 'history') {
      downloadCsv(
        `paiements-historique-${today}.csv`,
        ['Date', 'Référence', 'Facture', 'Client', 'Mode', 'Type', 'Montant TTC', 'Notes'],
        filteredPayments.map((p) => [
          p.date,
          p.reference ?? '',
          p.invoiceNumber,
          p.clientName,
          PAYMENT_METHOD_LABELS[p.method],
          getPaymentNatureLabel(p, invoiceMap.get(p.invoiceId), payments),
          p.amount.toFixed(2),
          p.notes ?? '',
        ])
      );
      addToast('Historique des paiements exporté en CSV.');
      return;
    }

    if (activeTab === 'invoices') {
      downloadCsv(
        `soldes-factures-${today}.csv`,
        ['Facture', 'Client', 'Échéance', 'Total TTC', 'Déjà payé', 'Solde restant', 'Progression %'],
        invoiceRows.map(({ invoice, summary }) => [
          invoice.number,
          invoice.clientName,
          invoice.dueDate,
          summary.totalTTC.toFixed(2),
          summary.paidAmount.toFixed(2),
          summary.remainingBalance.toFixed(2),
          String(summary.progressPercent),
        ])
      );
      addToast('Soldes par facture exportés en CSV.');
      return;
    }

    downloadCsv(
      `soldes-clients-${today}.csv`,
      ['Client', 'Factures', 'Total facturé TTC', 'Déjà réglé', 'Solde restant', 'En retard'],
      clientBalances.map((c) => [
        c.clientName,
        String(c.invoiceCount),
        c.totalBilledTTC.toFixed(2),
        c.totalPaid.toFixed(2),
        c.remainingBalance.toFixed(2),
        c.overdueBalance.toFixed(2),
      ])
    );
    addToast('Soldes par client exportés en CSV.');
  };

  const handleExportPdf = (inv: Invoice) => {
    try {
      const invPayments = payments.filter((p) => p.invoiceId === inv.id);
      exportInvoiceToPdf(inv, companyProfile, preferences.currency, invPayments);
      logActivity('report_exported', 'Facture PDF exportée', `${inv.number} téléchargée en PDF.`);
      addToast(`Facture ${inv.number} exportée en PDF.`);
    } catch {
      addToast('Erreur lors de la génération du PDF.', 'error');
    }
  };

  const firstOpenInvoiceForClient = (clientName: string, clientId?: string): string | undefined => {
    const match = invoices.find((inv) => {
      if (inv.status === 'annulee' || inv.status === 'brouillon') return false;
      const sameClient = clientId ? inv.clientId === clientId : inv.clientName === clientName;
      if (!sameClient) return false;
      return getInvoicePaymentSummary(inv, payments, today).remainingBalance > 0;
    });
    return match?.id;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.paymentsTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.paymentsSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => openNewPaymentModal()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Enregistrer un paiement</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total facturé (émis)
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter
                value={kpis.totalBilledTTC}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              {payments.length} règlement(s) enregistré(s)
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <Receipt className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total encaissé (TTC)
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              <AnimatedCounter
                value={kpis.totalCollected}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              Taux de recouvrement : {kpis.collectionRate} %
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Solde restant global
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold text-amber-600 dark:text-amber-400">
              <AnimatedCounter
                value={kpis.totalRemaining}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              {kpis.openCount} facture(s) ouverte(s) · {kpis.partialCount} partielle(s)
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Soldes en retard
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold text-rose-600 dark:text-rose-400">
              <AnimatedCounter
                value={kpis.overdueBalance}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              {kpis.overdueCount} échéance(s) dépassée(s)
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Main Card with Tabs */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          {/* Tabs */}
          <div className="flex flex-wrap items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'history', label: `Historique (${payments.length})` },
                { id: 'invoices', label: `Soldes par facture (${invoiceRows.length})` },
                { id: 'clients', label: `Comptes clients (${clientBalances.length})` },
              ] as { id: PaymentsTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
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

          {/* Search & contextual filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher client, facture, réf…"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {activeTab === 'history' && (
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
                aria-label="Filtrer par mode de paiement"
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">Tous les modes</option>
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            )}

            {activeTab === 'invoices' && (
              <select
                value={balanceFilter}
                onChange={(e) => setBalanceFilter(e.target.value as typeof balanceFilter)}
                aria-label="Filtrer par solde"
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">Toutes les factures émises</option>
                <option value="open">Avec solde restant</option>
                <option value="partial">Paiements partiels</option>
                <option value="overdue">En retard</option>
                <option value="paid">Intégralement payées</option>
              </select>
            )}
          </div>
        </div>

        {/* ================= TAB 1: PAYMENT HISTORY ================= */}
        {activeTab === 'history' && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Client & Référence</th>
                  <th className="px-4 py-3">Facture</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Nature</th>
                  <th className="px-4 py-3 text-right">Montant encaissé</th>
                  <th className="px-4 py-3 text-right">Solde facture</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-14 text-center">
                      <Wallet className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                      <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                        Aucun paiement trouvé
                      </p>
                      <button
                        type="button"
                        onClick={() => openNewPaymentModal()}
                        className="mt-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                      >
                        + Enregistrer un paiement
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((payment) => {
                    const inv = invoiceMap.get(payment.invoiceId);
                    const nature = getPaymentNatureLabel(payment, inv, payments);
                    const invSummary = inv ? getInvoicePaymentSummary(inv, payments, today) : null;
                    return (
                      <tr
                        key={payment.id}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {formatDate(payment.date, preferences.language)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {payment.clientName}
                          </p>
                          <p className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                            {payment.reference ? (
                              <span className="font-mono text-[11px]">{payment.reference}</span>
                            ) : (
                              payment.notes || '—'
                            )}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {inv ? (
                            <button
                              type="button"
                              onClick={() => setPreviewInvoice(inv)}
                              className="font-mono text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400 tabular-nums"
                            >
                              {payment.invoiceNumber}
                            </button>
                          ) : (
                            <span className="font-mono text-xs text-slate-500 tabular-nums">
                              {payment.invoiceNumber}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {PAYMENT_METHOD_LABELS[payment.method]}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${NATURE_STYLES[nature]}`}
                          >
                            {nature}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                          +{formatExactCurrency(payment.amount, preferences.currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {invSummary ? (
                            invSummary.remainingBalance === 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                Soldée
                              </span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                {formatExactCurrency(invSummary.remainingBalance, preferences.currency)}
                              </span>
                            )
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => openEditPaymentModal(payment)}
                              title={t.edit}
                              aria-label={`Modifier le paiement ${payment.reference ?? payment.invoiceNumber}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950/60"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(payment)}
                              title={t.delete}
                              aria-label={`Supprimer le paiement ${payment.reference ?? payment.invoiceNumber}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60"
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
        )}

        {/* ================= TAB 2: BALANCES BY INVOICE ================= */}
        {activeTab === 'invoices' && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="w-8 px-4 py-3" aria-label="Détails" />
                  <th className="px-3 py-3">Facture & Client</th>
                  <th className="px-4 py-3">Échéance</th>
                  <th className="px-4 py-3 text-right">Total TTC</th>
                  <th className="px-4 py-3 text-right">Déjà payé</th>
                  <th className="px-4 py-3 text-right">Solde restant</th>
                  <th className="px-4 py-3">Progression</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoiceRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
                      Aucune facture ne correspond à votre filtre.
                    </td>
                  </tr>
                ) : (
                  invoiceRows.map(({ invoice, summary }) => {
                    const isExpanded = expandedInvoiceId === invoice.id;
                    return (
                      <Fragment key={invoice.id}>
                        <tr className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedInvoiceId(isExpanded ? null : invoice.id)
                              }
                              aria-label={isExpanded ? 'Masquer l\'historique' : 'Voir l\'historique'}
                              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </button>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPreviewInvoice(invoice)}
                                className="font-mono text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400 tabular-nums"
                              >
                                {invoice.number}
                              </button>
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                ({summary.paymentCount} règlemt{summary.paymentCount > 1 ? 's' : ''})
                              </span>
                            </div>
                            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                              {invoice.clientName}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">
                            <span
                              className={
                                summary.isOverdue
                                  ? 'font-semibold text-rose-600 dark:text-rose-400'
                                  : 'text-slate-600 dark:text-slate-400'
                              }
                            >
                              {formatDate(invoice.dueDate, preferences.language)}
                            </span>
                            {summary.isOverdue && (
                              <p className="text-[10px] font-medium text-rose-500">En retard</p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                            {formatExactCurrency(summary.totalTTC, preferences.currency)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                            {formatExactCurrency(summary.paidAmount, preferences.currency)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                            {summary.remainingBalance === 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400">0,00</span>
                            ) : (
                              <span
                                className={
                                  summary.isOverdue
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }
                              >
                                {formatExactCurrency(summary.remainingBalance, preferences.currency)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 min-w-[140px]">
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    summary.isFullyPaid
                                      ? 'bg-emerald-500'
                                      : summary.isOverdue
                                      ? 'bg-rose-500'
                                      : summary.isPartiallyPaid
                                      ? 'bg-amber-500'
                                      : 'bg-slate-300 dark:bg-slate-600'
                                  }`}
                                  style={{ width: `${summary.progressPercent}%` }}
                                />
                              </div>
                              <span className="w-9 text-right font-mono text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                                {summary.progressPercent}%
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewInvoice(invoice)}
                                title="Aperçu facture"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              {summary.remainingBalance > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => openNewPaymentModal(invoice.id)}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Encaisser
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Soldée
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Expandable inline payment history */}
                        {isExpanded && (
                          <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                            <td colSpan={8} className="px-8 py-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  Historique des règlements — {invoice.number}
                                </p>
                                {summary.remainingBalance > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openNewPaymentModal(invoice.id)}
                                    className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                                  >
                                    + Ajouter un versement partiel ou solder
                                  </button>
                                )}
                              </div>
                              {summary.sortedPayments.length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  Aucun versement enregistré pour cette facture.
                                </p>
                              ) : (
                                <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/70 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
                                  {summary.sortedPayments.map((p) => {
                                    const nature = getPaymentNatureLabel(p, invoice, payments);
                                    return (
                                      <div
                                        key={p.id}
                                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                                      >
                                        <div className="flex items-center gap-3">
                                          <span className="font-mono text-slate-500 tabular-nums">
                                            {formatDate(p.date, preferences.language)}
                                          </span>
                                          <span
                                            className={`rounded px-2 py-0.5 text-[11px] font-medium ${NATURE_STYLES[nature]}`}
                                          >
                                            {nature}
                                          </span>
                                          <span className="font-medium text-slate-800 dark:text-slate-200">
                                            {PAYMENT_METHOD_LABELS[p.method]}
                                          </span>
                                          {p.reference && (
                                            <span className="font-mono text-[11px] text-slate-400">
                                              Réf. {p.reference}
                                            </span>
                                          )}
                                          {p.notes && (
                                            <span className="text-slate-500 dark:text-slate-400">
                                              — {p.notes}
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-3">
                                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                            +{formatExactCurrency(p.amount, preferences.currency)}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => openEditPaymentModal(p)}
                                            aria-label="Modifier"
                                            className="text-slate-400 hover:text-indigo-600"
                                          >
                                            <Pencil className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setPendingDelete(p)}
                                            aria-label="Supprimer"
                                            className="text-slate-400 hover:text-rose-600"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ================= TAB 3: CLIENT BALANCES ================= */}
        {activeTab === 'clients' && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-5 py-3">Client</th>
                  <th className="px-4 py-3">Factures</th>
                  <th className="px-4 py-3 text-right">Total facturé</th>
                  <th className="px-4 py-3 text-right">Déjà réglé</th>
                  <th className="px-4 py-3 text-right">Solde restant</th>
                  <th className="px-4 py-3">Recouvrement</th>
                  <th className="px-4 py-3">Dernier paiement</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {clientBalances.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
                      Aucun compte client avec facture émise.
                    </td>
                  </tr>
                ) : (
                  clientBalances.map((client) => {
                    const openInvId = firstOpenInvoiceForClient(client.clientName, client.clientId);
                    return (
                      <tr
                        key={client.key}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {client.clientName}
                          </p>
                          {client.overdueBalance > 0 && (
                            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                              Dont {formatExactCurrency(client.overdueBalance, preferences.currency)} en retard
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {client.invoiceCount} émise{client.invoiceCount > 1 ? 's' : ''}
                          {client.openInvoiceCount > 0 && (
                            <span className="ml-1 text-amber-600 dark:text-amber-400">
                              ({client.openInvoiceCount} ouverte{client.openInvoiceCount > 1 ? 's' : ''})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {formatExactCurrency(client.totalBilledTTC, preferences.currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                          {formatExactCurrency(client.totalPaid, preferences.currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                          {client.remainingBalance === 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400">Soldé</span>
                          ) : (
                            <span
                              className={
                                client.overdueBalance > 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {formatExactCurrency(client.remainingBalance, preferences.currency)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  client.remainingBalance === 0
                                    ? 'bg-emerald-500'
                                    : client.overdueBalance > 0
                                    ? 'bg-rose-500'
                                    : 'bg-indigo-500'
                                }`}
                                style={{ width: `${client.progressPercent}%` }}
                              />
                            </div>
                            <span className="w-9 text-right font-mono text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                              {client.progressPercent}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {client.lastPaymentDate
                            ? formatDate(client.lastPaymentDate, preferences.language)
                            : '—'}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {openInvId ? (
                            <button
                              type="button"
                              onClick={() => openNewPaymentModal(openInvId)}
                              className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Encaisser
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              À jour
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment Modal */}
      <PaymentModal
        open={modalOpen}
        initialInvoiceId={modalInvoiceId}
        editingPayment={editingPayment}
        onClose={() => {
          setModalOpen(false);
          setEditingPayment(null);
        }}
      />

      {/* Invoice Preview Modal */}
      <AnimatePresence>
        {previewInvoice && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewInvoice(null)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 my-auto w-full max-w-3xl space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Aperçu — {previewInvoice.number}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {getInvoicePaymentSummary(previewInvoice, payments, today).remainingBalance > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = previewInvoice.id;
                        setPreviewInvoice(null);
                        openNewPaymentModal(targetId);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>Encaisser</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleExportPdf(previewInvoice)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Exporter PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewInvoice(null)}
                    aria-label="Fermer"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="max-h-[78vh] overflow-y-auto rounded-2xl shadow-xl">
                <InvoiceDocumentPreview
                  invoice={previewInvoice}
                  company={companyProfile}
                  currency={preferences.currency}
                  payments={payments.filter((p) => p.invoiceId === previewInvoice.id)}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Supprimer ce paiement ?"
        description={
          pendingDelete
            ? `Le règlement de ${formatExactCurrency(pendingDelete.amount, preferences.currency)} pour ${pendingDelete.invoiceNumber} sera supprimé et le solde restant de la facture sera recalculé automatiquement.`
            : ''
        }
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deletePayment(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
