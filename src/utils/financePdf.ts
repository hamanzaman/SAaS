import { jsPDF } from 'jspdf';
import type { CompanyProfile, CurrencyCode } from '../types';
import { formatDate } from './format';
import { drawBrandLogoPdf } from './pdfLogo';
import { formatExactCurrency } from './quoteMath';

export interface FinancePdfPayload {
  periodLabel: string;
  totalRevenue: number;
  clientRevenue: number;
  extraRevenue: number;
  totalExpense: number;
  netProfit: number;
  marginPercent: number;
  pendingBalance: number;
  expenseByCategory: { name: string; value: number; share: number }[];
  recentEntries: {
    date: string;
    type: 'revenu' | 'depense';
    title: string;
    category: string;
    counterparty: string;
    amount: number;
  }[];
}

function sanitizeCurrency(amount: number, currency: CurrencyCode): string {
  return formatExactCurrency(amount, currency).replace(/[\u00A0\u202F]/g, ' ');
}

export function exportFinanceReportToPdf(
  payload: FinancePdfPayload,
  company: CompanyProfile,
  currency: CurrencyCode = 'EUR'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  // Brand top bar
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, pageWidth, 6, 'F');

  const topY = 18;
  drawBrandLogoPdf(doc, margin, topY - 4, 14, company.logoDataUrl);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(company.name, margin + 18, topY + 1);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Rapport financier — Revenus, dépenses & bénéfices', margin + 18, topY + 6);

  doc.setTextColor(79, 70, 229);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Période : ${payload.periodLabel}`, pageWidth - margin, topY + 1, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Édité le ${new Date().toLocaleDateString('fr-FR')}`, pageWidth - margin, topY + 6, {
    align: 'right',
  });

  // KPI cards grid (2x2)
  let y = topY + 18;
  const cardW = (contentWidth - 6) / 2;
  const cardH = 22;
  const drawKpi = (
    x: number,
    posY: number,
    label: string,
    value: string,
    sub: string,
    accent: [number, number, number]
  ) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, posY, cardW, cardH, 2.5, 2.5, 'FD');
    doc.setFillColor(...accent);
    doc.roundedRect(x, posY, 2.2, cardH, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), x + 6, posY + 6.5);
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(value, x + 6, posY + 13.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sub, x + 6, posY + 18.5);
  };

  drawKpi(
    margin,
    y,
    'Revenus totaux',
    sanitizeCurrency(payload.totalRevenue, currency),
    `Clients : ${sanitizeCurrency(payload.clientRevenue, currency)} · Autres : ${sanitizeCurrency(payload.extraRevenue, currency)}`,
    [16, 185, 129]
  );
  drawKpi(
    margin + cardW + 6,
    y,
    'Dépenses totales',
    sanitizeCurrency(payload.totalExpense, currency),
    `${payload.expenseByCategory.length} catégorie(s) active(s)`,
    [244, 63, 94]
  );
  y += cardH + 5;
  drawKpi(
    margin,
    y,
    'Bénéfice net',
    sanitizeCurrency(payload.netProfit, currency),
    payload.netProfit >= 0 ? 'Résultat excédentaire' : 'Résultat déficitaire',
    payload.netProfit >= 0 ? [79, 70, 229] : [225, 29, 72]
  );
  drawKpi(
    margin + cardW + 6,
    y,
    'Marge nette',
    `${payload.marginPercent} %`,
    `Opérations en attente : ${sanitizeCurrency(payload.pendingBalance, currency)}`,
    [124, 58, 237]
  );

  // Expense breakdown
  y += cardH + 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Répartition des dépenses par catégorie', margin, y);
  y += 5;

  if (payload.expenseByCategory.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Aucune dépense enregistrée sur cette période.', margin, y + 4);
    y += 10;
  } else {
    payload.expenseByCategory.forEach((cat) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text(cat.name, margin, y + 4);
      doc.setFont('helvetica', 'bold');
      doc.text(
        `${sanitizeCurrency(cat.value, currency)} (${cat.share} %)`,
        pageWidth - margin,
        y + 4,
        { align: 'right' }
      );
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(margin, y + 6, contentWidth, 2.5, 1, 1, 'F');
      doc.setFillColor(244, 63, 94);
      const barW = Math.max(2, (contentWidth * Math.min(100, cat.share)) / 100);
      doc.roundedRect(margin, y + 6, barW, 2.5, 1, 1, 'F');
      y += 11;
    });
  }

  // Operations table
  y += 6;
  if (y > pageHeight - 60) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Dernières opérations financières', margin, y);
  y += 4;

  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentWidth, 8, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text('Date', margin + 3, y + 5.2);
  doc.text('Opération', margin + 26, y + 5.2);
  doc.text('Catégorie', margin + 102, y + 5.2);
  doc.text('Montant', pageWidth - margin - 3, y + 5.2, { align: 'right' });
  y += 10;

  payload.recentEntries.slice(0, 18).forEach((entry, idx) => {
    if (y > pageHeight - 20) {
      doc.addPage();
      y = 20;
    }
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y - 2, contentWidth, 7.5, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(formatDate(entry.date, 'fr'), margin + 3, y + 2.8);
    doc.setTextColor(15, 23, 42);
    const shortTitle = entry.title.length > 42 ? `${entry.title.slice(0, 41)}…` : entry.title;
    doc.text(shortTitle, margin + 26, y + 2.8);
    doc.setTextColor(100, 116, 139);
    doc.text(entry.category, margin + 102, y + 2.8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(entry.type === 'revenu' ? 5 : 225, entry.type === 'revenu' ? 150 : 29, entry.type === 'revenu' ? 105 : 72);
    const sign = entry.type === 'revenu' ? '+' : '-';
    doc.text(`${sign}${sanitizeCurrency(entry.amount, currency)}`, pageWidth - margin - 3, y + 2.8, {
      align: 'right',
    });
    y += 7.5;
  });

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${company.name}${company.siret ? ` — SIRET ${company.siret}` : ''} — Rapport financier généré le ${new Date().toLocaleDateString('fr-FR')}`,
    pageWidth / 2,
    pageHeight - 10,
    { align: 'center' }
  );

  doc.save(`rapport-financier-${payload.periodLabel.toLowerCase().replace(/\s+/g, '-')}.pdf`);
}
