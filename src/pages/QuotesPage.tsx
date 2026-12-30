import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Receipt,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { QuoteDocumentPreview } from '../components/quotes/QuoteDocumentPreview';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { Quote, QuoteLineItem, QuoteStatus } from '../types';
import { formatCurrency, formatDate, generateId } from '../utils/format';
import {
  calculateLineTotalHT,
  calculateQuoteTotals,
  formatExactCurrency,
  getNextQuoteNumber,
} from '../utils/quoteMath';
import { exportQuoteToPdf } from '../utils/quotePdf';

const STATUS_META: Record<QuoteStatus, { label: string; className: string }> = {
  brouillon: {
    label: 'Brouillon',
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  envoye: {
    label: 'Envoyé',
    className: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
  },
  accepte: {
    label: 'Accepté',
    className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  refuse: {
    label: 'Refusé',
    className: 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
  },
};

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function QuotesPage() {
  const {
    quotes,
    clients,
    packs,
    companyProfile,
    preferences,
    addQuote,
    updateQuote,
    deleteQuote,
    duplicateQuote,
    updateQuoteStatus,
    convertQuoteToInvoice,
    setActiveSection,
    addToast,
    logActivity,
  } = useApp();
  const t = useTranslations(preferences.language);

  const [mode, setMode] = useState<'list' | 'editor'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | QuoteStatus>('all');
  const [previewQuote, setPreviewQuote] = useState<Quote | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Quote | null>(null);

  // Editor form state
  const [draft, setDraft] = useState<Omit<Quote, 'id' | 'createdAt'>>(() => ({
    number: getNextQuoteNumber(quotes.map((q) => q.number)),
    title: '',
    clientId: '',
    clientName: '',
    clientContact: '',
    clientEmail: '',
    clientAddress: '',
    issueDate: todayIso(),
    validUntil: addDaysIso(todayIso(), 30),
    status: 'brouillon',
    items: [
      {
        id: generateId('qi'),
        description: '',
        details: '',
        quantity: 1,
        unitPrice: 0,
        discountPercent: 0,
      },
    ],
    globalDiscountPercent: 0,
    taxRate: 20,
    paymentTerms: 'Acompte de 40 % à la signature, solde à la livraison (virement sous 30 jours).',
    notes: 'Devis valable 30 jours à compter de la date d\'émission.',
  }));

  // KPI calculations
  const kpis = useMemo(() => {
    let acceptedTTC = 0;
    let pendingTTC = 0;
    let acceptedCount = 0;
    let decidedCount = 0;

    for (const q of quotes) {
      const totals = calculateQuoteTotals(q.items, q.globalDiscountPercent, q.taxRate);
      if (q.status === 'accepte') {
        acceptedTTC += totals.totalTTC;
        acceptedCount += 1;
        decidedCount += 1;
      } else if (q.status === 'refuse') {
        decidedCount += 1;
      } else if (q.status === 'envoye') {
        pendingTTC += totals.totalTTC;
      }
    }

    const acceptanceRate = decidedCount > 0 ? Math.round((acceptedCount / decidedCount) * 100) : 0;
    return {
      totalCount: quotes.length,
      acceptedTTC,
      pendingTTC,
      acceptanceRate,
    };
  }, [quotes]);

  const filteredQuotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quotes.filter((quote) => {
      const matchesStatus = statusFilter === 'all' || quote.status === statusFilter;
      const matchesQuery =
        !q ||
        quote.number.toLowerCase().includes(q) ||
        quote.title.toLowerCase().includes(q) ||
        quote.clientName.toLowerCase().includes(q) ||
        quote.clientContact.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [quotes, searchQuery, statusFilter]);

  const draftTotals = useMemo(
    () => calculateQuoteTotals(draft.items, draft.globalDiscountPercent, draft.taxRate),
    [draft.globalDiscountPercent, draft.items, draft.taxRate]
  );

  // Open new quote editor
  const startNewQuote = () => {
    const issue = todayIso();
    setEditingId(null);
    setDraft({
      number: getNextQuoteNumber(quotes.map((q) => q.number)),
      title: '',
      clientId: '',
      clientName: '',
      clientContact: '',
      clientEmail: '',
      clientAddress: '',
      issueDate: issue,
      validUntil: addDaysIso(issue, 30),
      status: 'brouillon',
      items: [
        {
          id: generateId('qi'),
          description: '',
          details: '',
          quantity: 1,
          unitPrice: 0,
          discountPercent: 0,
        },
      ],
      globalDiscountPercent: 0,
      taxRate: 20,
      paymentTerms: 'Acompte de 40 % à la signature, solde à la livraison (virement sous 30 jours).',
      notes: 'Devis valable 30 jours à compter de la date d\'émission.',
    });
    setMode('editor');
  };

  // Open existing quote in editor
  const startEditQuote = (quote: Quote) => {
    setEditingId(quote.id);
    setDraft({
      number: quote.number,
      title: quote.title,
      clientId: quote.clientId ?? '',
      clientName: quote.clientName,
      clientContact: quote.clientContact,
      clientEmail: quote.clientEmail,
      clientAddress: quote.clientAddress ?? '',
      issueDate: quote.issueDate,
      validUntil: quote.validUntil,
      status: quote.status,
      items: quote.items.map((item) => ({ ...item })),
      globalDiscountPercent: quote.globalDiscountPercent,
      taxRate: quote.taxRate,
      paymentTerms: quote.paymentTerms,
      notes: quote.notes,
    });
    setPreviewQuote(null);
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
          id: generateId('qi'),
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
      id: generateId('qi'),
      description: pack.name,
      details: pack.features.slice(0, 3).join(', '),
      quantity: 1,
      unitPrice: pack.price,
      discountPercent: 0,
    };
    setDraft((d) => {
      const onlyEmptyPlaceholder =
        d.items.length === 1 && !d.items[0].description.trim() && d.items[0].unitPrice === 0;
      return {
        ...d,
        title: d.title || `Offre ${pack.shortName}`,
        items: onlyEmptyPlaceholder ? [newLine] : [...d.items, newLine],
      };
    });
    addToast(`Pack « ${pack.shortName} » ajouté au devis.`, 'info');
  };

  const removeLineItem = (lineId: string) => {
    setDraft((d) => ({
      ...d,
      items: d.items.length > 1 ? d.items.filter((i) => i.id !== lineId) : d.items,
    }));
  };

  const validateDraft = (): boolean => {
    if (!draft.clientName.trim()) {
      addToast('Veuillez sélectionner ou saisir le nom du client.', 'error');
      return false;
    }
    if (!draft.title.trim()) {
      addToast('Veuillez renseigner l\'objet du devis.', 'error');
      return false;
    }
    const validItems = draft.items.filter((i) => i.description.trim());
    if (validItems.length === 0) {
      addToast('Ajoutez au moins une ligne avec une désignation.', 'error');
      return false;
    }
    return true;
  };

  const handleSaveDraft = (exportAfter = false) => {
    if (!validateDraft()) return;
    const cleanItems = draft.items.filter((i) => i.description.trim());
    const payload = {
      ...draft,
      clientName: draft.clientName.trim(),
      clientContact: draft.clientContact.trim(),
      clientEmail: draft.clientEmail.trim(),
      clientAddress: draft.clientAddress?.trim() || '',
      title: draft.title.trim(),
      items: cleanItems,
    };

    if (editingId) {
      updateQuote(editingId, payload);
      if (exportAfter) {
        exportQuoteToPdf({ ...payload, id: editingId, createdAt: '' }, companyProfile, preferences.currency);
        logActivity('report_exported', 'Devis PDF exporté', `${payload.number} téléchargé en PDF.`);
        addToast(`PDF ${payload.number} téléchargé.`);
      }
    } else {
      const created = addQuote(payload);
      setEditingId(created.id);
      if (exportAfter) {
        exportQuoteToPdf(created, companyProfile, preferences.currency);
        logActivity('report_exported', 'Devis PDF exporté', `${created.number} téléchargé en PDF.`);
        addToast(`PDF ${created.number} téléchargé.`);
      }
    }
    if (!exportAfter) {
      setMode('list');
    }
  };

  const handleExportSinglePdf = (quote: Quote) => {
    try {
      exportQuoteToPdf(quote, companyProfile, preferences.currency);
      logActivity('report_exported', 'Devis PDF exporté', `${quote.number} téléchargé en PDF.`);
      addToast(`Devis ${quote.number} exporté en PDF.`);
    } catch {
      addToast('Erreur lors de la génération du PDF.', 'error');
    }
  };

  // ======================== EDITOR VIEW ========================
  if (mode === 'editor') {
    return (
      <div className="space-y-6">
        {/* Editor Header Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              aria-label="Retour à la liste"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                {editingId ? `Modifier ${draft.number}` : `Nouveau devis · ${draft.number}`}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Calcul automatique HT, remises, TVA et TTC avec aperçu PDF en direct.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSaveDraft(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-4 w-4" />
              <span>Enregistrer & PDF</span>
            </button>
            <button
              type="button"
              onClick={() => handleSaveDraft(false)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              <span>{t.save}</span>
            </button>
          </div>
        </div>

        {/* Split Editor + Live Preview */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left Form Column */}
          <div className="space-y-6 xl:col-span-7">
            {/* General Info & Client */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Informations générales & destinataire
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Numéro de devis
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
                      setDraft((d) => ({ ...d, status: e.target.value as QuoteStatus }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="brouillon">Brouillon</option>
                    <option value="envoye">Envoyé</option>
                    <option value="accepte">Accepté</option>
                    <option value="refuse">Refusé</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Client existant (optionnel)
                  </label>
                  <select
                    value={draft.clientId ?? ''}
                    onChange={(e) => handleSelectClient(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Prospect / Saisie libre</option>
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
                  Objet du devis *
                </label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="Ex : Refonte e-commerce & stratégie SEO"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Entreprise / Client *
                  </label>
                  <input
                    type="text"
                    value={draft.clientName}
                    onChange={(e) => setDraft((d) => ({ ...d, clientName: e.target.value }))}
                    placeholder="Maison Valmont"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Contact principal
                  </label>
                  <input
                    type="text"
                    value={draft.clientContact}
                    onChange={(e) => setDraft((d) => ({ ...d, clientContact: e.target.value }))}
                    placeholder="Claire Valmont"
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
                    placeholder="contact@entreprise.fr"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Adresse de facturation
                  </label>
                  <input
                    type="text"
                    value={draft.clientAddress ?? ''}
                    onChange={(e) => setDraft((d) => ({ ...d, clientAddress: e.target.value }))}
                    placeholder="18 Avenue Montaigne, 75008 Paris"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                      Valable jusqu'au
                    </label>
                    <div className="flex items-center gap-1.5">
                      {[15, 30, 60].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({ ...d, validUntil: addDaysIso(d.issueDate, days) }))
                          }
                          className="rounded px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                        >
                          +{days}j
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="date"
                    value={draft.validUntil}
                    onChange={(e) => setDraft((d) => ({ ...d, validUntil: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </section>

            {/* Line Items Builder */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Prestations & tarification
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
                          placeholder="Désignation de la prestation *"
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={item.details ?? ''}
                          onChange={(e) => updateLineItem(item.id, { details: e.target.value })}
                          placeholder="Détails complémentaires (optionnel)"
                          className="h-8 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-600 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => removeLineItem(item.id)}
                        disabled={draft.items.length === 1}
                        aria-label="Supprimer cette ligne"
                        className="mt-1 rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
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
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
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
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] text-slate-500">Remise (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={item.discountPercent}
                          onChange={(e) =>
                            updateLineItem(item.id, {
                              discountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                            })
                          }
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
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

              {/* Global Discount & VAT */}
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
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Taux de TVA
                  </label>
                  <select
                    value={draft.taxRate}
                    onChange={(e) => setDraft((d) => ({ ...d, taxRate: Number(e.target.value) }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                  >
                    <option value={20}>20 % (Standard)</option>
                    <option value={10}>10 % (Intermédiaire)</option>
                    <option value={5.5}>5,5 % (Réduit)</option>
                    <option value={0}>0 % (Exonéré)</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end rounded-xl bg-slate-50 px-4 py-2 text-right dark:bg-slate-800/70">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Net à payer TTC
                  </span>
                  <span className="font-mono text-base font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {formatExactCurrency(draftTotals.totalTTC, preferences.currency)}
                  </span>
                </div>
              </div>
            </section>

            {/* Conditions & Notes */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Conditions & mentions
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Conditions de règlement
                  </label>
                  <textarea
                    rows={2}
                    value={draft.paymentTerms}
                    onChange={(e) => setDraft((d) => ({ ...d, paymentTerms: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Remarques / Notes légales
                  </label>
                  <textarea
                    rows={2}
                    value={draft.notes}
                    onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right Live Preview Column */}
          <div className="xl:col-span-5">
            <div className="xl:sticky xl:top-20 space-y-3">
              <div className="flex items-center justify-between px-1">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Aperçu en temps réel du document
                </p>
                <span className="text-[11px] text-slate-400">Format A4</span>
              </div>
              <QuoteDocumentPreview
                quote={draft}
                company={companyProfile}
                currency={preferences.currency}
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
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.quotesTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.quotesSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={startNewQuote}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Nouveau devis</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total des devis</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter value={kpis.totalCount} />
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <FileText className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Acceptés (TTC)</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter
                value={kpis.acceptedTTC}
                format={(v) => formatCurrency(v, preferences.currency)}
              />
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
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Taux d'acceptation</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter value={kpis.acceptanceRate} format={(v) => `${v} %`} />
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400">
            <Download className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Quotes Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par numéro, client, objet…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            {(['all', 'brouillon', 'envoye', 'accepte', 'refuse'] as const).map((status) => (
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
                {status === 'all' ? t.all : STATUS_META[status].label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                <th className="px-5 py-3">N° Devis</th>
                <th className="px-4 py-3">Client & Objet</th>
                <th className="px-4 py-3">Émission / Validité</th>
                <th className="px-4 py-3 text-right">Total HT</th>
                <th className="px-4 py-3 text-right">Total TTC</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredQuotes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
                      <FileText className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Aucun devis trouvé
                      </p>
                      <button
                        type="button"
                        onClick={startNewQuote}
                        className="mt-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                      >
                        + Créer votre premier devis
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredQuotes.map((quote) => {
                  const totals = calculateQuoteTotals(
                    quote.items,
                    quote.globalDiscountPercent,
                    quote.taxRate
                  );
                  return (
                    <tr
                      key={quote.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewQuote(quote)}
                          className="hover:underline"
                        >
                          {quote.number}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {quote.clientName}
                        </p>
                        <p className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                          {quote.title}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        <p>{formatDate(quote.issueDate, preferences.language)}</p>
                        <p className="text-[11px] text-slate-400">
                          Valable : {formatDate(quote.validUntil, preferences.language)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatExactCurrency(totals.totalHT, preferences.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {formatExactCurrency(totals.totalTTC, preferences.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={quote.status}
                          onChange={(e) =>
                            updateQuoteStatus(quote.id, e.target.value as QuoteStatus)
                          }
                          aria-label={`Statut du devis ${quote.number}`}
                          className={`rounded-md border-0 px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                            STATUS_META[quote.status].className
                          }`}
                        >
                          <option value="brouillon">Brouillon</option>
                          <option value="envoye">Envoyé</option>
                          <option value="accepte">Accepté</option>
                          <option value="refuse">Refusé</option>
                        </select>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => setPreviewQuote(quote)}
                            title="Aperçu"
                            aria-label={`Aperçu ${quote.number}`}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportSinglePdf(quote)}
                            title="Exporter en PDF"
                            aria-label={`Exporter PDF ${quote.number}`}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditQuote(quote)}
                            title={t.edit}
                            aria-label={`Modifier ${quote.number}`}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateQuote(quote.id)}
                            title="Dupliquer"
                            aria-label={`Dupliquer ${quote.number}`}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const inv = convertQuoteToInvoice(quote.id);
                              if (inv) setActiveSection('invoices');
                            }}
                            title="Convertir en facture"
                            aria-label={`Convertir ${quote.number} en facture`}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-emerald-50 hover:text-emerald-600 dark:text-slate-400 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-400"
                          >
                            <Receipt className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(quote)}
                            title={t.delete}
                            aria-label={`Supprimer ${quote.number}`}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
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
        {previewQuote && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewQuote(null)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 my-auto w-full max-w-3xl space-y-3"
            >
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Aperçu — {previewQuote.number}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEditQuote(previewQuote)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{t.edit}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const inv = convertQuoteToInvoice(previewQuote.id);
                      setPreviewQuote(null);
                      if (inv) setActiveSection('invoices');
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    <span>Facturer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportSinglePdf(previewQuote)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Exporter PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewQuote(null)}
                    aria-label="Fermer"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="max-h-[78vh] overflow-y-auto rounded-2xl shadow-xl">
                <QuoteDocumentPreview
                  quote={previewQuote}
                  company={companyProfile}
                  currency={preferences.currency}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Supprimer ce devis ?"
        description={
          pendingDelete
            ? `Le devis ${pendingDelete.number} (${pendingDelete.clientName}) sera supprimé définitivement.`
            : ''
        }
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteQuote(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
