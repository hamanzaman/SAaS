import { jsPDF } from 'jspdf';
import type { AiAuditReport, CompanyProfile } from '../types';
import { formatDate } from './format';
import { drawBrandLogoPdf } from './pdfLogo';

export function exportAiAuditToPdf(report: AiAuditReport, company: CompanyProfile): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = 18;
    }
  };

  // Top accent bar
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Header
  drawBrandLogoPdf(doc, margin, 11, 12, company.logoDataUrl);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(company.name, margin + 15, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Audit de Performance IA · ${formatDate(report.generatedAt.slice(0, 10), 'fr')}`, margin + 15, 22);

  // Score pill top right
  const scoreColor: [number, number, number] =
    report.healthScore >= 75
      ? [16, 185, 129]
      : report.healthScore >= 55
        ? [79, 70, 229]
        : report.healthScore >= 35
          ? [245, 158, 11]
          : [225, 29, 72];
  doc.setFillColor(...scoreColor);
  doc.roundedRect(pageWidth - margin - 38, 11, 38, 14, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(`${report.healthScore}/100`, pageWidth - margin - 19, 17.5, { align: 'center' });
  doc.setFontSize(7.5);
  doc.text(report.healthLabel, pageWidth - margin - 19, 22.5, { align: 'center' });

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, 30, pageWidth - margin, 30);
  y = 38;

  // Executive Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Synthèse exécutive', margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const summaryLines = doc.splitTextToSize(report.executiveSummary, contentWidth);
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 4.8 + 6;

  // Strengths
  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(5, 150, 105);
  doc.text('Points forts', margin, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  for (const s of report.strengths) {
    const lines = doc.splitTextToSize(`• ${s}`, contentWidth - 2);
    ensureSpace(lines.length * 4.5 + 2);
    doc.text(lines, margin + 2, y);
    y += lines.length * 4.5 + 1.5;
  }
  y += 5;

  // Risks
  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(225, 29, 72);
  doc.text('Risques & points de vigilance', margin, y);
  y += 5;

  for (const r of report.risks) {
    const detailLines = doc.splitTextToSize(r.detail, contentWidth - 6);
    ensureSpace(detailLines.length * 4.4 + 10);
    doc.setFillColor(255, 241, 242);
    doc.roundedRect(margin, y - 3.5, contentWidth, detailLines.length * 4.4 + 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${r.title} [${r.severity.toUpperCase()}]`, margin + 3, y + 0.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(detailLines, margin + 3, y + 5);
    y += detailLines.length * 4.4 + 11;
  }
  y += 3;

  // Opportunities
  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(79, 70, 229);
  doc.text('Opportunités de croissance', margin, y);
  y += 5;

  for (const o of report.opportunities) {
    const detailLines = doc.splitTextToSize(o.detail, contentWidth - 6);
    ensureSpace(detailLines.length * 4.4 + 10);
    doc.setFillColor(238, 242, 255);
    doc.roundedRect(margin, y - 3.5, contentWidth, detailLines.length * 4.4 + 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${o.title} — ${o.impact}`, margin + 3, y + 0.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(detailLines, margin + 3, y + 5);
    y += detailLines.length * 4.4 + 11;
  }
  y += 3;

  // Action Plan
  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Plan d’action priorisé', margin, y);
  y += 6;

  for (const a of report.actionPlan) {
    const lines = doc.splitTextToSize(
      `P${a.priority} · ${a.targetArea} — ${a.action} (Impact : ${a.expectedOutcome})`,
      contentWidth - 2
    );
    ensureSpace(lines.length * 4.6 + 3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(lines, margin + 2, y);
    y += lines.length * 4.6 + 2.5;
  }

  doc.save(`Audit-IA-${company.name.replace(/\s+/g, '-')}-${report.generatedAt.slice(0, 10)}.pdf`);
}
