import type { CompanyProfile, CurrencyCode, Quote } from '../../types';
import { formatDate } from '../../utils/format';
import { calculateLineTotalHT, calculateQuoteTotals, formatExactCurrency } from '../../utils/quoteMath';
import { BrandLogo } from '../ui/BrandLogo';

interface QuoteDocumentPreviewProps {
  quote: Omit<Quote, 'id' | 'createdAt'>;
  company: CompanyProfile;
  currency: CurrencyCode;
}

const STATUS_LABELS: Record<Quote['status'], string> = {
  brouillon: 'Brouillon',
  envoye: 'Envoyé',
  accepte: 'Accepté',
  refuse: 'Refusé',
};

export function QuoteDocumentPreview({ quote, company, currency }: QuoteDocumentPreviewProps) {
  const totals = calculateQuoteTotals(quote.items, quote.globalDiscountPercent, quote.taxRate);
  const hasLineDiscounts = quote.items.some((item) => item.discountPercent > 0);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm dark:border-slate-700">
      {/* Indigo top accent */}
      <div className="h-1.5 w-full bg-indigo-600" />

      <div className="space-y-6 p-6 sm:p-7">
        {/* Header: Brand & Quote Meta */}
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
                {company.tagline && (
                  <p className="text-xs text-slate-500">{company.tagline}</p>
                )}
              </div>
            </div>
            <div className="space-y-0.5 text-xs text-slate-500">
              {company.address && <p>{company.address}</p>}
              <p>{[company.email, company.phone].filter(Boolean).join(' · ')}</p>
              {company.siret && <p className="font-mono tabular-nums">SIRET : {company.siret}</p>}
            </div>
          </div>

          <div className="sm:text-right">
            <p className="font-display text-2xl font-bold tracking-tight text-indigo-600">DEVIS</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {quote.number || 'DEV-2026-000'}
            </p>
            <div className="mt-2 space-y-0.5 text-xs text-slate-500 tabular-nums">
              <p>Émis le {formatDate(quote.issueDate, 'fr')}</p>
              <p>Valable jusqu'au {formatDate(quote.validUntil, 'fr')}</p>
              <p className="font-medium text-slate-700">Statut : {STATUS_LABELS[quote.status]}</p>
            </div>
          </div>
        </div>

        {/* Client & Subject */}
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Destinataire
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {quote.clientName || 'Nom du client'}
            </p>
            {quote.clientContact && (
              <p className="text-xs text-slate-600">À l'attention de {quote.clientContact}</p>
            )}
            {quote.clientEmail && <p className="text-xs text-slate-500">{quote.clientEmail}</p>}
            {quote.clientAddress && <p className="text-xs text-slate-500">{quote.clientAddress}</p>}
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Objet du devis
            </p>
            <p className="mt-1 text-sm font-semibold leading-snug text-slate-900">
              {quote.title || 'Proposition de prestation digitale'}
            </p>
          </div>
        </div>

        {/* Items Table */}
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
              {quote.items.length === 0 ? (
                <tr>
                  <td colSpan={hasLineDiscounts ? 5 : 4} className="px-3 py-6 text-center text-slate-400">
                    Ajoutez au moins une ligne de prestation
                  </td>
                </tr>
              ) : (
                quote.items.map((item) => (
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
            {quote.paymentTerms && (
              <div>
                <p className="font-semibold text-slate-900">Conditions de règlement</p>
                <p className="mt-0.5 leading-relaxed">{quote.paymentTerms}</p>
              </div>
            )}
            {quote.notes && (
              <div>
                <p className="font-semibold text-slate-900">Remarques</p>
                <p className="mt-0.5 leading-relaxed">{quote.notes}</p>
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
                <span>Remise globale ({quote.globalDiscountPercent}%)</span>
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
              <span>TVA ({quote.taxRate}%)</span>
              <span className="font-mono font-medium tabular-nums">
                {formatExactCurrency(totals.taxAmount, currency)}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-indigo-600 px-3.5 py-2.5 text-sm font-bold text-white">
              <span>Total TTC</span>
              <span className="font-mono tabular-nums">
                {formatExactCurrency(totals.totalTTC, currency)}
              </span>
            </div>

            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3">
              <p className="text-[11px] font-semibold text-slate-700">Bon pour accord</p>
              <p className="mt-0.5 text-[10px] text-slate-400">
                Date, cachet et signature du client
              </p>
              <div className="h-8" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
