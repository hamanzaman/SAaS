import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  CalendarEvent,
  CalendarEventPriority,
  CalendarEventStatus,
  CalendarEventType,
  Client,
  ClientPayment,
  ClientStatus,
  CompanyProfile,
  CurrencyCode,
  ExpenseCategory,
  FinanceEntry,
  FinanceEntryType,
  FinanceStatus,
  Invoice,
  PaymentMethod,
  Quote,
  RevenueCategory,
  ServicePack,
  StaffMember,
  StaffRole,
  StaffStatus,
} from '../types';
import { STAFF_ROLES } from '../data/seedData';
import { formatDate } from './format';
import { getInvoiceTotalTTC } from './paymentMath';
import { drawBrandLogoPdf } from './pdfLogo';
import { calculateQuoteTotals, formatExactCurrency } from './quoteMath';

export type ExportEntity =
  | 'all'
  | 'clients'
  | 'staff'
  | 'invoices'
  | 'quotes'
  | 'payments'
  | 'finances'
  | 'events'
  | 'packs';

export type ImportEntity = 'clients' | 'staff' | 'finances' | 'events';

export interface AgencyDataset {
  clients: Client[];
  staff: StaffMember[];
  packs: ServicePack[];
  quotes: Quote[];
  invoices: Invoice[];
  payments: ClientPayment[];
  financeEntries: FinanceEntry[];
  events: CalendarEvent[];
}

export const EXPORT_ENTITY_LABELS: Record<ExportEntity, string> = {
  all: 'Toutes les données (Classeur complet)',
  clients: 'Clients',
  staff: 'Personnels Expert Digital',
  invoices: 'Factures',
  quotes: 'Devis',
  payments: 'Paiements clients',
  finances: 'Revenus & Dépenses',
  events: 'Calendrier & Échéances',
  packs: 'Nos Packs',
};

export const IMPORT_ENTITY_LABELS: Record<ImportEntity, string> = {
  clients: 'Clients',
  staff: 'Personnels Expert Digital',
  finances: 'Revenus & Dépenses',
  events: 'Calendrier & Échéances',
};

const INVOICE_STATUS_LABELS: Record<Invoice['status'], string> = {
  brouillon: 'Brouillon',
  envoyee: 'Envoyée',
  partielle: 'Partielle',
  payee: 'Payée',
  en_retard: 'En retard',
  annulee: 'Annulée',
};

const QUOTE_STATUS_LABELS: Record<Quote['status'], string> = {
  brouillon: 'Brouillon',
  envoye: 'Envoyé',
  accepte: 'Accepté',
  refuse: 'Refusé',
};

const METHOD_LABELS: Record<PaymentMethod, string> = {
  virement: 'Virement',
  carte: 'Carte',
  prelevement: 'Prélèvement',
  cheque: 'Chèque',
};

function sanitizePdfText(text: string): string {
  return String(text ?? '').replace(/[\u00A0\u202F]/g, ' ');
}

function pdfMoney(amount: number, currency: CurrencyCode): string {
  return sanitizePdfText(formatExactCurrency(amount, currency));
}

function fileSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function todayFileDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function autoFitColumns(rows: (string | number)[][]): XLSX.ColInfo[] {
  if (rows.length === 0) return [];
  const colCount = rows[0].length;
  const cols: XLSX.ColInfo[] = [];
  for (let c = 0; c < colCount; c++) {
    let maxLen = 10;
    for (let r = 0; r < rows.length; r++) {
      const cell = String(rows[r][c] ?? '');
      if (cell.length > maxLen) maxLen = cell.length;
    }
    cols.push({ wch: Math.min(46, maxLen + 3) });
  }
  return cols;
}

function buildTableForEntity(
  entity: Exclude<ExportEntity, 'all'>,
  data: AgencyDataset
): { sheetName: string; headers: string[]; rows: (string | number)[][] } {
  const packMap = new Map(data.packs.map((p) => [p.id, p.shortName || p.name]));
  const clientMap = new Map(data.clients.map((c) => [c.id, c.companyName]));
  const staffMap = new Map(data.staff.map((s) => [s.id, s.fullName]));

  switch (entity) {
    case 'clients':
      return {
        sheetName: 'Clients',
        headers: ['Entreprise', 'Contact', 'Email', 'Téléphone', 'Pack', 'Début contrat', 'Montant mensuel', 'Statut'],
        rows: data.clients.map((c) => [
          c.companyName,
          c.contactName,
          c.email,
          c.phone,
          packMap.get(c.packId) ?? c.packId,
          c.startDate,
          c.monthlyAmount,
          c.status === 'actif' ? 'Actif' : 'En pause',
        ]),
      };
    case 'staff':
      return {
        sheetName: 'Personnel',
        headers: ['Nom complet', 'Email', 'Téléphone', 'Poste', 'Date embauche', 'Salaire mensuel', 'Statut'],
        rows: data.staff.map((s) => [
          s.fullName,
          s.email,
          s.phone,
          s.role,
          s.hireDate,
          s.salary,
          s.status === 'actif' ? 'Actif' : 'Inactif',
        ]),
      };
    case 'invoices': {
      const paidByInv = new Map<string, number>();
      for (const p of data.payments) {
        paidByInv.set(p.invoiceId, (paidByInv.get(p.invoiceId) ?? 0) + p.amount);
      }
      return {
        sheetName: 'Factures',
        headers: ['Numéro', 'Objet', 'Client', 'Émission', 'Échéance', 'Total HT', 'TVA (%)', 'Total TTC', 'Payé', 'Reste dû', 'Statut'],
        rows: data.invoices.map((inv) => {
          const t = calculateQuoteTotals(inv.items, inv.globalDiscountPercent, inv.taxRate);
          const paid = Math.round((paidByInv.get(inv.id) ?? 0) * 100) / 100;
          const remaining = Math.max(0, Math.round((t.totalTTC - paid) * 100) / 100);
          return [
            inv.number,
            inv.title,
            inv.clientName,
            inv.issueDate,
            inv.dueDate,
            t.totalHT,
            inv.taxRate,
            t.totalTTC,
            paid,
            remaining,
            INVOICE_STATUS_LABELS[inv.status],
          ];
        }),
      };
    }
    case 'quotes':
      return {
        sheetName: 'Devis',
        headers: ['Numéro', 'Objet', 'Client', 'Émission', 'Validité', 'Total HT', 'TVA (%)', 'Total TTC', 'Statut'],
        rows: data.quotes.map((q) => {
          const t = calculateQuoteTotals(q.items, q.globalDiscountPercent, q.taxRate);
          return [
            q.number,
            q.title,
            q.clientName,
            q.issueDate,
            q.validUntil,
            t.totalHT,
            q.taxRate,
            t.totalTTC,
            QUOTE_STATUS_LABELS[q.status],
          ];
        }),
      };
    case 'payments':
      return {
        sheetName: 'Paiements',
        headers: ['Date', 'Facture', 'Client', 'Montant', 'Mode', 'Référence', 'Notes'],
        rows: data.payments.map((p) => [
          p.date,
          p.invoiceNumber,
          p.clientName,
          p.amount,
          METHOD_LABELS[p.method],
          p.reference ?? '',
          p.notes ?? '',
        ]),
      };
    case 'finances':
      return {
        sheetName: 'Finances',
        headers: ['Date', 'Type', 'Libellé', 'Catégorie', 'Contrepartie', 'Montant', 'Mode', 'Statut', 'Référence', 'Récurrent', 'Notes'],
        rows: data.financeEntries.map((f) => [
          f.date,
          f.type === 'revenu' ? 'Revenu' : 'Dépense',
          f.title,
          f.category,
          f.counterparty,
          f.amount,
          METHOD_LABELS[f.method],
          f.status === 'valide' ? 'Validé' : 'En attente',
          f.reference ?? '',
          f.recurring ? 'Oui' : 'Non',
          f.notes ?? '',
        ]),
      };
    case 'events':
      return {
        sheetName: 'Calendrier',
        headers: ['Titre', 'Type', 'Date', 'Début', 'Fin', 'Journée entière', 'Client', 'Collaborateur', 'Lieu', 'Priorité', 'Statut'],
        rows: data.events.map((e) => [
          e.title,
          e.type,
          e.date,
          e.allDay ? '' : e.startTime,
          e.allDay ? '' : e.endTime,
          e.allDay ? 'Oui' : 'Non',
          e.clientId ? (clientMap.get(e.clientId) ?? '') : '',
          e.staffId ? (staffMap.get(e.staffId) ?? '') : '',
          e.location ?? '',
          e.priority,
          e.status,
        ]),
      };
    case 'packs':
      return {
        sheetName: 'Packs',
        headers: ['Nom du pack', 'Catégorie', 'Prix mensuel', 'Clients actifs', 'Populaire', 'Actif', 'Description'],
        rows: data.packs.map((p) => [
          p.name,
          p.serviceCategory,
          p.price,
          data.clients.filter((c) => c.packId === p.id && c.status === 'actif').length,
          p.isPopular ? 'Oui' : 'Non',
          p.isActive ? 'Oui' : 'Non',
          p.description,
        ]),
      };
  }
}

function buildSummarySheetRows(data: AgencyDataset, company: CompanyProfile, currency: CurrencyCode): (string | number)[][] {
  const activeClients = data.clients.filter((c) => c.status === 'actif');
  const mrr = activeClients.reduce((s, c) => s + c.monthlyAmount, 0);
  const activeStaff = data.staff.filter((s) => s.status === 'actif');
  const payroll = activeStaff.reduce((s, m) => s + m.salary, 0);
  const totalPayments = data.payments.reduce((s, p) => s + p.amount, 0);
  const extraRev = data.financeEntries.filter((f) => f.type === 'revenu').reduce((s, f) => s + f.amount, 0);
  const totalExpenses = data.financeEntries.filter((f) => f.type === 'depense').reduce((s, f) => s + f.amount, 0);
  const netProfit = totalPayments + extraRev - totalExpenses;
  const totalInvoiced = data.invoices
    .filter((i) => i.status !== 'annulee' && i.status !== 'brouillon')
    .reduce((s, i) => s + getInvoiceTotalTTC(i), 0);

  return [
    ['Indicateur', 'Valeur', 'Unité / Note'],
    ['Entreprise', company.name, company.email || ''],
    ['Date d’export', todayFileDate(), 'Format ISO'],
    ['Devise', currency, ''],
    ['Clients actifs', activeClients.length, `Sur ${data.clients.length} total`],
    ['Revenu mensuel récurrent (MRR)', Math.round(mrr * 100) / 100, currency],
    ['ARR projeté (12 mois)', Math.round(mrr * 12 * 100) / 100, currency],
    ['Collaborateurs actifs', activeStaff.length, `Sur ${data.staff.length} total`],
    ['Masse salariale mensuelle', Math.round(payroll * 100) / 100, currency],
    ['Total facturé TTC', Math.round(totalInvoiced * 100) / 100, `${data.invoices.length} factures`],
    ['Total encaissé (Paiements)', Math.round(totalPayments * 100) / 100, `${data.payments.length} règlements`],
    ['Revenus additionnels', Math.round(extraRev * 100) / 100, currency],
    ['Total dépenses', Math.round(totalExpenses * 100) / 100, currency],
    ['Bénéfice net estimé', Math.round(netProfit * 100) / 100, currency],
    ['Nombre de devis', data.quotes.length, ''],
    ['Nombre d’événements', data.events.length, ''],
  ];
}

// ---------- REAL EXCEL (.xlsx) EXPORTS ----------

export function exportToExcel(
  entity: ExportEntity,
  data: AgencyDataset,
  company: CompanyProfile,
  currency: CurrencyCode
): string {
  const wb = XLSX.utils.book_new();
  const slug = fileSlug(company.name || 'expert-digital');

  if (entity === 'all') {
    const summaryRows = buildSummarySheetRows(data, company, currency);
    const summaryWs = XLSX.utils.aoa_to_sheet(summaryRows);
    summaryWs['!cols'] = autoFitColumns(summaryRows);
    XLSX.utils.book_append_sheet(wb, summaryWs, 'Synthèse');

    const entities: Exclude<ExportEntity, 'all'>[] = [
      'clients',
      'staff',
      'invoices',
      'quotes',
      'payments',
      'finances',
      'events',
      'packs',
    ];
    for (const ent of entities) {
      const table = buildTableForEntity(ent, data);
      const aoa = [table.headers, ...table.rows];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = autoFitColumns(aoa);
      XLSX.utils.book_append_sheet(wb, ws, table.sheetName);
    }

    const filename = `${slug}-export-complet-${todayFileDate()}.xlsx`;
    XLSX.writeFile(wb, filename);
    return filename;
  }

  const table = buildTableForEntity(entity, data);
  const aoa = [table.headers, ...table.rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = autoFitColumns(aoa);
  XLSX.utils.book_append_sheet(wb, ws, table.sheetName);

  const filename = `${slug}-${fileSlug(table.sheetName)}-${todayFileDate()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

export function exportToCsv(
  entity: Exclude<ExportEntity, 'all'>,
  data: AgencyDataset,
  company: CompanyProfile
): string {
  const table = buildTableForEntity(entity, data);
  const slug = fileSlug(company.name || 'expert-digital');
  const filename = `${slug}-${fileSlug(table.sheetName)}-${todayFileDate()}.csv`;

  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(';') || str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [table.headers.map(escape).join(';'), ...table.rows.map((r) => r.map(escape).join(';'))].join('\n');
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return filename;
}

// ---------- REAL BRANDED PDF EXPORTS ----------

function renderPdfTableSection(
  doc: jsPDF,
  title: string,
  headers: string[],
  rows: (string | number)[][],
  startY: number,
  pageWidth: number,
  pageHeight: number,
  margin: number,
  colWeights?: number[]
): number {
  const contentWidth = pageWidth - margin * 2;
  const weights = colWeights ?? headers.map(() => 1);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const colWidths = weights.map((w) => (w / totalWeight) * contentWidth);

  let y = startY;
  const ensurePage = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = 18;
      drawHeaderRow();
    }
  };

  const drawHeaderRow = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    let x = margin + 2;
    for (let i = 0; i < headers.length; i++) {
      doc.text(sanitizePdfText(headers[i]).slice(0, 26), x, y + 5);
      x += colWidths[i];
    }
    y += 7.5;
  };

  if (y + 20 > pageHeight - 16) {
    doc.addPage();
    y = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(title, margin, y);
  y += 4;

  drawHeaderRow();

  if (rows.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Aucune donnée à afficher.', margin + 2, y + 6);
    return y + 12;
  }

  for (let r = 0; r < rows.length; r++) {
    ensurePage(7);
    if (r % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, 6.5, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(30, 41, 59);
    let x = margin + 2;
    for (let c = 0; c < headers.length; c++) {
      const maxChars = Math.max(8, Math.floor(colWidths[c] * 0.56));
      const val = sanitizePdfText(String(rows[r][c] ?? ''));
      const display = val.length > maxChars ? `${val.slice(0, maxChars - 1)}…` : val;
      doc.text(display, x, y + 4.4);
      x += colWidths[c];
    }
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + 6.5, margin + contentWidth, y + 6.5);
    y += 6.5;
  }

  return y + 8;
}

export function exportToPdf(
  entity: ExportEntity,
  data: AgencyDataset,
  company: CompanyProfile,
  currency: CurrencyCode
): string {
  const isLandscape = entity === 'all' || entity === 'invoices' || entity === 'finances' || entity === 'events' || entity === 'clients';
  const doc = new jsPDF({ orientation: isLandscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = isLandscape ? 297 : 210;
  const pageHeight = isLandscape ? 210 : 297;
  const margin = 14;

  // Brand Header
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, pageWidth, 3.5, 'F');
  drawBrandLogoPdf(doc, margin, 9, 12, company.logoDataUrl);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(company.name), margin + 15, 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    sanitizePdfText(`${EXPORT_ENTITY_LABELS[entity]} · Édité le ${formatDate(todayFileDate(), 'fr')}`),
    margin + 15,
    19.5
  );

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, 25, pageWidth - margin, 25);

  let y = 32;
  const slug = fileSlug(company.name || 'expert-digital');

  if (entity === 'all') {
    const summaryRows = buildSummarySheetRows(data, company, currency);
    y = renderPdfTableSection(
      doc,
      'Synthèse exécutive',
      summaryRows[0] as string[],
      summaryRows.slice(1),
      y,
      pageWidth,
      pageHeight,
      margin,
      [2.2, 1.4, 1.4]
    );

    const sections: Exclude<ExportEntity, 'all'>[] = [
      'clients',
      'staff',
      'invoices',
      'quotes',
      'payments',
      'finances',
      'packs',
    ];
    for (const sec of sections) {
      const table = buildTableForEntity(sec, data);
      y = renderPdfTableSection(
        doc,
        `${EXPORT_ENTITY_LABELS[sec]} (${table.rows.length})`,
        table.headers,
        table.rows,
        y,
        pageWidth,
        pageHeight,
        margin
      );
    }

    const filename = `${slug}-rapport-complet-${todayFileDate()}.pdf`;
    addPdfFooters(doc, company.name, pageWidth, pageHeight, margin);
    doc.save(filename);
    return filename;
  }

  const table = buildTableForEntity(entity, data);
  const formattedRows = table.rows.map((row) =>
    row.map((cell, idx) => {
      const h = table.headers[idx].toLowerCase();
      if (typeof cell === 'number' && (h.includes('montant') || h.includes('total') || h.includes('salaire') || h.includes('prix') || h.includes('payé') || h.includes('reste'))) {
        return pdfMoney(cell, currency);
      }
      return cell;
    })
  );

  renderPdfTableSection(
    doc,
    `${EXPORT_ENTITY_LABELS[entity]} (${table.rows.length} entrées)`,
    table.headers,
    formattedRows,
    y,
    pageWidth,
    pageHeight,
    margin
  );

  addPdfFooters(doc, company.name, pageWidth, pageHeight, margin);
  const filename = `${slug}-${fileSlug(table.sheetName)}-${todayFileDate()}.pdf`;
  doc.save(filename);
  return filename;
}

function addPdfFooters(doc: jsPDF, companyName: string, pageWidth: number, pageHeight: number, margin: number) {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(sanitizePdfText(companyName), margin, pageHeight - 7);
    doc.text(`Page ${i} / ${totalPages}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
  }
}

// ---------- DOWNLOADABLE IMPORT TEMPLATES ----------

export function downloadImportTemplate(entity: ImportEntity, format: 'xlsx' | 'csv'): string {
  const specs: Record<ImportEntity, { headers: string[]; example: (string | number)[]; name: string }> = {
    clients: {
      name: 'modele-import-clients',
      headers: ['Entreprise', 'Contact', 'Email', 'Téléphone', 'Pack', 'Début contrat', 'Montant mensuel', 'Statut'],
      example: ['Studio Lumière', 'Claire Martin', 'claire@studio-lumiere.fr', '+33 6 12 34 56 78', 'SEO', todayFileDate(), 1490, 'Actif'],
    },
    staff: {
      name: 'modele-import-personnel',
      headers: ['Nom complet', 'Email', 'Téléphone', 'Poste', 'Date embauche', 'Salaire mensuel', 'Statut'],
      example: ['Thomas Bernard', 't.bernard@expert-digital.fr', '+33 6 98 76 54 32', 'Expert SEO', todayFileDate(), 3200, 'Actif'],
    },
    finances: {
      name: 'modele-import-finances',
      headers: ['Date', 'Type', 'Libellé', 'Catégorie', 'Contrepartie', 'Montant', 'Mode', 'Statut', 'Référence', 'Récurrent', 'Notes'],
      example: [todayFileDate(), 'Dépense', 'Abonnement Adobe Creative', 'Logiciels & SaaS', 'Adobe', 69.99, 'Carte', 'Validé', 'INV-AD-2026', 'Oui', 'Licence équipe design'],
    },
    events: {
      name: 'modele-import-calendrier',
      headers: ['Titre', 'Type', 'Date', 'Début', 'Fin', 'Journée entière', 'Lieu', 'Priorité', 'Statut', 'Description'],
      example: ['Point mensuel SEO', 'rendez_vous', todayFileDate(), '10:00', '11:00', 'Non', 'Google Meet', 'normale', 'planifie', 'Revue des positions et objectifs'],
    },
  };

  const spec = specs[entity];
  if (format === 'csv') {
    const filename = `${spec.name}.csv`;
    const csv = [spec.headers.join(';'), spec.example.join(';')].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return filename;
  }

  const wb = XLSX.utils.book_new();
  const aoa = [spec.headers, spec.example];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = autoFitColumns(aoa);
  XLSX.utils.book_append_sheet(wb, ws, 'Modèle');
  const filename = `${spec.name}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

// ---------- REAL EXCEL / CSV PARSING & MAPPING ----------

function normalizeHeader(h: string): string {
  return String(h ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseNumberValue(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val ?? '')
    .replace(/[€$£\s\u00A0\u202F]|dh|mad|chf/gi, '')
    .replace(',', '.');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseDateValue(val: unknown): string {
  if (!val) return todayFileDate();
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const frMatch = str.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (frMatch) {
    return `${frMatch[3]}-${frMatch[2].padStart(2, '0')}-${frMatch[1].padStart(2, '0')}`;
  }
  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return todayFileDate();
}

function findColumn(row: Record<string, unknown>, aliases: string[]): unknown {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const normAlias = normalizeHeader(alias);
    const exact = entries.find(([k]) => normalizeHeader(k) === normAlias);
    if (exact !== undefined && exact[1] !== '' && exact[1] !== null && exact[1] !== undefined) {
      return exact[1];
    }
  }
  for (const alias of aliases) {
    const normAlias = normalizeHeader(alias);
    const partial = entries.find(([k]) => normalizeHeader(k).includes(normAlias));
    if (partial !== undefined && partial[1] !== '' && partial[1] !== null && partial[1] !== undefined) {
      return partial[1];
    }
  }
  return undefined;
}

function resolvePackId(rawPack: unknown, packs: ServicePack[]): string {
  const str = normalizeHeader(String(rawPack ?? ''));
  if (!str) return packs[0]?.id ?? 'pack-social';
  const found = packs.find(
    (p) =>
      p.id.toLowerCase() === str ||
      normalizeHeader(p.name).includes(str) ||
      normalizeHeader(p.shortName).includes(str) ||
      normalizeHeader(p.serviceCategory).includes(str) ||
      str.includes(normalizeHeader(p.serviceCategory))
  );
  return found?.id ?? packs[0]?.id ?? 'pack-social';
}

function resolvePaymentMethod(raw: unknown): PaymentMethod {
  const s = normalizeHeader(String(raw ?? ''));
  if (s.includes('carte') || s.includes('cb') || s.includes('card')) return 'carte';
  if (s.includes('prelev') || s.includes('sepa') || s.includes('direct')) return 'prelevement';
  if (s.includes('cheq')) return 'cheque';
  return 'virement';
}

export interface ParsedImportRow<T> {
  rowNumber: number;
  data: T;
  error?: string;
  isDuplicate?: boolean;
}

export interface ParsedImportResult<T> {
  sheetName: string;
  totalRows: number;
  validRows: ParsedImportRow<T>[];
  errorRows: ParsedImportRow<T>[];
  duplicateCount: number;
  headers: string[];
}

export async function parseImportFile(
  file: File,
  entity: ImportEntity,
  existing: AgencyDataset
): Promise<ParsedImportResult<unknown>> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Le fichier ne contient aucune feuille exploitable.');
  }

  const sheet = workbook.Sheets[sheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  if (rawObjects.length === 0) {
    throw new Error('Aucune ligne de données trouvée dans ce fichier.');
  }

  const headers = Object.keys(rawObjects[0] ?? {});
  const validRows: ParsedImportRow<unknown>[] = [];
  const errorRows: ParsedImportRow<unknown>[] = [];
  let duplicateCount = 0;

  rawObjects.forEach((raw, idx) => {
    const rowNumber = idx + 2;

    if (entity === 'clients') {
      const companyName = String(
        findColumn(raw, ['entreprise', 'societe', 'company', 'client', 'raison sociale', 'nom']) ?? ''
      ).trim();
      const contactName = String(
        findColumn(raw, ['contact', 'referent', 'responsable', 'interlocuteur']) ?? ''
      ).trim();
      const email = String(findColumn(raw, ['email', 'mail', 'courriel', 'e-mail']) ?? '').trim();
      const phone = String(findColumn(raw, ['telephone', 'tel', 'phone', 'mobile']) ?? '').trim();
      const packId = resolvePackId(findColumn(raw, ['pack', 'offre', 'service', 'formule']), existing.packs);
      const startDate = parseDateValue(findColumn(raw, ['debut', 'date', 'start', 'signature']));
      const rawAmount = findColumn(raw, ['montant', 'tarif', 'prix', 'mensuel', 'amount', 'mrr']);
      const fallbackPrice = existing.packs.find((p) => p.id === packId)?.price ?? 0;
      const monthlyAmount = rawAmount !== undefined ? Math.max(0, parseNumberValue(rawAmount)) : fallbackPrice;
      const rawStatus = normalizeHeader(String(findColumn(raw, ['statut', 'status', 'etat']) ?? 'actif'));
      const status: ClientStatus = rawStatus.includes('pause') || rawStatus.includes('inactif') ? 'en_pause' : 'actif';

      const data: Omit<Client, 'id'> = {
        companyName,
        contactName: contactName || companyName,
        email,
        phone,
        packId,
        startDate,
        monthlyAmount,
        status,
      };

      if (!companyName) {
        errorRows.push({ rowNumber, data, error: 'Nom d’entreprise manquant' });
        return;
      }

      const isDuplicate = existing.clients.some(
        (c) =>
          normalizeHeader(c.companyName) === normalizeHeader(companyName) ||
          (email && c.email && c.email.toLowerCase() === email.toLowerCase())
      );
      if (isDuplicate) duplicateCount += 1;
      validRows.push({ rowNumber, data, isDuplicate });
      return;
    }

    if (entity === 'staff') {
      const fullName = String(
        findColumn(raw, ['nom complet', 'nom', 'collaborateur', 'employe', 'name', 'full name']) ?? ''
      ).trim();
      const email = String(findColumn(raw, ['email', 'mail', 'courriel', 'e-mail']) ?? '').trim();
      const phone = String(findColumn(raw, ['telephone', 'tel', 'phone', 'mobile']) ?? '').trim();
      const rawRole = normalizeHeader(String(findColumn(raw, ['poste', 'role', 'fonction', 'job']) ?? ''));
      const matchedRole =
        STAFF_ROLES.find(
          (r) =>
            normalizeHeader(r) === rawRole ||
            normalizeHeader(r).includes(rawRole) ||
            (rawRole && rawRole.includes(normalizeHeader(r).split(' ')[0]))
        ) ?? 'Community Manager';
      const hireDate = parseDateValue(findColumn(raw, ['embauche', 'date', 'hire', 'entree']));
      const salary = Math.max(0, parseNumberValue(findColumn(raw, ['salaire', 'salary', 'remuneration', 'paie'])));
      const rawStatus = normalizeHeader(String(findColumn(raw, ['statut', 'status', 'etat']) ?? 'actif'));
      const status: StaffStatus = rawStatus.includes('inactif') || rawStatus.includes('parti') ? 'inactif' : 'actif';

      const data: Omit<StaffMember, 'id'> = {
        fullName,
        email,
        phone,
        role: matchedRole as StaffRole,
        hireDate,
        salary,
        status,
      };

      if (!fullName) {
        errorRows.push({ rowNumber, data, error: 'Nom complet manquant' });
        return;
      }

      const isDuplicate = existing.staff.some(
        (s) =>
          normalizeHeader(s.fullName) === normalizeHeader(fullName) ||
          (email && s.email && s.email.toLowerCase() === email.toLowerCase())
      );
      if (isDuplicate) duplicateCount += 1;
      validRows.push({ rowNumber, data, isDuplicate });
      return;
    }

    if (entity === 'finances') {
      const date = parseDateValue(findColumn(raw, ['date', 'echeance']));
      const rawType = normalizeHeader(String(findColumn(raw, ['type', 'nature', 'sens']) ?? 'depense'));
      const type: FinanceEntryType =
        rawType.includes('revenu') || rawType.includes('recette') || rawType.includes('entree') || rawType.includes('income')
          ? 'revenu'
          : 'depense';
      const title = String(
        findColumn(raw, ['libelle', 'titre', 'description', 'intitule', 'title', 'label']) ?? ''
      ).trim();
      const rawCategory = String(findColumn(raw, ['categorie', 'category', 'poste']) ?? '').trim();
      const category = (rawCategory || 'Autre') as RevenueCategory | ExpenseCategory;
      const counterparty = String(
        findColumn(raw, ['contrepartie', 'fournisseur', 'client', 'source', 'tiers']) ?? ''
      ).trim();
      const amount = Math.abs(parseNumberValue(findColumn(raw, ['montant', 'amount', 'valeur', 'prix', 'total'])));
      const method = resolvePaymentMethod(findColumn(raw, ['mode', 'methode', 'paiement', 'method']));
      const rawStatus = normalizeHeader(String(findColumn(raw, ['statut', 'status']) ?? 'valide'));
      const status: FinanceStatus = rawStatus.includes('attente') || rawStatus.includes('pending') ? 'en_attente' : 'valide';
      const reference = String(findColumn(raw, ['reference', 'ref', 'numero']) ?? '').trim() || undefined;
      const rawRecurring = normalizeHeader(String(findColumn(raw, ['recurrent', 'recurring', 'mensuel']) ?? ''));
      const recurring = rawRecurring === 'oui' || rawRecurring === 'true' || rawRecurring === '1' || rawRecurring === 'yes';
      const notes = String(findColumn(raw, ['notes', 'note', 'commentaire']) ?? '').trim() || undefined;

      const data: Omit<FinanceEntry, 'id' | 'createdAt'> = {
        type,
        title,
        category,
        amount,
        date,
        method,
        status,
        counterparty: counterparty || '—',
        reference,
        recurring,
        notes,
      };

      if (!title || amount <= 0) {
        errorRows.push({
          rowNumber,
          data,
          error: !title ? 'Libellé manquant' : 'Montant invalide ou nul',
        });
        return;
      }

      const isDuplicate = existing.financeEntries.some(
        (f) =>
          f.date === date &&
          normalizeHeader(f.title) === normalizeHeader(title) &&
          Math.abs(f.amount - amount) < 0.01
      );
      if (isDuplicate) duplicateCount += 1;
      validRows.push({ rowNumber, data, isDuplicate });
      return;
    }

    // events
    const title = String(findColumn(raw, ['titre', 'title', 'evenement', 'objet', 'nom']) ?? '').trim();
    const rawType = normalizeHeader(String(findColumn(raw, ['type', 'categorie']) ?? 'rendez_vous'));
    const type: CalendarEventType = rawType.includes('echeance')
      ? 'echeance'
      : rawType.includes('reunion')
        ? 'reunion'
        : rawType.includes('livraison')
          ? 'livraison'
          : 'rendez_vous';
    const date = parseDateValue(findColumn(raw, ['date', 'jour']));
    const startTime = String(findColumn(raw, ['debut', 'heure debut', 'start']) ?? '09:00').trim() || '09:00';
    const endTime = String(findColumn(raw, ['fin', 'heure fin', 'end']) ?? '10:00').trim() || '10:00';
    const rawAllDay = normalizeHeader(String(findColumn(raw, ['journee', 'all day']) ?? ''));
    const allDay = rawAllDay === 'oui' || rawAllDay === 'true' || rawAllDay === 'yes';
    const location = String(findColumn(raw, ['lieu', 'location', 'adresse', 'lien']) ?? '').trim() || undefined;
    const rawPriority = normalizeHeader(String(findColumn(raw, ['priorite', 'priority']) ?? 'normale'));
    const priority: CalendarEventPriority = rawPriority.includes('haute')
      ? 'haute'
      : rawPriority.includes('basse')
        ? 'basse'
        : 'normale';
    const rawStatus = normalizeHeader(String(findColumn(raw, ['statut', 'status']) ?? 'planifie'));
    const status: CalendarEventStatus = rawStatus.includes('termin')
      ? 'termine'
      : rawStatus.includes('annul')
        ? 'annule'
        : 'planifie';
    const description = String(findColumn(raw, ['description', 'notes', 'details']) ?? '').trim() || undefined;

    const data: Omit<CalendarEvent, 'id'> = {
      title,
      type,
      date,
      startTime,
      endTime,
      allDay,
      location,
      description,
      priority,
      status,
    };

    if (!title) {
      errorRows.push({ rowNumber, data, error: 'Titre manquant' });
      return;
    }

    const isDuplicate = existing.events.some(
      (e) => e.date === date && normalizeHeader(e.title) === normalizeHeader(title)
    );
    if (isDuplicate) duplicateCount += 1;
    validRows.push({ rowNumber, data, isDuplicate });
  });

  return {
    sheetName,
    totalRows: rawObjects.length,
    validRows,
    errorRows,
    duplicateCount,
    headers,
  };
}
