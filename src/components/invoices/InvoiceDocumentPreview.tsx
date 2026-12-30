import type { ClientPayment, CompanyProfile, CurrencyCode, Invoice, PaymentMethod } from '../../types';
import { formatDate } from '../../utils/format';
import { calculateLineTotalHT, calculateQuoteTotals, formatExactCurrency, roundCurrency } from '../../utils/quoteMath';
import { BrandLogo } from '../ui/BrandLogo';

interface InvoiceDocumentPreviewProps {
  invoice: Omit<Invoice, 'id' | 'createdAt'>;
  company: CompanyProfile;
  currency: CurrencyCode;
  payments?: ClientPayment[];
}

const STATUS_LABELS: Record<Invoice['status'], string> = {
  brouillon: 'Brouillon',
  envoyee: 'Envoyée',
  partielle: 'Paiement partiel',
  payee: 'Payée',
  en_retard: 'En retard',
  annulee: 'Annulée',
};

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  virement: 'Virement bancaire',
  carte: 'Carte bancaire',
  prelevement: 'Prélèvement automatique',
  cheque: 'Chèque',
};

export function InvoiceDocumentPreview({
  invoice,
  company,
  currency,
  payments = [],
}: InvoiceDocumentPreviewProps) {
  const totals = calculateQuoteTotals(
    invoice.items,
    invoice.globalDiscountPercent,
    invoice.taxRate
  );
  const hasLineDiscounts = invoice.items.some((item) => item.discountPercent > 0);
  const isPaid = invoice.status === 'payee';
  const sortedPayments = [...payments].sort((a, b) => a.date.localeCompare(b.date));
  const totalPaid = roundCurrency(sortedPayments.reduce((s, p) => s + Math.max(0, p.amount), 0));
  const remainingBalance = Math.max(0, roundCurrency(totals.totalTTC - totalPaid));

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-700">
      {/* Top status accent strip */}
      <div className={`h-1.5 w-full ${isPaid ? 'bg-emerald-600' : 'bg-indigo-600'}`} />

      <div className="space-y-6 p-6 sm:p-7">
        {/* Header */}
        <div className="flex flex-col gap-5 border-b border-slate-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <BrandLogo
                logoDataUrl={company.logoDataUrl}
                alt={company.name}
                size="md"
              />
              <div>
                <p className="font-display text-base font-bold text-slate-900">{company.name}</p>
                {company.tagline && <p className="text-xs text-slate-500">{company.tagline}</p>}
              </div>
            </div>
            <div className="space-y-0.5 text-xs text-slate-500">
              {company.address && <p>{company.address}</p>}
              <p>{[company.email, company.phone].filter(Boolean).join(' · ')}</p>
              {company.siret && <p className="font-mono tabular-nums">SIRET : {company.siret}</p>}
            </div>
          </div>

          <div className="sm:text-right">
            <p className="font-display text-2xl font-bold tracking-tight text-slate-900">
              FACTURE
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-indigo-600 tabular-nums">
              {invoice.number || 'FAC-2026-000'}
            </p>
            <div className="mt-2 space-y-0.5 text-xs text-slate-500 tabular-nums">
              <p>Émise le {formatDate(invoice.issueDate, 'fr')}</p>
              <p>Échéance : {formatDate(invoice.dueDate, 'fr')}</p>
              {invoice.quoteNumber && (
                <p className="font-medium text-slate-700">Réf. devis : {invoice.quoteNumber}</p>
              )}
            </div>
            {isPaid ? (
              <span className="mt-2.5 inline-flex rounded-md border border-emerald-500 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-emerald-700">
                {invoice.paidDate ? `PAYÉE LE ${formatDate(invoice.paidDate, 'fr')}` : 'ACQUITTÉE'}
              </span>
            ) : (
              <p className="mt-2 text-xs font-medium text-slate-700">
                Statut : {STATUS_LABELS[invoice.status]}
              </p>
            )}
          </div>
        </div>

        {/* Client & Subject */}
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Facturé à
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {invoice.clientName || 'Nom du client'}
            </p>
            {invoice.clientContact && (
              <p className="text-xs text-slate-600">À l'attention de {invoice.clientContact}</p>
            )}
            {invoice.clientEmail && <p className="text-xs text-slate-500">{invoice.clientEmail}</p>}
            {invoice.clientAddress && (
              <p className="text-xs text-slate-500">{invoice.clientAddress}</p>
            )}
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Objet & règlement
            </p>
            <p className="mt-1 text-sm font-semibold leading-snug text-slate-900">
              {invoice.title || 'Prestation digitale'}
            </p>
            <p className="mt-1.5 text-xs text-slate-600">
              Mode : {PAYMENT_METHOD_LABELS[invoice.paymentMethod]}
            </p>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="rounded-l-lg px-3 py-2.5 font-semibold">Désignation</th>
                <th className="px-2 py-2.5 text-right font-semibold">Qté</th>
                <th className="px-2 py-2.5 text-right font-semibold">P.U. HT</th>
                {hasLineDiscounts && (
                  <th className="px-2 py-2.5 text-right font-semibold">Rem.</th>
                )}
                <th className="rounded-r-lg px-3 py-2.5 text-right font-semibold">Total HT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={hasLineDiscounts ? 5 : 4}
                    className="px-3 py-6 text-center text-slate-400"
                  >
                    Ajoutez au moins une ligne de prestation
                  </td>
                </tr>
              ) : (
                invoice.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5 align-top">
                      <p className="font-semibold text-slate-900">
                        {item.description || 'Prestation'}
                      </p>
                      {item.details && (
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                          {item.details}
                        </p>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-right align-top font-mono text-slate-700 tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="px-2 py-2.5 text-right align-top font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {formatExactCurrency(item.unitPrice, currency)}
                    </td>
                    {hasLineDiscounts && (
                      <td className="px-2 py-2.5 text-right align-top font-mono text-slate-500 tabular-nums">
                        {item.discountPercent > 0 ? `-${item.discountPercent}%` : '—'}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-right align-top font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatExactCurrency(calculateLineTotalHT(item), currency)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Totals & Conditions */}
        <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-5 sm:grid-cols-2">
          <div className="space-y-3 text-xs text-slate-600">
            {invoice.paymentTerms && (
              <div>
                <p className="font-semibold text-slate-900">Conditions de paiement</p>
                <p className="mt-0.5 leading-relaxed">{invoice.paymentTerms}</p>
              </div>
            )}
            {invoice.notes && (
              <div>
                <p className="font-semibold text-slate-900">Mentions & notes</p>
                <p className="mt-0.5 leading-relaxed">{invoice.notes}</p>
              </div>
            )}
          </div>

          <div className="space-y-2 text-xs">
            {(totals.lineDiscountsTotal > 0 || totals.globalDiscountAmount > 0) && (
              <div className="flex items-center justify-between text-slate-500">
                <span>Sous-total brut HT</span>
                <span className="font-mono tabular-nums">
                  {formatExactCurrency(totals.grossSubtotal, currency)}
                </span>
              </div>
            )}
            {totals.lineDiscountsTotal > 0 && (
              <div className="flex items-center justify-between text-slate-500">
                <span>Remises sur lignes</span>
                <span className="font-mono tabular-nums">
                  - {formatExactCurrency(totals.lineDiscountsTotal, currency)}
                </span>
              </div>
            )}
            {totals.globalDiscountAmount > 0 && (
              <div className="flex items-center justify-between text-slate-500">
                <span>Remise globale ({invoice.globalDiscountPercent}%)</span>
                <span className="font-mono tabular-nums">
                  - {formatExactCurrency(totals.globalDiscountAmount, currency)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-slate-700">
              <span className="font-medium">Total HT</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatExactCurrency(totals.totalHT, currency)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-600">
              <span>TVA ({invoice.taxRate}%)</span>
              <span className="font-mono font-medium tabular-nums">
                {formatExactCurrency(totals.taxAmount, currency)}
              </span>
            </div>

            <div
              className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-bold text-white ${
                isPaid ? 'bg-emerald-600' : 'bg-indigo-600'
              }`}
            >
              <span>{isPaid ? 'Total payé TTC' : 'Total TTC'}</span>
              <span className="font-mono tabular-nums">
                {formatExactCurrency(totals.totalTTC, currency)}
              </span>
            </div>

            {sortedPayments.length > 0 && !isPaid && (
              <>
                <div className="flex items-center justify-between pt-1 text-emerald-700">
                  <span className="font-medium">Déjà réglé</span>
                  <span className="font-mono font-semibold tabular-nums">
                    - {formatExactCurrency(totalPaid, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800">
                  <span>Solde restant dû</span>
                  <span className="font-mono tabular-nums">
                    {formatExactCurrency(remainingBalance, currency)}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {sortedPayments.length > 0 && (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Historique des règlements
            </p>
            <div className="divide-y divide-slate-200/60 text-xs">
              {sortedPayments.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <div className="flex items-center gap-2 text-slate-600">
                    <span className="font-mono tabular-nums">{formatDate(p.date, 'fr')}</span>
                    <span>·</span>
                    <span>{PAYMENT_METHOD_LABELS[p.method]}</span>
                    {p.reference && <span className="font-mono text-[11px] text-slate-400">({p.reference})</span>}
                  </div>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {formatExactCurrency(p.amount, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="border-t border-slate-100 pt-3 text-center text-[10px] text-slate-400">
          En cas de retard de paiement, pénalité légale exigible + indemnité forfaitaire de recouvrement de 40 €.
        </p>
      </div>
    </div>
  );
}
