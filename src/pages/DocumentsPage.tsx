import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Download,
  Eye,
  File,
  FileArchive,
  FileImage,
  FileSignature,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderHeart,
  FolderOpen,
  HardDrive,
  LayoutGrid,
  List,
  Pencil,
  Receipt,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DOCUMENT_CATEGORY_LABELS,
  DocumentUploadModal,
  formatFileSize,
} from '../components/documents/DocumentUploadModal';
import { InvoiceDocumentPreview } from '../components/invoices/InvoiceDocumentPreview';
import { QuoteDocumentPreview } from '../components/quotes/QuoteDocumentPreview';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { DocumentCategory, Invoice, Quote, StoredDocument } from '../types';
import { getFileBlob } from '../utils/fileBlobStore';
import { formatDate } from '../utils/format';
import { exportInvoiceToPdf } from '../utils/invoicePdf';
import { calculateQuoteTotals, formatExactCurrency } from '../utils/quoteMath';
import { exportQuoteToPdf } from '../utils/quotePdf';

type FolderFilter = 'all' | 'starred' | DocumentCategory;
type ViewMode = 'grid' | 'list';
type SortKey = 'newest' | 'name' | 'size';

type UnifiedDocItem =
  | {
      kind: 'stored';
      id: string;
      name: string;
      category: DocumentCategory;
      clientId?: string;
      clientName?: string;
      date: string; // ISO or YYYY-MM-DD
      size: number;
      starred: boolean;
      tags: string[];
      doc: StoredDocument;
    }
  | {
      kind: 'quote';
      id: string;
      name: string;
      category: 'devis';
      clientId?: string;
      clientName?: string;
      date: string;
      size: number;
      starred: boolean;
      tags: string[];
      amountTTC: number;
      quote: Quote;
    }
  | {
      kind: 'invoice';
      id: string;
      name: string;
      category: 'factures';
      clientId?: string;
      clientName?: string;
      date: string;
      size: number;
      starred: boolean;
      tags: string[];
      amountTTC: number;
      invoice: Invoice;
    };

const CATEGORY_BADGE_STYLES: Record<DocumentCategory, string> = {
  contrats: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  devis: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  factures: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  clients: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  autres: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

const QUOTE_STATUS_LABELS: Record<Quote['status'], string> = {
  brouillon: 'Brouillon',
  envoye: 'Envoyé',
  accepte: 'Accepté',
  refuse: 'Refusé',
};

const INVOICE_STATUS_LABELS: Record<Invoice['status'], string> = {
  brouillon: 'Brouillon',
  envoyee: 'Envoyée',
  partielle: 'Partielle',
  payee: 'Payée',
  en_retard: 'En retard',
  annulee: 'Annulée',
};

function getFileVisual(mimeType: string, name: string) {
  const lower = name.toLowerCase();
  if (mimeType.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif|svg)$/.test(lower)) {
    return {
      Icon: FileImage,
      wrap: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
      label: 'Image',
    };
  }
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
    return {
      Icon: FileText,
      wrap: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
      label: 'PDF',
    };
  }
  if (
    mimeType.includes('spreadsheet') ||
    mimeType.includes('excel') ||
    mimeType === 'text/csv' ||
    /\.(xlsx|xls|csv)$/.test(lower)
  ) {
    return {
      Icon: FileSpreadsheet,
      wrap: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
      label: 'Tableur',
    };
  }
  if (mimeType.includes('zip') || mimeType.includes('compressed') || /\.(zip|rar|7z|tar)$/.test(lower)) {
    return {
      Icon: FileArchive,
      wrap: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
      label: 'Archive',
    };
  }
  return {
    Icon: File,
    wrap: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    label: 'Fichier',
  };
}

function triggerDownload(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function DocumentsPage() {
  const {
    documents,
    quotes,
    invoices,
    payments,
    clients,
    companyProfile,
    preferences,
    deleteDocument,
    toggleDocumentStar,
    setActiveSection,
    addToast,
  } = useApp();
  const t = useTranslations(preferences.language);

  const [activeFolder, setActiveFolder] = useState<FolderFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('newest');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [editingDoc, setEditingDoc] = useState<StoredDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StoredDocument | null>(null);
  const [previewItem, setPreviewItem] = useState<UnifiedDocItem | null>(null);
  const [isPageDragging, setIsPageDragging] = useState(false);
  const dragCounterRef = useRef(0);

  // Blob preview state for uploaded files
  const [blobLoading, setBlobLoading] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blobText, setBlobText] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    setBlobUrl(null);
    setBlobText(null);

    if (previewItem?.kind === 'stored' && previewItem.doc.hasBlob) {
      setBlobLoading(true);
      getFileBlob(previewItem.doc.id)
        .then(async (blob) => {
          if (!active || !blob) return;
          const mime = previewItem.doc.mimeType || blob.type || '';
          const lower = previewItem.doc.name.toLowerCase();
          if (
            mime.startsWith('text/') ||
            mime === 'application/json' ||
            /\.(txt|md|csv|json|xml|log)$/.test(lower)
          ) {
            const text = await blob.text();
            if (active) setBlobText(text.slice(0, 12000));
          } else {
            objectUrl = URL.createObjectURL(blob);
            if (active) setBlobUrl(objectUrl);
          }
        })
        .catch(() => {
          if (active) addToast('Impossible de charger l’aperçu du fichier.', 'error');
        })
        .finally(() => {
          if (active) setBlobLoading(false);
        });
    } else {
      setBlobLoading(false);
    }

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [addToast, previewItem]);

  useEffect(() => {
    if (!previewItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewItem]);

  const unifiedItems = useMemo<UnifiedDocItem[]>(() => {
    const storedItems: UnifiedDocItem[] = documents.map((doc) => ({
      kind: 'stored',
      id: doc.id,
      name: doc.name,
      category: doc.category,
      clientId: doc.clientId,
      clientName: doc.clientName,
      date: doc.updatedAt || doc.uploadedAt,
      size: doc.size,
      starred: Boolean(doc.starred),
      tags: doc.tags,
      doc,
    }));

    const quoteItems: UnifiedDocItem[] = quotes.map((qt) => {
      const totals = calculateQuoteTotals(qt.items, qt.globalDiscountPercent, qt.taxRate);
      return {
        kind: 'quote',
        id: `sync-quote-${qt.id}`,
        name: `${qt.number} — ${qt.title}`,
        category: 'devis',
        clientId: qt.clientId,
        clientName: qt.clientName,
        date: qt.issueDate,
        size: 0,
        starred: false,
        tags: ['Sync. auto', QUOTE_STATUS_LABELS[qt.status]],
        amountTTC: totals.totalTTC,
        quote: qt,
      };
    });

    const invoiceItems: UnifiedDocItem[] = invoices.map((inv) => {
      const totals = calculateQuoteTotals(inv.items, inv.globalDiscountPercent, inv.taxRate);
      return {
        kind: 'invoice',
        id: `sync-invoice-${inv.id}`,
        name: `${inv.number} — ${inv.title}`,
        category: 'factures',
        clientId: inv.clientId,
        clientName: inv.clientName,
        date: inv.issueDate,
        size: 0,
        starred: false,
        tags: ['Sync. auto', INVOICE_STATUS_LABELS[inv.status]],
        amountTTC: totals.totalTTC,
        invoice: inv,
      };
    });

    return [...storedItems, ...quoteItems, ...invoiceItems];
  }, [documents, invoices, quotes]);

  const folderStats = useMemo(() => {
    const map: Record<FolderFilter, { count: number; size: number }> = {
      all: { count: 0, size: 0 },
      contrats: { count: 0, size: 0 },
      devis: { count: 0, size: 0 },
      factures: { count: 0, size: 0 },
      clients: { count: 0, size: 0 },
      autres: { count: 0, size: 0 },
      starred: { count: 0, size: 0 },
    };
    for (const item of unifiedItems) {
      map.all.count += 1;
      map.all.size += item.size;
      map[item.category].count += 1;
      map[item.category].size += item.size;
      if (item.starred) {
        map.starred.count += 1;
        map.starred.size += item.size;
      }
    }
    return map;
  }, [unifiedItems]);

  const totalStorageSize = useMemo(
    () => documents.reduce((acc, doc) => acc + (doc.size || 0), 0),
    [documents]
  );

  const totalSyncedCount = quotes.length + invoices.length;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedItems
      .filter((item) => {
        if (activeFolder === 'starred' && !item.starred) return false;
        if (activeFolder !== 'all' && activeFolder !== 'starred' && item.category !== activeFolder) {
          return false;
        }
        if (clientFilter && item.clientId !== clientFilter) return false;
        if (q) {
          const hay = [
            item.name,
            item.clientName ?? '',
            DOCUMENT_CATEGORY_LABELS[item.category],
            ...item.tags,
            item.kind === 'stored' ? item.doc.notes ?? '' : '',
            item.kind === 'quote' ? item.quote.number : '',
            item.kind === 'invoice' ? item.invoice.number : '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === 'name') return a.name.localeCompare(b.name, 'fr');
        if (sortKey === 'size') return b.size - a.size || b.date.localeCompare(a.date);
        return b.date.localeCompare(a.date);
      });
  }, [activeFolder, clientFilter, searchQuery, sortKey, unifiedItems]);

  const handleDownloadStored = useCallback(
    async (doc: StoredDocument) => {
      if (!doc.hasBlob) {
        addToast('Ce document d’exemple ne contient pas de fichier binaire.', 'info');
        return;
      }
      const blob = await getFileBlob(doc.id);
      if (!blob) {
        addToast('Fichier introuvable dans le stockage local.', 'error');
        return;
      }
      const url = URL.createObjectURL(blob);
      triggerDownload(url, doc.name);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      addToast(`Téléchargement de « ${doc.name} » lancé.`, 'success');
    },
    [addToast]
  );

  const handleDownloadItem = useCallback(
    (item: UnifiedDocItem) => {
      if (item.kind === 'stored') {
        void handleDownloadStored(item.doc);
      } else if (item.kind === 'quote') {
        exportQuoteToPdf(item.quote, companyProfile, preferences.currency);
        addToast(`PDF du devis ${item.quote.number} exporté.`, 'success');
      } else {
        const invPayments = payments.filter((p) => p.invoiceId === item.invoice.id);
        exportInvoiceToPdf(item.invoice, companyProfile, preferences.currency, invPayments);
        addToast(`PDF de la facture ${item.invoice.number} exporté.`, 'success');
      }
    },
    [addToast, companyProfile, handleDownloadStored, payments, preferences.currency]
  );

  const defaultUploadCategory: DocumentCategory =
    activeFolder === 'all' || activeFolder === 'starred' ? 'contrats' : activeFolder;

  const openUploadModal = (file: File | null = null) => {
    setEditingDoc(null);
    setDroppedFile(file);
    setUploadOpen(true);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) {
      dragCounterRef.current += 1;
      setIsPageDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsPageDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsPageDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      openUploadModal(file);
    }
  };

  const folderCards: {
    id: FolderFilter;
    label: string;
    icon: typeof Folder;
    accent: string;
    activeRing: string;
  }[] = [
    {
      id: 'all',
      label: 'Tous',
      icon: FolderOpen,
      accent: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
      activeRing: 'border-indigo-500 ring-2 ring-indigo-500/20',
    },
    {
      id: 'contrats',
      label: 'Contrats',
      icon: FileSignature,
      accent: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
      activeRing: 'border-indigo-500 ring-2 ring-indigo-500/20',
    },
    {
      id: 'devis',
      label: 'Devis',
      icon: FileText,
      accent: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
      activeRing: 'border-violet-500 ring-2 ring-violet-500/20',
    },
    {
      id: 'factures',
      label: 'Factures',
      icon: Receipt,
      accent: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
      activeRing: 'border-emerald-500 ring-2 ring-emerald-500/20',
    },
    {
      id: 'clients',
      label: 'Fichiers clients',
      icon: Users,
      accent: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
      activeRing: 'border-sky-500 ring-2 ring-sky-500/20',
    },
    {
      id: 'autres',
      label: 'Autres',
      icon: Folder,
      accent: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      activeRing: 'border-slate-500 ring-2 ring-slate-500/20',
    },
    {
      id: 'starred',
      label: 'Favoris',
      icon: FolderHeart,
      accent: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
      activeRing: 'border-amber-500 ring-2 ring-amber-500/20',
    },
  ];

  const previewPayments =
    previewItem?.kind === 'invoice'
      ? payments.filter((p) => p.invoiceId === previewItem.invoice.id)
      : [];

  return (
    <div
      className="relative space-y-6"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Full-page drag & drop overlay */}
      <AnimatePresence>
        {isPageDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/40 backdrop-blur-[2px]"
          >
            <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-indigo-400 bg-white/95 px-10 py-12 text-center shadow-2xl dark:bg-slate-900/95">
              <UploadCloud className="h-12 w-12 text-indigo-600 dark:text-indigo-400" />
              <p className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Déposez votre fichier ici
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Il sera classé dans « {DOCUMENT_CATEGORY_LABELS[defaultUploadCategory]} »
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-[28px]">
            {t.documentsTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.documentsSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Vue grille"
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                viewMode === 'grid'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Grille</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Vue liste"
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Liste</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => openUploadModal(null)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            <span>Importer un fichier</span>
          </button>
        </div>
      </div>

      {/* Compact Storage KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <FolderOpen className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total documents</p>
            <p className="mt-0.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {unifiedItems.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <RefreshCw className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Devis & factures synchronisés
            </p>
            <p className="mt-0.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {totalSyncedCount}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
            <HardDrive className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Espace utilisé (fichiers)
            </p>
            <p className="mt-0.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatFileSize(totalStorageSize)}
            </p>
          </div>
        </div>
      </div>

      {/* Folder Cards Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {folderCards.map((folder) => {
          const Icon = folder.icon;
          const stats = folderStats[folder.id];
          const isActive = activeFolder === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => setActiveFolder(folder.id)}
              className={`flex flex-col items-start rounded-2xl border bg-white p-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900 ${
                isActive
                  ? folder.activeRing
                  : 'border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${folder.accent}`}>
                <Icon className="h-4 w-4" />
              </div>
              <p className="mt-2.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100 w-full">
                {folder.label}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {stats.count} fichier{stats.count > 1 ? 's' : ''}
                {stats.size > 0 ? ` · ${formatFileSize(stats.size)}` : ''}
              </p>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par nom, client, tag ou numéro…"
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 dark:hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            aria-label="Filtrer par client"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">Tous les clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName}
              </option>
            ))}
          </select>

          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            aria-label="Trier les documents"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="newest">Plus récents</option>
            <option value="name">Nom A–Z</option>
            <option value="size">Taille</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <UploadCloud className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            Aucun document dans ce dossier
          </h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            Glissez-déposez un fichier sur cette page ou ajustez vos filtres de recherche.
          </p>
          <button
            type="button"
            onClick={() => openUploadModal(null)}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            <Upload className="h-4 w-4" />
            <span>Importer un fichier</span>
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredItems.map((item) => {
            const isStored = item.kind === 'stored';
            const visual =
              item.kind === 'stored'
                ? getFileVisual(item.doc.mimeType, item.doc.name)
                : item.kind === 'quote'
                  ? {
                      Icon: FileText,
                      wrap: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
                      label: 'Devis PDF',
                    }
                  : {
                      Icon: Receipt,
                      wrap: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                      label: 'Facture PDF',
                    };
            const Icon = visual.Icon;

            return (
              <div
                key={item.id}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${visual.wrap}`}>
                      <Icon className="h-5 w-5" />
                    </div>

                    <div className="flex items-center gap-1">
                      {isStored ? (
                        <button
                          type="button"
                          onClick={() => toggleDocumentStar(item.doc.id)}
                          aria-label={item.starred ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              item.starred ? 'fill-amber-400 text-amber-400' : ''
                            }`}
                          />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          <RefreshCw className="h-2.5 w-2.5" />
                          Sync. auto
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="mt-3 block w-full text-left"
                  >
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 transition-colors group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                      {item.name}
                    </p>
                  </button>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${CATEGORY_BADGE_STYLES[item.category]}`}
                    >
                      {DOCUMENT_CATEGORY_LABELS[item.category]}
                    </span>
                    {item.kind === 'stored' && item.doc.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {tag}
                      </span>
                    ))}
                    {item.kind !== 'stored' && (
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
                        {formatExactCurrency(item.amountTTC, preferences.currency)}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <p className="truncate">{item.clientName || 'Interne / général'}</p>
                    <p className="font-mono text-[11px] tabular-nums">
                      {formatDate(item.date.slice(0, 10), 'fr')}
                      {isStored ? ` · ${formatFileSize(item.size)}` : ` · ${visual.label}`}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      title="Aperçu"
                      aria-label="Aperçu"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    {(item.kind !== 'stored' || item.doc.hasBlob) && (
                      <button
                        type="button"
                        onClick={() => handleDownloadItem(item)}
                        title={item.kind === 'stored' ? 'Télécharger' : 'Télécharger PDF'}
                        aria-label="Télécharger"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {isStored ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDoc(item.doc);
                            setDroppedFile(null);
                            setUploadOpen(true);
                          }}
                          title="Modifier"
                          aria-label="Modifier"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item.doc)}
                          title="Supprimer"
                          aria-label="Supprimer"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSection(item.kind === 'quote' ? 'quotes' : 'invoices')
                        }
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                      >
                        <span>{item.kind === 'quote' ? 'Devis' : 'Facturation'}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Dossier</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Taille / Montant</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredItems.map((item) => {
                  const isStored = item.kind === 'stored';
                  const visual =
                    item.kind === 'stored'
                      ? getFileVisual(item.doc.mimeType, item.doc.name)
                      : item.kind === 'quote'
                        ? {
                            Icon: FileText,
                            wrap: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
                            label: 'Devis PDF',
                          }
                        : {
                            Icon: Receipt,
                            wrap: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
                            label: 'Facture PDF',
                          };
                  const Icon = visual.Icon;

                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${visual.wrap}`}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setPreviewItem(item)}
                              className="truncate font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 max-w-[300px] block text-left"
                            >
                              {item.name}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1">
                              {!isStored && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                  <RefreshCw className="h-2.5 w-2.5" />
                                  Sync. auto
                                </span>
                              )}
                              {item.tags.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${CATEGORY_BADGE_STYLES[item.category]}`}
                        >
                          {DOCUMENT_CATEGORY_LABELS[item.category]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {item.clientName || 'Interne'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {formatDate(item.date.slice(0, 10), 'fr')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200 whitespace-nowrap">
                        {item.kind === 'stored'
                          ? formatFileSize(item.size)
                          : formatExactCurrency(item.amountTTC, preferences.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {isStored && (
                            <button
                              type="button"
                              onClick={() => toggleDocumentStar(item.doc.id)}
                              title="Favori"
                              aria-label="Favori"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  item.starred ? 'fill-amber-400 text-amber-400' : ''
                                }`}
                              />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            title="Aperçu"
                            aria-label="Aperçu"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {(item.kind !== 'stored' || item.doc.hasBlob) && (
                            <button
                              type="button"
                              onClick={() => handleDownloadItem(item)}
                              title="Télécharger"
                              aria-label="Télécharger"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                          )}
                          {isStored ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingDoc(item.doc);
                                  setDroppedFile(null);
                                  setUploadOpen(true);
                                }}
                                title="Modifier"
                                aria-label="Modifier"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item.doc)}
                                title="Supprimer"
                                aria-label="Supprimer"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setActiveSection(item.kind === 'quote' ? 'quotes' : 'invoices')
                              }
                              title="Ouvrir le module"
                              aria-label="Ouvrir le module"
                              className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                            >
                              <ArrowUpRight className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload / Edit Modal */}
      <DocumentUploadModal
        open={uploadOpen}
        defaultCategory={defaultUploadCategory}
        initialFile={droppedFile}
        editingDoc={editingDoc}
        onClose={() => {
          setUploadOpen(false);
          setDroppedFile(null);
          setEditingDoc(null);
        }}
      />

      {/* Delete Confirm Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Supprimer ce document ?"
        description={
          deleteTarget
            ? `Le fichier « ${deleteTarget.name} » sera définitivement retiré de l’espace de stockage.`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) {
            deleteDocument(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Preview Modal */}
      <AnimatePresence>
        {previewItem && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewItem(null)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 my-auto flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                    {previewItem.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {DOCUMENT_CATEGORY_LABELS[previewItem.category]} ·{' '}
                    {previewItem.clientName || 'Interne / général'} ·{' '}
                    {formatDate(previewItem.date.slice(0, 10), 'fr')}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {(previewItem.kind !== 'stored' || previewItem.doc.hasBlob) && (
                    <button
                      type="button"
                      onClick={() => handleDownloadItem(previewItem)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{previewItem.kind === 'stored' ? 'Télécharger' : 'Exporter PDF'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    aria-label="Fermer"
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto bg-slate-50 p-5 dark:bg-slate-950/60">
                {previewItem.kind === 'quote' && (
                  <QuoteDocumentPreview
                    quote={previewItem.quote}
                    company={companyProfile}
                    currency={preferences.currency}
                  />
                )}

                {previewItem.kind === 'invoice' && (
                  <InvoiceDocumentPreview
                    invoice={previewItem.invoice}
                    company={companyProfile}
                    currency={preferences.currency}
                    payments={previewPayments}
                  />
                )}

                {previewItem.kind === 'stored' && (
                  <div className="space-y-4">
                    {blobLoading ? (
                      <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                        Chargement de l’aperçu…
                      </div>
                    ) : previewItem.doc.hasBlob && blobUrl && previewItem.doc.mimeType.startsWith('image/') ? (
                      <div className="flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                        <img
                          src={blobUrl}
                          alt={previewItem.doc.name}
                          className="max-h-[60vh] rounded-xl object-contain"
                        />
                      </div>
                    ) : previewItem.doc.hasBlob && blobUrl && previewItem.doc.mimeType === 'application/pdf' ? (
                      <iframe
                        src={blobUrl}
                        title={previewItem.doc.name}
                        className="h-[65vh] w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-800"
                      />
                    ) : previewItem.doc.hasBlob && blobText !== null ? (
                      <pre className="max-h-[60vh] overflow-auto rounded-2xl border border-slate-200 bg-white p-4 font-mono text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        {blobText}
                      </pre>
                    ) : (
                      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <File className="h-6 w-6" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {previewItem.doc.hasBlob
                            ? 'Aperçu direct non disponible pour ce format'
                            : 'Fiche de document d’exemple'}
                        </p>
                        <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                          {previewItem.doc.hasBlob
                            ? 'Utilisez le bouton « Télécharger » ci-dessus pour ouvrir le fichier sur votre appareil.'
                            : 'Cette entrée sert de modèle de démonstration. Importez un vrai fichier pour activer l’aperçu et le téléchargement.'}
                        </p>
                      </div>
                    )}

                    {/* Metadata Summary */}
                    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
                      <div>
                        <p className="text-slate-400">Taille</p>
                        <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatFileSize(previewItem.doc.size)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Format</p>
                        <p className="mt-0.5 truncate font-medium text-slate-900 dark:text-slate-100">
                          {previewItem.doc.mimeType || 'Inconnu'}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Ajouté le</p>
                        <p className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                          {formatDate(previewItem.doc.uploadedAt.slice(0, 10), 'fr')}
                        </p>
                      </div>
                      {previewItem.doc.notes && (
                        <div className="sm:col-span-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                          <p className="text-slate-400">Notes</p>
                          <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                            {previewItem.doc.notes}
                          </p>
                        </div>
                      )}
                      {previewItem.doc.tags.length > 0 && (
                        <div className="sm:col-span-3 flex flex-wrap gap-1.5">
                          {previewItem.doc.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
