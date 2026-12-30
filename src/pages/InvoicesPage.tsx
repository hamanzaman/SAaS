import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Receipt,
  Save,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { InvoiceDocumentPreview } from '../components/invoices/InvoiceDocumentPreview';
import { PaymentModal } from '../components/payments/PaymentModal';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { Invoice, InvoiceStatus, PaymentMethod, QuoteLineItem } from '../types';
import { downloadCsv, formatCurrency, formatDate, generateId } from '../utils/format';
import { exportInvoiceToPdf } from '../utils/invoicePdf';
import { getInvoicePaymentSummary } from '../utils/paymentMath';
import {
  calculateLineTotalHT,
  calculateQuoteTotals,
  formatExactCurrency,
  getNextInvoiceNumber,
  roundCurrency,
} from '../utils/quoteMath';

const STATUS_META: Record<InvoiceStatus, { label: string; className: string }> = {
  brouillon: {
    label: 'Brouillon',
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  envoyee: {
    label: 'Envoyée',
    className: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
  },
  partielle: {
    label: 'Partielle',
    className: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
  },
  payee: {
    label: 'Payée',
    className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  en_retard: {
    label: 'En retard',
    className: 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
  },
  annulee: {
    label: 'Annulée',
    className: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  },
};

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export function InvoicesPage() {
  const {
    invoices,
    payments,
    clients,
    packs,
    quotes,
    companyProfile,
    preferences,
    addInvoice,
    updateInvoice,
    deleteInvoice,
    duplicateInvoice,
    updateInvoiceStatus,
    addToast,
    logActivity,
  } = useApp();
  const t = useTranslations(preferences.language);
  const today = useMemo(() => todayIso(), []);

  const [mode, setMode] = useState<'list' | 'editor'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Invoice | null>(null);
  const [paymentModalInvoiceId, setPaymentModalInvoiceId] = useState<string | null>(null);

  const [draft, setDraft] = useState<Omit<Invoice, 'id' | 'createdAt'>>(() => ({
    number: getNextInvoiceNumber(invoices.map((i) => i.number)),
    title: '',
    clientId: '',
    clientName: '',
    clientContact: '',
    clientEmail: '',
    clientAddress: '',
    quoteNumber: '',
    issueDate: todayIso(),
    dueDate: addDaysIso(todayIso(), 30),
    paidDate: '',
    paymentMethod: 'virement',
    status: 'brouillon',
    items: [
      {
        id: generateId('ii'),
        description: '',
        details: '',
        quantity: 1,
        unitPrice: 0,
        discountPercent: 0,
      },
    ],
    globalDiscountPercent: 0,
    taxRate: 20,
    paymentTerms: 'Virement bancaire sous 30 jours à réception de facture.',
    notes: 'Merci pour votre confiance.',
  }));

  // KPI metrics using real recorded payments & remaining balances
  const kpis = useMemo(() => {
    let billedTTC = 0;
    let paidTTC = 0;
    let pendingTTC = 0;
    let overdueTTC = 0;
    let overdueCount = 0;
    let totalTaxCollected = 0;

    for (const inv of invoices) {
      if (inv.status === 'annulee') continue;
      const totals = calculateQuoteTotals(inv.items, inv.globalDiscountPercent, inv.taxRate);
      const summary = getInvoicePaymentSummary(inv, payments, today);
      billedTTC = roundCurrency(billedTTC + totals.totalTTC);
      paidTTC = roundCurrency(paidTTC + summary.paidAmount);

      if (totals.totalTTC > 0 && summary.paidAmount > 0) {
        const collectedRatio = Math.min(1, summary.paidAmount / totals.totalTTC);
        totalTaxCollected = roundCurrency(totalTaxCollected + totals.taxAmount * collectedRatio);
      }

      if (summary.isOverdue) {
        overdueTTC = roundCurrency(overdueTTC + summary.remainingBalance);
        overdueCount += 1;
      } else if (inv.status !== 'brouillon' && summary.remainingBalance > 0) {
        pendingTTC = roundCurrency(pendingTTC + summary.remainingBalance);
      }
    }

    return { billedTTC, paidTTC, pendingTTC, overdueTTC, overdueCount, totalTaxCollected };
  }, [invoices, payments, today]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
      const matchesQuery =
        !q ||
        inv.number.toLowerCase().includes(q) ||
        inv.title.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        (inv.quoteNumber ?? '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [invoices, searchQuery, statusFilter]);

  const draftTotals = useMemo(
    () => calculateQuoteTotals(draft.items, draft.globalDiscountPercent, draft.taxRate),
    [draft.globalDiscountPercent, draft.items, draft.taxRate]
  );

  const startNewInvoice = () => {
    const issue = todayIso();
    setEditingId(null);
    setDraft({
      number: getNextInvoiceNumber(invoices.map((i) => i.number)),
      title: '',
      clientId: '',
      clientName: '',
      clientContact: '',
      clientEmail: '',
      clientAddress: '',
      quoteNumber: '',
      issueDate: issue,
      dueDate: addDaysIso(issue, 30),
      paidDate: '',
      paymentMethod: 'virement',
      status: 'brouillon',
      items: [
        {
          id: generateId('ii'),
          description: '',
          details: '',
          quantity: 1,
          unitPrice: 0,
          discountPercent: 0,
        },
      ],
      globalDiscountPercent: 0,
      taxRate: 20,
      paymentTerms: 'Virement bancaire sous 30 jours à réception de facture.',
      notes: 'Merci pour votre confiance.',
    });
    setMode('editor');
  };

  const startEditInvoice = (inv: Invoice) => {
    setEditingId(inv.id);
    setDraft({
      number: inv.number,
      title: inv.title,
      clientId: inv.clientId ?? '',
      clientName: inv.clientName,
      clientContact: inv.clientContact,
      clientEmail: inv.clientEmail,
      clientAddress: inv.clientAddress ?? '',
      quoteNumber: inv.quoteNumber ?? '',
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      paidDate: inv.paidDate ?? '',
      paymentMethod: inv.paymentMethod,
      status: inv.status,
      items: inv.items.map((item) => ({ ...item })),
      globalDiscountPercent: inv.globalDiscountPercent,
      taxRate: inv.taxRate,
      paymentTerms: inv.paymentTerms,
      notes: inv.notes,
    });
    setPreviewInvoice(null);
    setMode('editor');
  };

  const handleSelectClient = (clientId: string) => {
    const client = clients.find((c) => c.id === clientId);
    if (!client) {
      setDraft((d) => ({ ...d, clientId: '' }));
      return;
    }
    setDraft((d) => ({
      ...d,
      clientId: client.id,
      clientName: client.companyName,
      clientContact: client.contactName,
      clientEmail: client.email,
    }));
  };

  const handleImportQuote = (quoteId: string) => {
    const quote = quotes.find((q) => q.id === quoteId);
    if (!quote) return;
    setDraft((d) => ({
      ...d,
      title: quote.title,
      clientId: quote.clientId ?? '',
      clientName: quote.clientName,
      clientContact: quote.clientContact,
      clientEmail: quote.clientEmail,
      clientAddress: quote.clientAddress ?? '',
      quoteNumber: quote.number,
      items: quote.items.map((item) => ({ ...item, id: generateId('ii') })),
      globalDiscountPercent: quote.globalDiscountPercent,
      taxRate: quote.taxRate,
      paymentTerms: quote.paymentTerms,
      notes: quote.notes,
    }));
    addToast(`Données importées depuis le devis ${quote.number}.`, 'info');
  };

  const updateLineItem = (lineId: string, patch: Partial<QuoteLineItem>) => {
    setDraft((d) => ({
      ...d,
      items: d.items.map((item) => (item.id === lineId ? { ...item, ...patch } : item)),
    }));
  };

  const addEmptyLine = () => {
    setDraft((d) => ({
      ...d,
      items: [
        ...d.items,
        {
          id: generateId('ii'),
          description: '',
          details: '',
          quantity: 1,
          unitPrice: 0,
          discountPercent: 0,
        },
      ],
    }));
  };

  const addPackAsLine = (packId: string) => {
    const pack = packs.find((p) => p.id === packId);
    if (!pack) return;
    const newLine: QuoteLineItem = {
      id: generateId('ii'),
      description: pack.name,
      details: pack.features.slice(0, 3).join(', '),
      quantity: 1,
      unitPrice: pack.price,
      discountPercent: 0,
    };
    setDraft((d) => {
      const onlyPlaceholder =
        d.items.length === 1 && !d.items[0].description.trim() && d.items[0].unitPrice === 0;
      return {
        ...d,
        title: d.title || `Facturation ${pack.shortName}`,
        items: onlyPlaceholder ? [newLine] : [...d.items, newLine],
      };
    });
    addToast(`Pack « ${pack.shortName} » ajouté à la facture.`, 'info');
  };

  const removeLineItem = (lineId: string) => {
    setDraft((d) => ({
      ...d,
      items: d.items.length > 1 ? d.items.filter((i) => i.id !== lineId) : d.items,
    }));
  };

  const handleSave = (exportAfter = false) => {
    if (!draft.clientName.trim()) {
      addToast('Veuillez sélectionner ou saisir le nom du client.', 'error');
      return;
    }
    if (!draft.title.trim()) {
      addToast('Veuillez renseigner l\'objet de la facture.', 'error');
      return;
    }
    const cleanItems = draft.items.filter((i) => i.description.trim());
    if (cleanItems.length === 0) {
      addToast('Ajoutez au moins une ligne de prestation.', 'error');
      return;
    }

    const payload: Omit<Invoice, 'id' | 'createdAt'> = {
      ...draft,
      clientName: draft.clientName.trim(),
      clientContact: draft.clientContact.trim(),
      clientEmail: draft.clientEmail.trim(),
      clientAddress: draft.clientAddress?.trim() || '',
      quoteNumber: draft.quoteNumber?.trim() || undefined,
      paidDate: draft.status === 'payee' ? draft.paidDate || todayIso() : undefined,
      title: draft.title.trim(),
      items: cleanItems,
    };

    if (editingId) {
      updateInvoice(editingId, payload);
      if (exportAfter) {
        const invPayments = payments.filter((p) => p.invoiceId === editingId);
        exportInvoiceToPdf(
          { ...payload, id: editingId, createdAt: '' },
          companyProfile,
          preferences.currency,
          invPayments
        );
        logActivity('report_exported', 'Facture PDF exportée', `${payload.number} téléchargée en PDF.`);
        addToast(`PDF ${payload.number} téléchargé.`);
      }
    } else {
      const created = addInvoice(payload);
      setEditingId(created.id);
      if (exportAfter) {
        exportInvoiceToPdf(created, companyProfile, preferences.currency, []);
        logActivity('report_exported', 'Facture PDF exportée', `${created.number} téléchargée en PDF.`);
        addToast(`PDF ${created.number} téléchargé.`);
      }
    }
    if (!exportAfter) setMode('list');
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

  const handleExportCsv = () => {
    downloadCsv(
      `factures-expert-digital-${today}.csv`,
      ['Numéro', 'Client', 'Objet', 'Émission', 'Échéance', 'Statut', 'Total HT', 'TVA', 'Total TTC', 'Déjà payé', 'Solde restant'],
      filteredInvoices.map((inv) => {
        const totals = calculateQuoteTotals(inv.items, inv.globalDiscountPercent, inv.taxRate);
        const summary = getInvoicePaymentSummary(inv, payments, today);
        return [
          inv.number,
          inv.clientName,
          inv.title,
          inv.issueDate,
          inv.dueDate,
          STATUS_META[inv.status].label,
          totals.totalHT.toFixed(2),
          totals.taxAmount.toFixed(2),
          totals.totalTTC.toFixed(2),
          summary.paidAmount.toFixed(2),
          summary.remainingBalance.toFixed(2),
        ];
      })
    );
    addToast('Journal de facturation exporté en CSV.');
  };

  // ======================== EDITOR VIEW ========================
  if (mode === 'editor') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMode('list')}
              aria-label="Retour à la liste"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                {editingId ? `Modifier ${draft.number}` : `Nouvelle facture · ${draft.number}`}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Numérotation automatique, TVA, statut de paiement et export PDF en direct.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-4 w-4" />
              <span>Enregistrer & PDF</span>
            </button>
            <button
              type="button"
              onClick={() => handleSave(false)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              <span>{t.save}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left Form */}
          <div className="space-y-6 xl:col-span-7">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Informations & destinataire
                </h2>
                {quotes.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleImportQuote(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    aria-label="Importer depuis un devis"
                    className="h-8 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-medium text-indigo-700 focus:outline-none dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
                  >
                    <option value="">Importer depuis un devis…</option>
                    {quotes.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.number} — {q.clientName}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Numéro de facture
                  </label>
                  <input
                    type="text"
                    value={draft.number}
                    onChange={(e) => setDraft((d) => ({ ...d, number: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Statut
                  </label>
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        status: e.target.value as InvoiceStatus,
                        paidDate: e.target.value === 'payee' ? d.paidDate || todayIso() : '',
                      }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="brouillon">Brouillon</option>
                    <option value="envoyee">Envoyée</option>
                    <option value="partielle">Partielle</option>
                    <option value="payee">Payée</option>
                    <option value="en_retard">En retard</option>
                    <option value="annulee">Annulée</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Client existant
                  </label>
                  <select
                    value={draft.clientId ?? ''}
                    onChange={(e) => handleSelectClient(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Saisie libre</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4">
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Objet de la facture *
                </label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="Ex : Accompagnement SEO mensuel"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Client / Société *
                  </label>
                  <input
                    type="text"
                    value={draft.clientName}
                    onChange={(e) => setDraft((d) => ({ ...d, clientName: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Contact
                  </label>
                  <input
                    type="text"
                    value={draft.clientContact}
                    onChange={(e) => setDraft((d) => ({ ...d, clientContact: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Email
                  </label>
                  <input
                    type="email"
                    value={draft.clientEmail}
                    onChange={(e) => setDraft((d) => ({ ...d, clientEmail: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Mode de paiement
                  </label>
                  <select
                    value={draft.paymentMethod}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, paymentMethod: e.target.value as PaymentMethod }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="virement">Virement bancaire</option>
                    <option value="carte">Carte bancaire</option>
                    <option value="prelevement">Prélèvement automatique</option>
                    <option value="cheque">Chèque</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Date d'émission
                  </label>
                  <input
                    type="date"
                    value={draft.issueDate}
                    onChange={(e) => setDraft((d) => ({ ...d, issueDate: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Échéance
                    </label>
                    <div className="flex items-center gap-1">
                      {[15, 30, 45].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({ ...d, dueDate: addDaysIso(d.issueDate, days) }))
                          }
                          className="rounded px-1 py-0.5 text-[10px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400"
                        >
                          +{days}j
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="date"
                    value={draft.dueDate}
                    onChange={(e) => setDraft((d) => ({ ...d, dueDate: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Date de paiement
                  </label>
                  <input
                    type="date"
                    disabled={draft.status !== 'payee'}
                    value={draft.paidDate ?? ''}
                    onChange={(e) => setDraft((d) => ({ ...d, paidDate: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </section>

            {/* Line Items */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Lignes facturées
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        addPackAsLine(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    aria-label="Importer un pack"
                    className="h-8 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-medium text-indigo-700 focus:outline-none dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
                  >
                    <option value="">+ Importer un pack</option>
                    {packs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortName} ({formatCurrency(p.price, preferences.currency)})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={addEmptyLine}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Ajouter ligne</span>
                  </button>
                </div>
              </div>

              <div className="space-y-4 divide-y divide-slate-100 dark:divide-slate-800">
                {draft.items.map((item, idx) => (
                  <div key={item.id} className={idx === 0 ? '' : 'pt-4'}>
                    <div className="flex items-start gap-2">
                      <div className="flex-1 space-y-2">
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            updateLineItem(item.id, { description: e.target.value })
                          }
                          placeholder="Désignation *"
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={item.details ?? ''}
                          onChange={(e) => updateLineItem(item.id, { details: e.target.value })}
                          placeholder="Détails (optionnel)"
                          className="h-8 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-600 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLineItem(item.id)}
                        disabled={draft.items.length === 1}
                        aria-label="Supprimer cette ligne"
                        className="mt-1 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-500">Quantité</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={item.quantity}
                          onChange={(e) =>
                            updateLineItem(item.id, { quantity: Number(e.target.value) || 0 })
                          }
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-500">
                          P.U. HT ({preferences.currency})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="10"
                          value={item.unitPrice}
                          onChange={(e) =>
                            updateLineItem(item.id, { unitPrice: Number(e.target.value) || 0 })
                          }
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-500">Remise (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={item.discountPercent}
                          onChange={(e) =>
                            updateLineItem(item.id, {
                              discountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                            })
                          }
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                        />
                      </div>
                      <div className="flex flex-col justify-end text-right">
                        <span className="text-[11px] text-slate-400">Total HT</span>
                        <span className="flex h-9 items-center justify-end font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatExactCurrency(calculateLineTotalHT(item), preferences.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 dark:border-slate-800 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Remise globale (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={draft.globalDiscountPercent}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        globalDiscountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Taux de TVA
                  </label>
                  <select
                    value={draft.taxRate}
                    onChange={(e) => setDraft((d) => ({ ...d, taxRate: Number(e.target.value) }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                  >
                    <option value={20}>20 % (Standard)</option>
                    <option value={10}>10 % (Intermédiaire)</option>
                    <option value={5.5}>5,5 % (Réduit)</option>
                    <option value={0}>0 % (Exonéré)</option>
                  </select>
                </div>
                <div className="flex flex-col justify-end rounded-xl bg-slate-50 px-4 py-2 text-right dark:bg-slate-800/70">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Total TTC
                  </span>
                  <span className="font-mono text-base font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {formatExactCurrency(draftTotals.totalTTC, preferences.currency)}
                  </span>
                </div>
              </div>
            </section>

            {/* Conditions */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Conditions de paiement
                  </label>
                  <textarea
                    rows={2}
                    value={draft.paymentTerms}
                    onChange={(e) => setDraft((d) => ({ ...d, paymentTerms: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Mentions & notes
                  </label>
                  <textarea
                    rows={2}
                    value={draft.notes}
                    onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right Live Preview */}
          <div className="xl:col-span-5">
            <div className="xl:sticky xl:top-20 space-y-3">
              <div className="flex items-center justify-between px-1">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Aperçu en temps réel de la facture
                </p>
                <span className="text-[11px] text-slate-400">Format A4</span>
              </div>
              <InvoiceDocumentPreview
                invoice={draft}
                company={companyProfile}
                currency={preferences.currency}
                payments={editingId ? payments.filter((p) => p.invoiceId === editingId) : []}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ======================== LIST VIEW ========================
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.invoicesTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.invoicesSubtitle}</p>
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
            onClick={startNewInvoice}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Nouvelle facture</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total facturé (TTC)</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter
                value={kpis.billedTTC}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <Receipt className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Encaissé (TTC)</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter
                value={kpis.paidTTC}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              TVA collectée : {formatCurrency(kpis.totalTaxCollected, preferences.currency)}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">En attente (TTC)</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter
                value={kpis.pendingTTC}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">En retard (TTC)</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-rose-600 dark:text-rose-400">
              <AnimatedCounter
                value={kpis.overdueTTC}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              {kpis.overdueCount} facture(s) à relancer
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Invoices Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher N°, client, devis…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            {(['all', 'brouillon', 'envoyee', 'partielle', 'payee', 'en_retard', 'annulee'] as const).map(
              (status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {status === 'all' ? t.all : STATUS_META[status].label}
                </button>
              )
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                <th className="px-5 py-3">N° Facture</th>
                <th className="px-4 py-3">Client & Objet</th>
                <th className="px-4 py-3">Émission / Échéance</th>
                <th className="px-4 py-3 text-right">Total TTC</th>
                <th className="px-4 py-3">Payé / Reste dû</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
                      <Receipt className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Aucune facture trouvée
                      </p>
                      <button
                        type="button"
                        onClick={startNewInvoice}
                        className="mt-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                      >
                        + Créer une facture
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const totals = calculateQuoteTotals(
                    inv.items,
                    inv.globalDiscountPercent,
                    inv.taxRate
                  );
                  const summary = getInvoicePaymentSummary(inv, payments, today);
                  const isLate = summary.isOverdue;
                  return (
                    <tr
                      key={inv.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewInvoice(inv)}
                          className="font-mono text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400 tabular-nums"
                        >
                          {inv.number}
                        </button>
                        {inv.quoteNumber && (
                          <p className="font-mono text-[10px] text-slate-400 tabular-nums">
                            Réf. {inv.quoteNumber}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {inv.clientName}
                        </p>
                        <p className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                          {inv.title}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">
                        <p className="text-slate-600 dark:text-slate-400">
                          {formatDate(inv.issueDate, preferences.language)}
                        </p>
                        <p
                          className={`text-[11px] ${
                            isLate
                              ? 'font-semibold text-rose-600 dark:text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          Éch. {formatDate(inv.dueDate, preferences.language)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatExactCurrency(totals.totalTTC, preferences.currency)}
                        <p className="font-normal text-[10px] text-slate-400">
                          HT {formatExactCurrency(totals.totalHT, preferences.currency)}
                        </p>
                      </td>
                      <td className="px-4 py-3 min-w-[165px]">
                        {inv.status === 'annulee' ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                              <span className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
                                {formatExactCurrency(summary.paidAmount, preferences.currency)}
                              </span>
                              <span
                                className={`font-mono font-semibold ${
                                  summary.remainingBalance === 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : isLate
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {summary.remainingBalance === 0
                                  ? 'Soldée'
                                  : `Reste ${formatExactCurrency(summary.remainingBalance, preferences.currency)}`}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  summary.remainingBalance === 0
                                    ? 'bg-emerald-500'
                                    : isLate
                                    ? 'bg-rose-500'
                                    : summary.isPartiallyPaid
                                    ? 'bg-amber-500'
                                    : 'bg-slate-300 dark:bg-slate-600'
                                }`}
                                style={{ width: `${summary.progressPercent}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={inv.status}
                          onChange={(e) =>
                            updateInvoiceStatus(inv.id, e.target.value as InvoiceStatus)
                          }
                          aria-label={`Statut de ${inv.number}`}
                          className={`rounded-md border-0 px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                            STATUS_META[inv.status].className
                          }`}
                        >
                          <option value="brouillon">Brouillon</option>
                          <option value="envoyee">Envoyée</option>
                          <option value="partielle">Partielle</option>
                          <option value="payee">Payée</option>
                          <option value="en_retard">En retard</option>
                          <option value="annulee">Annulée</option>
                        </select>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-0.5">
                          {inv.status !== 'annulee' && summary.remainingBalance > 0 && (
                            <button
                              type="button"
                              onClick={() => setPaymentModalInvoiceId(inv.id)}
                              title="Enregistrer un paiement"
                              aria-label={`Encaisser ${inv.number}`}
                              className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60"
                            >
                              <Wallet className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPreviewInvoice(inv)}
                            title="Aperçu"
                            aria-label={`Aperçu ${inv.number}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportPdf(inv)}
                            title="Exporter en PDF"
                            aria-label={`Exporter PDF ${inv.number}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950/60"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditInvoice(inv)}
                            title={t.edit}
                            aria-label={`Modifier ${inv.number}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950/60"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateInvoice(inv.id)}
                            title="Dupliquer"
                            aria-label={`Dupliquer ${inv.number}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(inv)}
                            title={t.delete}
                            aria-label={`Supprimer ${inv.number}`}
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
      </div>

      {/* Preview Modal */}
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
                  {previewInvoice.status !== 'payee' && previewInvoice.status !== 'annulee' && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = previewInvoice.id;
                        setPreviewInvoice(null);
                        setPaymentModalInvoiceId(targetId);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>Encaisser</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startEditInvoice(previewInvoice)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{t.edit}</span>
                  </button>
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

      <PaymentModal
        open={Boolean(paymentModalInvoiceId)}
        initialInvoiceId={paymentModalInvoiceId ?? undefined}
        onClose={() => setPaymentModalInvoiceId(null)}
      />

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Supprimer cette facture ?"
        description={
          pendingDelete
            ? `La facture ${pendingDelete.number} (${pendingDelete.clientName}) et ses paiements associés seront supprimés définitivement.`
            : ''
        }
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteInvoice(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
