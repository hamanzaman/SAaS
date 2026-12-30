import { jsPDF } from 'jspdf';
import type { ClientPayment, CompanyProfile, CurrencyCode, Invoice, PaymentMethod } from '../types';
import { formatDate } from './format';
import { drawBrandLogoPdf } from './pdfLogo';
import { calculateLineTotalHT, calculateQuoteTotals, formatExactCurrency, roundCurrency } from './quoteMath';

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

function sanitizePdfCurrency(amount: number, currency: CurrencyCode): string {
  return formatExactCurrency(amount, currency).replace(/[\u00A0\u202F]/g, ' ');
}

export function exportInvoiceToPdf(
  invoice: Invoice,
  company: CompanyProfile,
  currency: CurrencyCode = 'EUR',
  payments: ClientPayment[] = []
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const sortedPayments = [...payments].sort((a, b) => a.date.localeCompare(b.date));
  const totalPaid = roundCurrency(sortedPayments.reduce((s, p) => s + Math.max(0, p.amount), 0));
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const totals = calculateQuoteTotals(invoice.items, invoice.globalDiscountPercent, invoice.taxRate);
  const hasLineDiscounts = invoice.items.some((i) => i.discountPercent > 0);

  // Top brand accent strip
  doc.setFillColor(invoice.status === 'payee' ? 5 : 79, invoice.status === 'payee' ? 150 : 70, invoice.status === 'payee' ? 105 : 229);
  doc.rect(0, 0, pageWidth, 6, 'F');

  // Agency Logo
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

  // Company details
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

  // Right: FACTURE heading & meta
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('FACTURE', pageWidth - margin, topY + 2, { align: 'right' });

  doc.setTextColor(79, 70, 229);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(invoice.number, pageWidth - margin, topY + 9, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Émise le : ${formatDate(invoice.issueDate, 'fr')}`, pageWidth - margin, topY + 15, {
    align: 'right',
  });
  doc.text(`Échéance : ${formatDate(invoice.dueDate, 'fr')}`, pageWidth - margin, topY + 19.5, {
    align: 'right',
  });
  if (invoice.quoteNumber) {
    doc.text(`Réf. devis : ${invoice.quoteNumber}`, pageWidth - margin, topY + 24, {
      align: 'right',
    });
  } else {
    doc.text(`Statut : ${STATUS_LABELS[invoice.status]}`, pageWidth - margin, topY + 24, {
      align: 'right',
    });
  }

  // Paid Stamp
  if (invoice.status === 'payee') {
    doc.setDrawColor(5, 150, 105);
    doc.setTextColor(5, 150, 105);
    doc.setLineWidth(0.5);
    doc.roundedRect(pageWidth - margin - 38, topY + 27, 38, 8, 1.5, 1.5, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      invoice.paidDate ? `PAYÉE LE ${formatDate(invoice.paidDate, 'fr')}` : 'ACQUITTÉE',
      pageWidth - margin - 19,
      topY + 32.3,
      { align: 'center' }
    );
    doc.setLineWidth(0.2);
  }

  // Divider
  let y = Math.max(leftY + 8, topY + (invoice.status === 'payee' ? 40 : 32));
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Recipient & Subject box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentWidth, 27, 2.5, 2.5, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 27, 2.5, 2.5, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('FACTURÉ À', margin + 5, y + 6);
  doc.text('OBJET & RÈGLEMENT', margin + 92, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.clientName || '—', margin + 5, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (invoice.clientContact) doc.text(`À l'attention de ${invoice.clientContact}`, margin + 5, y + 16.5);
  if (invoice.clientEmail) doc.text(invoice.clientEmail, margin + 5, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(invoice.title || 'Prestation digitale', contentWidth - 98);
  doc.text(titleLines.slice(0, 2), margin + 92, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Mode de paiement : ${PAYMENT_METHOD_LABELS[invoice.paymentMethod]}`,
    margin + 92,
    y + 21.5
  );

  y += 36;

  // Table header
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

  const descMaxWidth = hasLineDiscounts ? 84 : 94;
  invoice.items.forEach((item, idx) => {
    const titleWrapped = doc.splitTextToSize(item.description || 'Prestation', descMaxWidth);
    const detailsWrapped = item.details ? doc.splitTextToSize(item.details, descMaxWidth) : [];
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
  if (y > pageHeight - 72) {
    doc.addPage();
    y = 22;
  }

  // Totals right side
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
      `Remise globale (${invoice.globalDiscountPercent}%)`,
      `- ${sanitizePdfCurrency(totals.globalDiscountAmount, currency)}`,
      true
    );
  }

  drawTotalRow('Total HT', sanitizePdfCurrency(totals.totalHT, currency));
  drawTotalRow(`TVA (${invoice.taxRate}%)`, sanitizePdfCurrency(totals.taxAmount, currency));

  ty += 2;
  doc.setFillColor(invoice.status === 'payee' ? 5 : 79, invoice.status === 'payee' ? 150 : 70, invoice.status === 'payee' ? 105 : 229);
  doc.roundedRect(totalsX, ty, totalsWidth, 11, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(invoice.status === 'payee' ? 'Total payé TTC' : 'Total TTC', totalsX + 4, ty + 7.2);
  doc.text(sanitizePdfCurrency(totals.totalTTC, currency), pageWidth - margin - 4, ty + 7.2, {
    align: 'right',
  });
  ty += 14;

  const remainingBalance = Math.max(0, roundCurrency(totals.totalTTC - totalPaid));
  if (sortedPayments.length > 0 && invoice.status !== 'payee') {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(5, 150, 105);
    doc.text('Déjà réglé', totalsX + 2, ty + 2);
    doc.setFont('helvetica', 'bold');
    doc.text(`- ${sanitizePdfCurrency(totalPaid, currency)}`, pageWidth - margin - 3, ty + 2, {
      align: 'right',
    });
    ty += 6;

    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(252, 211, 77);
    doc.roundedRect(totalsX, ty, totalsWidth, 9.5, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(146, 64, 14);
    doc.text('Solde restant dû', totalsX + 4, ty + 6.2);
    doc.text(sanitizePdfCurrency(remainingBalance, currency), pageWidth - margin - 4, ty + 6.2, {
      align: 'right',
    });
    ty += 12;
  }

  // Left side notes & terms
  let noteY = y;
  if (invoice.paymentTerms) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Conditions de paiement', margin, noteY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const termsLines = doc.splitTextToSize(invoice.paymentTerms, 94);
    doc.text(termsLines, margin, noteY + 9);
    noteY += 9 + termsLines.length * 4 + 4;
  }

  if (invoice.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Mentions & notes', margin, noteY + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const notesLines = doc.splitTextToSize(invoice.notes, 94);
    doc.text(notesLines, margin, noteY + 9);
    noteY += 9 + notesLines.length * 4;
  }

  // Payment history table when payments exist
  if (sortedPayments.length > 0) {
    let py = Math.max(ty, noteY) + 8;
    if (py + 12 + sortedPayments.length * 6 > pageHeight - 24) {
      doc.addPage();
      py = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('HISTORIQUE DES RÈGLEMENTS', margin, py);
    py += 3;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    const boxH = 5 + sortedPayments.length * 6;
    doc.roundedRect(margin, py, contentWidth, boxH, 2, 2, 'FD');
    py += 5;
    sortedPayments.forEach((p) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      const label = [
        formatDate(p.date, 'fr'),
        PAYMENT_METHOD_LABELS[p.method],
        p.reference ? `Réf. ${p.reference}` : '',
      ]
        .filter(Boolean)
        .join('  ·  ');
      doc.text(label, margin + 4, py + 1);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(5, 150, 105);
      doc.text(sanitizePdfCurrency(p.amount, currency), pageWidth - margin - 4, py + 1, {
        align: 'right',
      });
      py += 6;
    });
  }

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'En cas de retard de paiement, pénalité légale exigible + indemnité forfaitaire de recouvrement de 40 €.',
    pageWidth / 2,
    pageHeight - 14.5,
    { align: 'center' }
  );
  doc.text(
    `${company.name}${company.siret ? ` — SIRET ${company.siret}` : ''} — Facture éditée le ${new Date().toLocaleDateString('fr-FR')}`,
    pageWidth / 2,
    pageHeight - 10,
    { align: 'center' }
  );

  doc.save(`facture-${invoice.number}.pdf`);
}
