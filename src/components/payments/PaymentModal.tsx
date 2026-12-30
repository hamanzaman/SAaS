import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, CreditCard, Save, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { ClientPayment, Invoice, PaymentMethod } from '../../types';
import { getInvoicePaymentSummary, getTodayIso, PAYMENT_METHOD_LABELS } from '../../utils/paymentMath';
import { formatExactCurrency, roundCurrency } from '../../utils/quoteMath';

interface PaymentModalProps {
  open: boolean;
  initialInvoiceId?: string;
  editingPayment?: ClientPayment | null;
  onClose: () => void;
  onSaved?: (invoiceId: string) => void;
}

export function PaymentModal({
  open,
  initialInvoiceId,
  editingPayment,
  onClose,
  onSaved,
}: PaymentModalProps) {
  const { invoices, payments, preferences, addPayment, updatePayment, addToast } = useApp();

  const payableInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (inv.status === 'annulee') return false;
      if (editingPayment && inv.id === editingPayment.invoiceId) return true;
      const summary = getInvoicePaymentSummary(inv, payments);
      return summary.remainingBalance > 0;
    });
  }, [editingPayment, invoices, payments]);

  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [method, setMethod] = useState<PaymentMethod>('virement');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const selectedInvoice: Invoice | undefined = useMemo(
    () => invoices.find((inv) => inv.id === invoiceId),
    [invoiceId, invoices]
  );

  // Exclude currently edited payment when calculating remaining cap
  const effectiveSummary = useMemo(() => {
    if (!selectedInvoice) return null;
    const filteredPayments = editingPayment
      ? payments.filter((p) => p.id !== editingPayment.id)
      : payments;
    return getInvoicePaymentSummary(selectedInvoice, filteredPayments);
  }, [editingPayment, payments, selectedInvoice]);

  useEffect(() => {
    if (!open) return;
    if (editingPayment) {
      setInvoiceId(editingPayment.invoiceId);
      setAmount(String(editingPayment.amount));
      setDate(editingPayment.date);
      setMethod(editingPayment.method);
      setReference(editingPayment.reference ?? '');
      setNotes(editingPayment.notes ?? '');
      return;
    }

    const defaultId =
      (initialInvoiceId && payableInvoices.some((i) => i.id === initialInvoiceId)
        ? initialInvoiceId
        : payableInvoices[0]?.id) ?? '';
    setInvoiceId(defaultId);
    const inv = invoices.find((i) => i.id === defaultId);
    if (inv) {
      const summary = getInvoicePaymentSummary(inv, payments);
      setAmount(summary.remainingBalance > 0 ? String(summary.remainingBalance) : '');
      setMethod(inv.paymentMethod);
    } else {
      setAmount('');
      setMethod('virement');
    }
    setDate(getTodayIso());
    setReference('');
    setNotes('');
  }, [editingPayment, initialInvoiceId, invoices, open, payableInvoices, payments]);

  const handleInvoiceChange = (nextId: string) => {
    setInvoiceId(nextId);
    const inv = invoices.find((i) => i.id === nextId);
    if (inv && !editingPayment) {
      const summary = getInvoicePaymentSummary(inv, payments);
      setAmount(summary.remainingBalance > 0 ? String(summary.remainingBalance) : '');
      setMethod(inv.paymentMethod);
    }
  };

  const parsedAmount = Number(amount.replace(',', '.'));
  const maxAllowed = effectiveSummary?.remainingBalance ?? 0;
  const isAmountValid = Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= maxAllowed + 0.01;
  const projectedRemaining = effectiveSummary
    ? Math.max(0, roundCurrency(effectiveSummary.remainingBalance - (Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0)))
    : 0;
  const projectedTotalPaid = effectiveSummary
    ? roundCurrency(effectiveSummary.paidAmount + (Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0))
    : 0;
  const projectedPercent =
    effectiveSummary && effectiveSummary.totalTTC > 0
      ? Math.min(100, Math.round((projectedTotalPaid / effectiveSummary.totalTTC) * 100))
      : 0;

  const setQuickPercent = (ratio: number) => {
    if (!effectiveSummary) return;
    const value = roundCurrency(effectiveSummary.remainingBalance * ratio);
    setAmount(String(value));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice || !effectiveSummary) {
      addToast('Veuillez sélectionner une facture.', 'error');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      addToast('Veuillez saisir un montant strictement positif.', 'error');
      return;
    }
    if (parsedAmount > maxAllowed + 0.01) {
      addToast(
        `Le montant dépasse le solde restant (${formatExactCurrency(maxAllowed, preferences.currency)}).`,
        'error'
      );
      return;
    }
    if (!date) {
      addToast('Veuillez renseigner la date de paiement.', 'error');
      return;
    }

    const safeAmount = Math.min(roundCurrency(parsedAmount), maxAllowed);
    const payload: Omit<ClientPayment, 'id' | 'createdAt'> = {
      invoiceId: selectedInvoice.id,
      invoiceNumber: selectedInvoice.number,
      clientId: selectedInvoice.clientId,
      clientName: selectedInvoice.clientName,
      amount: safeAmount,
      date,
      method,
      reference: reference.trim() || undefined,
      notes: notes.trim() || undefined,
    };

    if (editingPayment) {
      updatePayment(editingPayment.id, payload);
    } else {
      addPayment(payload);
    }

    onSaved?.(selectedInvoice.id);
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
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {editingPayment ? 'Modifier le paiement' : 'Enregistrer un paiement'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Paiement intégral ou partiel avec mise à jour automatique du solde.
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

            {payableInvoices.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
                <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Toutes vos factures sont intégralement soldées
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Créez une nouvelle facture pour enregistrer un nouveau règlement client.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-5 inline-flex h-9 items-center rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Fermer
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 p-6">
                {/* Invoice Selection */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Facture concernée *
                  </label>
                  <select
                    value={invoiceId}
                    onChange={(e) => handleInvoiceChange(e.target.value)}
                    disabled={Boolean(editingPayment)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {payableInvoices.map((inv) => {
                      const s = getInvoicePaymentSummary(
                        inv,
                        editingPayment ? payments.filter((p) => p.id !== editingPayment.id) : payments
                      );
                      return (
                        <option key={inv.id} value={inv.id}>
                          {inv.number} — {inv.clientName} (Reste :{' '}
                          {formatExactCurrency(s.remainingBalance, preferences.currency)})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Live Balance Summary */}
                {effectiveSummary && selectedInvoice && (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Total TTC</p>
                        <p className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatExactCurrency(effectiveSummary.totalTTC, preferences.currency)}
                        </p>
                      </div>
                      <div className="border-x border-slate-200/80 dark:border-slate-700">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Déjà payé</p>
                        <p className="mt-0.5 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatExactCurrency(effectiveSummary.paidAmount, preferences.currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Solde restant</p>
                        <p className="mt-0.5 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                          {formatExactCurrency(effectiveSummary.remainingBalance, preferences.currency)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            projectedRemaining === 0 && parsedAmount > 0
                              ? 'bg-emerald-500'
                              : 'bg-indigo-600'
                          }`}
                          style={{ width: `${projectedPercent}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          Après saisie : {projectedPercent} % réglé
                        </span>
                        <span
                          className={`font-medium tabular-nums ${
                            parsedAmount > maxAllowed + 0.01
                              ? 'text-rose-600 dark:text-rose-400'
                              : projectedRemaining === 0 && parsedAmount > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {parsedAmount > maxAllowed + 0.01
                            ? 'Montant trop élevé'
                            : projectedRemaining === 0 && parsedAmount > 0
                            ? 'Facture soldée'
                            : `Reste : ${formatExactCurrency(projectedRemaining, preferences.currency)}`}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Amount + Quick Split Buttons */}
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Montant encaissé ({preferences.currency}) *
                    </label>
                    <div className="flex items-center gap-1">
                      {[
                        { label: '25 %', ratio: 0.25 },
                        { label: '50 %', ratio: 0.5 },
                        { label: 'Solde (100 %)', ratio: 1 },
                      ].map((btn) => (
                        <button
                          key={btn.label}
                          type="button"
                          onClick={() => setQuickPercent(btn.ratio)}
                          className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={maxAllowed > 0 ? maxAllowed : undefined}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Ex : 750.00"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                  />
                  {parsedAmount > maxAllowed + 0.01 && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Maximum autorisé : {formatExactCurrency(maxAllowed, preferences.currency)}
                    </p>
                  )}
                </div>

                {/* Date & Method */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Date de paiement *
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Mode de règlement
                    </label>
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((key) => (
                        <option key={key} value={key}>
                          {PAYMENT_METHOD_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Reference */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Référence de transaction (optionnel)
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Ex : VIR-2026-0512, CB-8841…"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                {/* Notes */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Note interne (optionnel)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ex : Acompte 40 % validé, solde prévu fin de mois…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                {/* Actions */}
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
                    disabled={!isAmountValid}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    <span>{editingPayment ? 'Mettre à jour' : 'Encaisser'}</span>
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
