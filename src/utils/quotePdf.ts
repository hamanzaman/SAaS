import { jsPDF } from 'jspdf';
import type { CompanyProfile, CurrencyCode, Quote } from '../types';
import { formatDate } from './format';
import { drawBrandLogoPdf } from './pdfLogo';
import { calculateLineTotalHT, calculateQuoteTotals, formatExactCurrency } from './quoteMath';

const STATUS_LABELS: Record<Quote['status'], string> = {
  brouillon: 'Brouillon',
  envoye: 'Envoyé',
  accepte: 'Accepté',
  refuse: 'Refusé',
};

function sanitizePdfCurrency(amount: number, currency: CurrencyCode): string {
  // jsPDF standard Helvetica handles normal spaces better than narrow no-break spaces (U+202F / U+00A0)
  return formatExactCurrency(amount, currency).replace(/[\u00A0\u202F]/g, ' ');
}

export function exportQuoteToPdf(
  quote: Quote,
  company: CompanyProfile,
  currency: CurrencyCode = 'EUR'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const totals = calculateQuoteTotals(quote.items, quote.globalDiscountPercent, quote.taxRate);
  const hasLineDiscounts = quote.items.some((i) => i.discountPercent > 0);

  // Top indigo brand accent bar
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, pageWidth, 6, 'F');

  // Left: Agency logo + info
  const topY = 18;
  drawBrandLogoPdf(doc, margin, topY - 4, 15, company.logoDataUrl);
  const textStartX = margin + 19;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(company.name, textStartX, topY + 1);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  if (company.tagline) doc.text(company.tagline, textStartX, topY + 6);

  // Agency coordinates block
  let leftY = topY + 16;
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (company.address) {
    doc.text(company.address, margin, leftY);
    leftY += 4.2;
  }
  const contactLine = [company.email, company.phone].filter(Boolean).join('  ·  ');
  if (contactLine) {
    doc.text(contactLine, margin, leftY);
    leftY += 4.2;
  }
  const legalLine = [company.website, company.siret ? `SIRET : ${company.siret}` : '']
    .filter(Boolean)
    .join('  ·  ');
  if (legalLine) {
    doc.text(legalLine, margin, leftY);
    leftY += 4.2;
  }

  // Right: DEVIS heading & metadata
  doc.setTextColor(79, 70, 229);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('DEVIS', pageWidth - margin, topY + 2, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(quote.number, pageWidth - margin, topY + 9, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Émis le : ${formatDate(quote.issueDate, 'fr')}`, pageWidth - margin, topY + 15, {
    align: 'right',
  });
  doc.text(`Valable jusqu'au : ${formatDate(quote.validUntil, 'fr')}`, pageWidth - margin, topY + 19.5, {
    align: 'right',
  });
  doc.text(`Statut : ${STATUS_LABELS[quote.status]}`, pageWidth - margin, topY + 24, {
    align: 'right',
  });

  // Divider
  let y = Math.max(leftY + 6, topY + 32);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Client & Subject split
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentWidth, 26, 2.5, 2.5, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 26, 2.5, 2.5, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('DESTINATAIRE', margin + 5, y + 6);
  doc.text('OBJET DU DEVIS', margin + 92, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(quote.clientName || '—', margin + 5, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (quote.clientContact) doc.text(`À l'attention de ${quote.clientContact}`, margin + 5, y + 16.5);
  if (quote.clientEmail) doc.text(quote.clientEmail, margin + 5, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(quote.title || 'Prestation digitale', contentWidth - 98);
  doc.text(titleLines.slice(0, 3), margin + 92, y + 11.5);

  y += 35;

  // Itemized Table Header
  const drawTableHeader = (posY: number) => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(margin, posY, contentWidth, 9, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text('Désignation', margin + 4, posY + 5.8);
    if (hasLineDiscounts) {
      doc.text('Qté', margin + 98, posY + 5.8, { align: 'right' });
      doc.text('P.U. HT', margin + 124, posY + 5.8, { align: 'right' });
      doc.text('Rem.', margin + 144, posY + 5.8, { align: 'right' });
      doc.text('Total HT', pageWidth - margin - 4, posY + 5.8, { align: 'right' });
    } else {
      doc.text('Qté', margin + 108, posY + 5.8, { align: 'right' });
      doc.text('P.U. HT', margin + 138, posY + 5.8, { align: 'right' });
      doc.text('Total HT', pageWidth - margin - 4, posY + 5.8, { align: 'right' });
    }
    return posY + 11;
  };

  y = drawTableHeader(y);

  // Table rows
  const descMaxWidth = hasLineDiscounts ? 84 : 94;
  quote.items.forEach((item, idx) => {
    const titleWrapped = doc.splitTextToSize(item.description || 'Prestation', descMaxWidth);
    const detailsWrapped = item.details
      ? doc.splitTextToSize(item.details, descMaxWidth)
      : [];
    const rowHeight = Math.max(10, titleWrapped.length * 4.5 + detailsWrapped.length * 3.8 + 5);

    if (y + rowHeight > pageHeight - 62) {
      doc.addPage();
      y = drawTableHeader(18);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y - 2, contentWidth, rowHeight, 'F');
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(titleWrapped, margin + 4, y + 3);

    if (detailsWrapped.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(detailsWrapped, margin + 4, y + 3 + titleWrapped.length * 4.3);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const lineTotal = calculateLineTotalHT(item);

    if (hasLineDiscounts) {
      doc.text(String(item.quantity), margin + 98, y + 3, { align: 'right' });
      doc.text(sanitizePdfCurrency(item.unitPrice, currency), margin + 124, y + 3, {
        align: 'right',
      });
      doc.text(item.discountPercent > 0 ? `-${item.discountPercent}%` : '—', margin + 144, y + 3, {
        align: 'right',
      });
    } else {
      doc.text(String(item.quantity), margin + 108, y + 3, { align: 'right' });
      doc.text(sanitizePdfCurrency(item.unitPrice, currency), margin + 138, y + 3, {
        align: 'right',
      });
    }

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizePdfCurrency(lineTotal, currency), pageWidth - margin - 4, y + 3, {
      align: 'right',
    });

    y += rowHeight;
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y - 2, pageWidth - margin, y - 2);
  });

  y += 6;

  // Check space for totals + signature
  if (y > pageHeight - 78) {
    doc.addPage();
    y = 22;
  }

  // Right-aligned Totals Card
  const totalsWidth = 76;
  const totalsX = pageWidth - margin - totalsWidth;
  let ty = y;

  const drawTotalRow = (label: string, value: string, muted = false) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(muted ? 100 : 51, muted ? 116 : 65, muted ? 139 : 85);
    doc.text(label, totalsX + 2, ty + 4);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(value, pageWidth - margin - 3, ty + 4, { align: 'right' });
    ty += 6.5;
  };

  if (totals.lineDiscountsTotal > 0 || totals.globalDiscountAmount > 0) {
    drawTotalRow('Sous-total brut HT', sanitizePdfCurrency(totals.grossSubtotal, currency), true);
  }
  if (totals.lineDiscountsTotal > 0) {
    drawTotalRow(
      'Remises sur lignes',
      `- ${sanitizePdfCurrency(totals.lineDiscountsTotal, currency)}`,
      true
    );
  }
  if (totals.globalDiscountAmount > 0) {
    drawTotalRow(
      `Remise globale (${quote.globalDiscountPercent}%)`,
      `- ${sanitizePdfCurrency(totals.globalDiscountAmount, currency)}`,
      true
    );
  }

  drawTotalRow('Total HT', sanitizePdfCurrency(totals.totalHT, currency));
  drawTotalRow(`TVA (${quote.taxRate}%)`, sanitizePdfCurrency(totals.taxAmount, currency));

  // Highlighted Total TTC band
  ty += 2;
  doc.setFillColor(79, 70, 229);
  doc.roundedRect(totalsX, ty, totalsWidth, 11, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('Total TTC', totalsX + 4, ty + 7.2);
  doc.text(sanitizePdfCurrency(totals.totalTTC, currency), pageWidth - margin - 4, ty + 7.2, {
    align: 'right',
  });

  // Left side next to totals: Payment Terms & Notes
  let noteY = y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  if (quote.paymentTerms) {
    doc.text('Conditions de règlement', margin, noteY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const termsLines = doc.splitTextToSize(quote.paymentTerms, 94);
    doc.text(termsLines, margin, noteY + 9);
    noteY += 9 + termsLines.length * 4 + 4;
  }

  if (quote.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Remarques', margin, noteY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const notesLines = doc.splitTextToSize(quote.notes, 94);
    doc.text(notesLines, margin, noteY + 9);
    noteY += 9 + notesLines.length * 4;
  }

  // Signature box
  const sigY = Math.max(ty + 22, noteY + 14);
  if (sigY < pageHeight - 40) {
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(pageWidth - margin - 76, sigY, 76, 26, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Bon pour accord', pageWidth - margin - 72, sigY + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Date, cachet et signature du client', pageWidth - margin - 72, sigY + 10.5);
  }

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${company.name}${company.siret ? ` — SIRET ${company.siret}` : ''} — Document généré le ${new Date().toLocaleDateString('fr-FR')}`,
    pageWidth / 2,
    pageHeight - 10,
    { align: 'center' }
  );

  doc.save(`devis-${quote.number}.pdf`);
}
