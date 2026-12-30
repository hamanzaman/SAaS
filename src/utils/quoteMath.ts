import type { QuoteLineItem } from '../types';

export interface QuoteTotals {
  grossSubtotal: number;
  lineDiscountsTotal: number;
  subtotalAfterLineDiscounts: number;
  globalDiscountAmount: number;
  totalHT: number;
  taxAmount: number;
  totalTTC: number;
}

export function calculateLineTotalHT(item: QuoteLineItem): number {
  const qty = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0);
  const price = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
  const disc = Math.min(100, Math.max(0, Number.isFinite(item.discountPercent) ? item.discountPercent : 0));
  const gross = qty * price;
  return roundCurrency(gross * (1 - disc / 100));
}

export function calculateQuoteTotals(
  items: QuoteLineItem[],
  globalDiscountPercent = 0,
  taxRate = 20
): QuoteTotals {
  let grossSubtotal = 0;
  let subtotalAfterLineDiscounts = 0;

  for (const item of items) {
    const qty = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0);
    const price = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
    const disc = Math.min(100, Math.max(0, Number.isFinite(item.discountPercent) ? item.discountPercent : 0));
    const lineGross = qty * price;
    grossSubtotal += lineGross;
    subtotalAfterLineDiscounts += lineGross * (1 - disc / 100);
  }

  const lineDiscountsTotal = roundCurrency(grossSubtotal - subtotalAfterLineDiscounts);
  const safeGlobalDisc = Math.min(
    100,
    Math.max(0, Number.isFinite(globalDiscountPercent) ? globalDiscountPercent : 0)
  );
  const globalDiscountAmount = roundCurrency(subtotalAfterLineDiscounts * (safeGlobalDisc / 100));
  const totalHT = roundCurrency(subtotalAfterLineDiscounts - globalDiscountAmount);
  const safeTaxRate = Math.max(0, Number.isFinite(taxRate) ? taxRate : 0);
  const taxAmount = roundCurrency(totalHT * (safeTaxRate / 100));
  const totalTTC = roundCurrency(totalHT + taxAmount);

  return {
    grossSubtotal: roundCurrency(grossSubtotal),
    lineDiscountsTotal,
    subtotalAfterLineDiscounts: roundCurrency(subtotalAfterLineDiscounts),
    globalDiscountAmount,
    totalHT,
    taxAmount,
    totalTTC,
  };
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatExactCurrency(amount: number, currency = 'EUR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    const locale = currency === 'USD' ? 'en-US' : 'fr-FR';
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${safe.toFixed(2)} ${currency}`;
  }
}

export function getNextQuoteNumber(existingNumbers: string[]): string {
  const year = new Date().getFullYear();
  const prefix = `DEV-${year}-`;
  let maxSeq = 0;
  for (const num of existingNumbers) {
    if (num.startsWith(prefix)) {
      const seq = Number.parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function getNextInvoiceNumber(existingNumbers: string[]): string {
  const year = new Date().getFullYear();
  const prefix = `FAC-${year}-`;
  let maxSeq = 0;
  for (const num of existingNumbers) {
    if (num.startsWith(prefix)) {
      const seq = Number.parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}
