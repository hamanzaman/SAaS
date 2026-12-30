import type { jsPDF } from 'jspdf';

let cachedDefaultLogoPng: string | null = null;

function renderDefaultLogoPng(): string | null {
  if (cachedDefaultLogoPng) return cachedDefaultLogoPng;
  if (typeof document === 'undefined') return null;

  const size = 256;
  const s = size / 100;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Rounded badge clip matching UI border radius
  const radius = 18 * s;
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.clip();

  // Electric blue to obsidian radial gradient background
  const bg = ctx.createRadialGradient(10 * s, 90 * s, 0, 12 * s, 88 * s, 95 * s);
  bg.addColorStop(0, '#93c5fd');
  bg.addColorStop(0.28, '#2563eb');
  bg.addColorStop(0.58, '#0f1b5c');
  bg.addColorStop(0.88, '#030712');
  bg.addColorStop(1, '#020308');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const solid = ctx.createLinearGradient(0, 0, size, size);
  solid.addColorStop(0, '#f8fafc');
  solid.addColorStop(1, '#cbd5e1');

  const waveFade = ctx.createLinearGradient(25 * s, 50 * s, 72 * s, 28 * s);
  waveFade.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  waveFade.addColorStop(0.55, 'rgba(226, 232, 240, 0.92)');
  waveFade.addColorStop(1, 'rgba(248, 250, 252, 1)');

  ctx.lineWidth = 9 * s;
  ctx.lineCap = 'butt';

  // 1. Top outer wave bar
  ctx.strokeStyle = solid;
  ctx.beginPath();
  ctx.moveTo(22 * s, 39 * s);
  ctx.bezierCurveTo(38 * s, 39 * s, 44 * s, 21 * s, 61 * s, 21 * s);
  ctx.lineTo(79 * s, 21 * s);
  ctx.stroke();

  // 2. Upper inner wave bar (fading out of center spine)
  ctx.strokeStyle = waveFade;
  ctx.beginPath();
  ctx.moveTo(26 * s, 51 * s);
  ctx.bezierCurveTo(40 * s, 51 * s, 46 * s, 34 * s, 61 * s, 34 * s);
  ctx.lineTo(71 * s, 34 * s);
  ctx.stroke();

  // 3. Lower inner wave bar
  ctx.strokeStyle = solid;
  ctx.beginPath();
  ctx.moveTo(22 * s, 51 * s);
  ctx.bezierCurveTo(38 * s, 51 * s, 44 * s, 66 * s, 61 * s, 66 * s);
  ctx.lineTo(71 * s, 66 * s);
  ctx.stroke();

  // 4. Bottom outer wave bar
  ctx.strokeStyle = solid;
  ctx.beginPath();
  ctx.moveTo(22 * s, 63 * s);
  ctx.bezierCurveTo(38 * s, 63 * s, 44 * s, 79 * s, 61 * s, 79 * s);
  ctx.lineTo(79 * s, 79 * s);
  ctx.stroke();

  cachedDefaultLogoPng = canvas.toDataURL('image/png');
  return cachedDefaultLogoPng;
}

function drawVectorFallback(doc: jsPDF, x: number, y: number, size: number): void {
  doc.setFillColor(15, 27, 92);
  doc.roundedRect(x, y, size, size, size * 0.18, size * 0.18, 'F');
  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size * 0.95);
  doc.text('E', x + size / 2, y + size * 0.67, { align: 'center' });
}

export function drawBrandLogoPdf(
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  logoDataUrl?: string | null
): void {
  if (logoDataUrl) {
    try {
      const format = logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoDataUrl, format, x, y, size, size);
      return;
    } catch {
      // Fall through to default Expert Digital brand emblem
    }
  }

  try {
    const pngDataUrl = renderDefaultLogoPng();
    if (pngDataUrl) {
      doc.addImage(pngDataUrl, 'PNG', x, y, size, size);
      return;
    }
  } catch {
    // Fall through to simple vector badge if canvas rendering fails
  }

  drawVectorFallback(doc, x, y, size);
}
