import type { ClientPayment, Invoice, PaymentMethod } from '../types';
import { calculateQuoteTotals, roundCurrency } from './quoteMath';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  virement: 'Virement bancaire',
  carte: 'Carte bancaire',
  prelevement: 'Prélèvement automatique',
  cheque: 'Chèque',
};

export interface InvoicePaymentSummary {
  totalTTC: number;
  paidAmount: number;
  remainingBalance: number;
  progressPercent: number;
  paymentCount: number;
  isFullyPaid: boolean;
  isPartiallyPaid: boolean;
  isOverdue: boolean;
  latestPaymentDate?: string;
  sortedPayments: ClientPayment[];
}

export function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function getInvoiceTotalTTC(invoice: Pick<Invoice, 'items' | 'globalDiscountPercent' | 'taxRate'>): number {
  return calculateQuoteTotals(invoice.items, invoice.globalDiscountPercent, invoice.taxRate).totalTTC;
}

export function getInvoicePaymentSummary(
  invoice: Invoice,
  allPayments: ClientPayment[],
  today = getTodayIso()
): InvoicePaymentSummary {
  const totalTTC = getInvoiceTotalTTC(invoice);
  const sortedPayments = allPayments
    .filter((p) => p.invoiceId === invoice.id)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });

  const paidAmount = roundCurrency(
    sortedPayments.reduce((sum, p) => sum + (Number.isFinite(p.amount) ? Math.max(0, p.amount) : 0), 0)
  );
  const rawRemaining = roundCurrency(Math.max(0, totalTTC - paidAmount));
  const remainingBalance = rawRemaining < 0.01 ? 0 : rawRemaining;
  const progressPercent =
    totalTTC > 0 ? Math.min(100, Math.round((paidAmount / totalTTC) * 100)) : paidAmount > 0 ? 100 : 0;

  const isFullyPaid = invoice.status !== 'annulee' && totalTTC > 0 && remainingBalance === 0;
  const isPartiallyPaid = invoice.status !== 'annulee' && paidAmount > 0 && remainingBalance > 0;
  const isOverdue =
    invoice.status !== 'annulee' &&
    invoice.status !== 'brouillon' &&
    remainingBalance > 0 &&
    (invoice.status === 'en_retard' || invoice.dueDate < today);

  return {
    totalTTC,
    paidAmount,
    remainingBalance,
    progressPercent,
    paymentCount: sortedPayments.length,
    isFullyPaid,
    isPartiallyPaid,
    isOverdue,
    latestPaymentDate: sortedPayments[0]?.date,
    sortedPayments,
  };
}

export interface ClientBalanceSummary {
  key: string;
  clientId?: string;
  clientName: string;
  invoiceCount: number;
  openInvoiceCount: number;
  overdueInvoiceCount: number;
  totalBilledTTC: number;
  totalPaid: number;
  remainingBalance: number;
  overdueBalance: number;
  progressPercent: number;
  lastPaymentDate?: string;
}

export function buildClientBalanceSummaries(
  invoices: Invoice[],
  payments: ClientPayment[],
  today = getTodayIso()
): ClientBalanceSummary[] {
  const map = new Map<string, ClientBalanceSummary>();

  for (const inv of invoices) {
    if (inv.status === 'annulee' || inv.status === 'brouillon') continue;
    const key = inv.clientId || inv.clientName.trim().toLowerCase();
    const summary = getInvoicePaymentSummary(inv, payments, today);

    const existing = map.get(key) ?? {
      key,
      clientId: inv.clientId,
      clientName: inv.clientName,
      invoiceCount: 0,
      openInvoiceCount: 0,
      overdueInvoiceCount: 0,
      totalBilledTTC: 0,
      totalPaid: 0,
      remainingBalance: 0,
      overdueBalance: 0,
      progressPercent: 0,
      lastPaymentDate: undefined,
    };

    existing.invoiceCount += 1;
    existing.totalBilledTTC = roundCurrency(existing.totalBilledTTC + summary.totalTTC);
    existing.totalPaid = roundCurrency(existing.totalPaid + summary.paidAmount);
    existing.remainingBalance = roundCurrency(existing.remainingBalance + summary.remainingBalance);

    if (summary.remainingBalance > 0) {
      existing.openInvoiceCount += 1;
    }
    if (summary.isOverdue) {
      existing.overdueInvoiceCount += 1;
      existing.overdueBalance = roundCurrency(existing.overdueBalance + summary.remainingBalance);
    }
    if (
      summary.latestPaymentDate &&
      (!existing.lastPaymentDate || summary.latestPaymentDate > existing.lastPaymentDate)
    ) {
      existing.lastPaymentDate = summary.latestPaymentDate;
    }

    map.set(key, existing);
  }

  return Array.from(map.values())
    .map((entry) => ({
      ...entry,
      progressPercent:
        entry.totalBilledTTC > 0
          ? Math.min(100, Math.round((entry.totalPaid / entry.totalBilledTTC) * 100))
          : 0,
    }))
    .sort((a, b) => b.remainingBalance - a.remainingBalance || b.totalBilledTTC - a.totalBilledTTC);
}

export function getPaymentNatureLabel(
  payment: ClientPayment,
  invoice: Invoice | undefined,
  allPayments: ClientPayment[]
): 'Intégral' | 'Acompte' | 'Partiel' | 'Solde' {
  if (!invoice) return 'Partiel';
  const totalTTC = getInvoiceTotalTTC(invoice);
  const invPayments = allPayments
    .filter((p) => p.invoiceId === invoice.id)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt.localeCompare(b.createdAt);
    });

  if (invPayments.length === 1 && payment.amount >= totalTTC - 0.01) {
    return 'Intégral';
  }
  const index = invPayments.findIndex((p) => p.id === payment.id);
  if (index === -1) return 'Partiel';

  let running = 0;
  for (let i = 0; i <= index; i++) {
    running = roundCurrency(running + invPayments[i].amount);
  }

  if (running >= totalTTC - 0.01) {
    return 'Solde';
  }
  if (index === 0) {
    return 'Acompte';
  }
  return 'Partiel';
}
