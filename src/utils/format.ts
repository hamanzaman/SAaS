import type { CurrencyCode, Language } from '../types';

const CURRENCY_MAP: Record<CurrencyCode, { symbol: string; locale: string }> = {
  EUR: { symbol: '€', locale: 'fr-FR' },
  USD: { symbol: '$', locale: 'en-US' },
  CHF: { symbol: 'CHF', locale: 'fr-CH' },
  MAD: { symbol: 'DH', locale: 'fr-MA' },
};

export function formatCurrency(amount: number, currency: CurrencyCode = 'EUR'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  try {
    return new Intl.NumberFormat(CURRENCY_MAP[currency].locale, {
      style: 'currency',
      currency: currency === 'MAD' ? 'MAD' : currency,
      maximumFractionDigits: 0,
    }).format(safe);
  } catch {
    return `${safe.toLocaleString('fr-FR')} ${CURRENCY_MAP[currency].symbol}`;
  }
}

export function formatDate(dateStr: string, lang: Language = 'fr'): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const locale = lang === 'en' ? 'en-GB' : lang === 'es' ? 'es-ES' : 'fr-FR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatRelativeTime(iso: string, lang: Language = 'fr'): string {
  const now = Date.now();
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.max(0, Math.floor((now - ts) / 60000));

  if (diffMin < 1) {
    return lang === 'en' ? 'Just now' : lang === 'es' ? 'Ahora mismo' : 'À l\'instant';
  }
  if (diffMin < 60) {
    return lang === 'en'
      ? `${diffMin} min ago`
      : lang === 'es'
      ? `Hace ${diffMin} min`
      : `Il y a ${diffMin} min`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return lang === 'en'
      ? `${diffHours}h ago`
      : lang === 'es'
      ? `Hace ${diffHours} h`
      : `Il y a ${diffHours} h`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    return lang === 'en' ? 'Yesterday' : lang === 'es' ? 'Ayer' : 'Hier';
  }
  if (diffDays < 30) {
    return lang === 'en'
      ? `${diffDays}d ago`
      : lang === 'es'
      ? `Hace ${diffDays} d`
      : `Il y a ${diffDays} j`;
  }
  return formatDate(iso, lang);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ED';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
