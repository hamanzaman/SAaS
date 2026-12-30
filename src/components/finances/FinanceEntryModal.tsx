import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownLeft, ArrowUpRight, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EXPENSE_CATEGORIES, REVENUE_CATEGORIES } from '../../data/seedData';
import type {
  ExpenseCategory,
  FinanceEntry,
  FinanceEntryType,
  FinanceStatus,
  PaymentMethod,
  RevenueCategory,
} from '../../types';
import { getTodayIso, PAYMENT_METHOD_LABELS } from '../../utils/paymentMath';
import { roundCurrency } from '../../utils/quoteMath';

interface FinanceEntryModalProps {
  open: boolean;
  defaultType?: FinanceEntryType;
  editingEntry?: FinanceEntry | null;
  onClose: () => void;
}

export function FinanceEntryModal({
  open,
  defaultType = 'depense',
  editingEntry,
  onClose,
}: FinanceEntryModalProps) {
  const { preferences, addFinanceEntry, updateFinanceEntry, addToast } = useApp();

  const [type, setType] = useState<FinanceEntryType>(defaultType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RevenueCategory | ExpenseCategory>(
    defaultType === 'revenu' ? REVENUE_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
  );
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [method, setMethod] = useState<PaymentMethod>('virement');
  const [status, setStatus] = useState<FinanceStatus>('valide');
  const [counterparty, setCounterparty] = useState('');
  const [reference, setReference] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingEntry) {
      setType(editingEntry.type);
      setTitle(editingEntry.title);
      setCategory(editingEntry.category);
      setAmount(String(editingEntry.amount));
      setDate(editingEntry.date);
      setMethod(editingEntry.method);
      setStatus(editingEntry.status);
      setCounterparty(editingEntry.counterparty);
      setReference(editingEntry.reference ?? '');
      setRecurring(Boolean(editingEntry.recurring));
      setNotes(editingEntry.notes ?? '');
      return;
    }

    setType(defaultType);
    setTitle('');
    setCategory(defaultType === 'revenu' ? REVENUE_CATEGORIES[0] : EXPENSE_CATEGORIES[1]);
    setAmount('');
    setDate(getTodayIso());
    setMethod(defaultType === 'revenu' ? 'virement' : 'carte');
    setStatus('valide');
    setCounterparty('');
    setReference('');
    setRecurring(false);
    setNotes('');
  }, [defaultType, editingEntry, open]);

  const handleTypeSwitch = (nextType: FinanceEntryType) => {
    setType(nextType);
    setCategory(nextType === 'revenu' ? REVENUE_CATEGORIES[0] : EXPENSE_CATEGORIES[1]);
  };

  const categories = type === 'revenu' ? REVENUE_CATEGORIES : EXPENSE_CATEGORIES;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount.replace(',', '.'));
    if (!title.trim()) {
      addToast('Veuillez saisir un libellé.', 'error');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      addToast('Veuillez saisir un montant strictement positif.', 'error');
      return;
    }
    if (!counterparty.trim()) {
      addToast(
        type === 'revenu' ? 'Veuillez indiquer la source du revenu.' : 'Veuillez indiquer le fournisseur.',
        'error'
      );
      return;
    }

    const payload: Omit<FinanceEntry, 'id' | 'createdAt'> = {
      type,
      title: title.trim(),
      category,
      amount: roundCurrency(numericAmount),
      date: date || getTodayIso(),
      method,
      status,
      counterparty: counterparty.trim(),
      reference: reference.trim() || undefined,
      recurring,
      notes: notes.trim() || undefined,
    };

    if (editingEntry) {
      updateFinanceEntry(editingEntry.id, payload);
    } else {
      addFinanceEntry(payload);
    }
    onClose();
  };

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
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {editingEntry
                    ? 'Modifier l\'opération'
                    : type === 'revenu'
                    ? 'Ajouter un revenu complémentaire'
                    : 'Ajouter une dépense'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Les encaissements clients sont synchronisés automatiquement depuis Paiements.
                </p>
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

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              {/* Type toggle */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => handleTypeSwitch('revenu')}
                  className={`flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-all ${
                    type === 'revenu'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <ArrowDownLeft className="h-3.5 w-3.5" />
                  <span>Revenu</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeSwitch('depense')}
                  className={`flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-all ${
                    type === 'depense'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>Dépense</span>
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Libellé *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    type === 'revenu'
                      ? 'Ex : Atelier formation SEO, commission partenaire…'
                      : 'Ex : Abonnement Figma Pro, loyer bureau…'
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Catégorie
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RevenueCategory | ExpenseCategory)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Montant ({preferences.currency}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Ex : 650.00"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {type === 'revenu' ? 'Source / Client *' : 'Fournisseur / Bénéficiaire *'}
                  </label>
                  <input
                    type="text"
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    placeholder={type === 'revenu' ? 'Ex : Partenaire Webflow' : 'Ex : Figma, URSSAF…'}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Date *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Mode de règlement
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((k) => (
                      <option key={k} value={k}>
                        {PAYMENT_METHOD_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Statut
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as FinanceStatus)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="valide">{type === 'revenu' ? 'Encaissé' : 'Payée'}</option>
                    <option value="en_attente">En attente</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Référence (optionnel)
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Ex : SAAS-2026-12"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <label className="flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={recurring}
                    onChange={(e) => setRecurring(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Opération récurrente</span>
                </label>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Notes (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Précisions comptables, période couverte…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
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
                  className={`inline-flex h-10 items-center gap-2 rounded-xl px-5 text-sm font-medium text-white shadow-sm ${
                    type === 'revenu'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  <Save className="h-4 w-4" />
                  <span>{editingEntry ? 'Mettre à jour' : 'Enregistrer'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
