import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { CalendarEvent, Client, FinanceEntry, StaffMember } from '../../types';
import {
  downloadImportTemplate,
  EXPORT_ENTITY_LABELS,
  exportToCsv,
  exportToExcel,
  exportToPdf,
  IMPORT_ENTITY_LABELS,
  parseImportFile,
  type ExportEntity,
  type ImportEntity,
  type ParsedImportResult,
} from '../../utils/dataExchange';

interface DataExchangeModalProps {
  open: boolean;
  initialTab?: 'export' | 'import';
  initialExportEntity?: ExportEntity;
  initialImportEntity?: ImportEntity;
  onClose: () => void;
}

export function DataExchangeModal({
  open,
  initialTab = 'export',
  initialExportEntity = 'all',
  initialImportEntity = 'clients',
  onClose,
}: DataExchangeModalProps) {
  const {
    clients,
    staff,
    packs,
    quotes,
    invoices,
    payments,
    financeEntries,
    events,
    companyProfile,
    preferences,
    importClients,
    importStaff,
    importFinanceEntries,
    importEvents,
    logActivity,
    addToast,
  } = useApp();

  const [tab, setTab] = useState<'export' | 'import'>(initialTab);
  const [exportEntity, setExportEntity] = useState<ExportEntity>(initialExportEntity);
  const [importEntity, setImportEntity] = useState<ImportEntity>(initialImportEntity);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedImportResult<unknown> | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setExportEntity(initialExportEntity);
    setImportEntity(initialImportEntity);
    setParsed(null);
    setParseError(null);
    setSelectedFileName(null);
  }, [initialExportEntity, initialImportEntity, initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  const dataset = useMemo(
    () => ({
      clients,
      staff,
      packs,
      quotes,
      invoices,
      payments,
      financeEntries,
      events,
    }),
    [clients, events, financeEntries, invoices, packs, payments, quotes, staff]
  );

  const entityCounts: Record<ExportEntity, number> = {
    all:
      clients.length +
      staff.length +
      invoices.length +
      quotes.length +
      payments.length +
      financeEntries.length +
      events.length +
      packs.length,
    clients: clients.length,
    staff: staff.length,
    invoices: invoices.length,
    quotes: quotes.length,
    payments: payments.length,
    finances: financeEntries.length,
    events: events.length,
    packs: packs.length,
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!/\.(xlsx|xls|csv)$/.test(lower)) {
      setParseError('Format non pris en charge. Veuillez importer un fichier .xlsx, .xls ou .csv.');
      return;
    }
    setParsing(true);
    setParseError(null);
    setParsed(null);
    setSelectedFileName(file.name);
    try {
      const result = await parseImportFile(file, importEntity, dataset);
      setParsed(result);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Erreur lors de la lecture du fichier.');
    } finally {
      setParsing(false);
    }
  };

  const rowsReadyToImport = useMemo(() => {
    if (!parsed) return [];
    return parsed.validRows.filter((r) => !(skipDuplicates && r.isDuplicate));
  }, [parsed, skipDuplicates]);

  const handleConfirmImport = () => {
    if (rowsReadyToImport.length === 0) return;
    const rawData = rowsReadyToImport.map((r) => r.data);
    if (importEntity === 'clients') {
      importClients(rawData as Omit<Client, 'id'>[]);
    } else if (importEntity === 'staff') {
      importStaff(rawData as Omit<StaffMember, 'id'>[]);
    } else if (importEntity === 'finances') {
      importFinanceEntries(rawData as Omit<FinanceEntry, 'id' | 'createdAt'>[]);
    } else {
      importEvents(rawData as Omit<CalendarEvent, 'id'>[]);
    }
    onClose();
  };

  const handleExportExcel = () => {
    try {
      const file = exportToExcel(exportEntity, dataset, companyProfile, preferences.currency);
      logActivity('report_exported', 'Export Excel généré', `Fichier ${file} téléchargé.`);
      addToast(`Export Excel « ${EXPORT_ENTITY_LABELS[exportEntity]} » téléchargé.`);
    } catch {
      addToast('Impossible de générer le fichier Excel.', 'error');
    }
  };

  const handleExportPdf = () => {
    try {
      const file = exportToPdf(exportEntity, dataset, companyProfile, preferences.currency);
      logActivity('report_exported', 'Export PDF généré', `Fichier ${file} téléchargé.`);
      addToast(`Export PDF « ${EXPORT_ENTITY_LABELS[exportEntity]} » téléchargé.`);
    } catch {
      addToast('Impossible de générer le fichier PDF.', 'error');
    }
  };

  const handleExportCsv = () => {
    if (exportEntity === 'all') {
      handleExportExcel();
      return;
    }
    try {
      const file = exportToCsv(exportEntity, dataset, companyProfile);
      logActivity('report_exported', 'Export CSV généré', `Fichier ${file} téléchargé.`);
      addToast(`Export CSV « ${EXPORT_ENTITY_LABELS[exportEntity]} » téléchargé.`);
    } catch {
      addToast('Impossible de générer le fichier CSV.', 'error');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 my-auto flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Import & Export des données
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Importez Excel/CSV et exportez vos données en Excel (.xlsx), CSV ou PDF.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 border-b border-slate-100 bg-slate-50/70 px-6 pt-3 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setTab('export')}
                className={`inline-flex items-center gap-2 rounded-t-xl border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                  tab === 'export'
                    ? 'border-indigo-600 bg-white text-indigo-700 dark:bg-slate-900 dark:text-indigo-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exporter (Excel / PDF / CSV)</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('import')}
                className={`inline-flex items-center gap-2 rounded-t-xl border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                  tab === 'import'
                    ? 'border-indigo-600 bg-white text-indigo-700 dark:bg-slate-900 dark:text-indigo-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Importer (Excel / CSV)</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {tab === 'export' ? (
                <>
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Choisissez les données à exporter
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(Object.keys(EXPORT_ENTITY_LABELS) as ExportEntity[]).map((key) => {
                        const selected = exportEntity === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setExportEntity(key)}
                            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition-all ${
                              selected
                                ? 'border-indigo-500 bg-indigo-50/70 font-semibold text-indigo-700 ring-1 ring-indigo-500/20 dark:bg-indigo-950/50 dark:text-indigo-300'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200'
                            } ${key === 'all' ? 'sm:col-span-2' : ''}`}
                          >
                            <span className="truncate">{EXPORT_ENTITY_LABELS[key]}</span>
                            <span className="ml-2 shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 tabular-nums dark:bg-slate-700 dark:text-slate-300">
                              {entityCounts[key]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-4 text-center transition-all hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-sm dark:border-emerald-900/60 dark:bg-emerald-950/30"
                    >
                      <FileSpreadsheet className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Excel (.xlsx)
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {exportEntity === 'all' ? 'Multi-onglets + synthèse' : 'Colonnes auto-ajustées'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportPdf}
                      className="flex flex-col items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-4 text-center transition-all hover:-translate-y-0.5 hover:border-rose-400 hover:shadow-sm dark:border-rose-900/60 dark:bg-rose-950/30"
                    >
                      <FileText className="h-6 w-6 text-rose-600 dark:text-rose-400" />
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Rapport PDF
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Mis en page avec logo
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportCsv}
                      disabled={exportEntity === 'all'}
                      className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-center transition-all hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800/60"
                    >
                      <Download className="h-6 w-6 text-slate-600 dark:text-slate-300" />
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          CSV (UTF-8)
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {exportEntity === 'all' ? 'Choisir 1 module' : 'Séparateur point-virgule'}
                        </p>
                      </div>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Target module & templates */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex-1">
                      <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Module de destination
                      </label>
                      <select
                        value={importEntity}
                        onChange={(e) => {
                          setImportEntity(e.target.value as ImportEntity);
                          setParsed(null);
                          setParseError(null);
                          setSelectedFileName(null);
                        }}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        {(Object.keys(IMPORT_ENTITY_LABELS) as ImportEntity[]).map((key) => (
                          <option key={key} value={key}>
                            {IMPORT_ENTITY_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const f = downloadImportTemplate(importEntity, 'xlsx');
                          addToast(`Modèle ${f} téléchargé.`, 'info');
                        }}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Modèle Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const f = downloadImportTemplate(importEntity, 'csv');
                          addToast(`Modèle ${f} téléchargé.`, 'info');
                        }}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Modèle CSV</span>
                      </button>
                    </div>
                  </div>

                  {/* Drop zone */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      void handleFileSelected(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                      dragActive
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                        : 'border-slate-200 bg-slate-50/70 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800/40'
                    }`}
                  >
                    {parsing ? (
                      <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                    ) : (
                      <UploadCloud className="h-8 w-8 text-indigo-500" />
                    )}
                    <p className="mt-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {selectedFileName ?? 'Glissez un fichier Excel (.xlsx, .xls) ou CSV ici'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Détection automatique des colonnes FR/EN, dates et montants
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={(e) => {
                        void handleFileSelected(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </div>

                  {parseError && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{parseError}</span>
                    </div>
                  )}

                  {/* Preview Summary */}
                  {parsed && (
                    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 tabular-nums">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {parsed.validRows.length} valide(s)
                          </span>
                          {parsed.duplicateCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 font-semibold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 tabular-nums">
                              {parsed.duplicateCount} doublon(s)
                            </span>
                          )}
                          {parsed.errorRows.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300 tabular-nums">
                              {parsed.errorRows.length} ignorée(s)
                            </span>
                          )}
                        </div>

                        {parsed.duplicateCount > 0 && (
                          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={skipDuplicates}
                              onChange={(e) => setSkipDuplicates(e.target.checked)}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>Ignorer les doublons</span>
                          </label>
                        )}
                      </div>

                      <div className="max-h-48 overflow-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                              <th className="px-3 py-2">#</th>
                              <th className="px-3 py-2">Aperçu de la ligne</th>
                              <th className="px-3 py-2 text-right">État</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {parsed.validRows.slice(0, 8).map((row) => {
                              const label = summarizeRow(importEntity, row.data);
                              return (
                                <tr key={row.rowNumber}>
                                  <td className="px-3 py-2 font-mono text-slate-400 tabular-nums">
                                    {row.rowNumber}
                                  </td>
                                  <td className="px-3 py-2 text-slate-700 dark:text-slate-200">
                                    {label}
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    {row.isDuplicate ? (
                                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                                        {skipDuplicates ? 'Doublon ignoré' : 'Doublon'}
                                      </span>
                                    ) : (
                                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                        Prêt
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                            {parsed.errorRows.slice(0, 4).map((row) => (
                              <tr key={`err-${row.rowNumber}`} className="bg-rose-50/40 dark:bg-rose-950/20">
                                <td className="px-3 py-2 font-mono text-rose-400 tabular-nums">
                                  {row.rowNumber}
                                </td>
                                <td className="px-3 py-2 text-rose-700 dark:text-rose-300">
                                  {row.error}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                                    Erreur
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={onClose}
                          className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          disabled={rowsReadyToImport.length === 0}
                          onClick={handleConfirmImport}
                          className="inline-flex h-9 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Importer {rowsReadyToImport.length} ligne(s)</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function summarizeRow(entity: ImportEntity, data: unknown): string {
  const row = data as Record<string, unknown>;
  if (entity === 'clients') {
    return `${row.companyName} — ${row.contactName} (${row.monthlyAmount}/mois)`;
  }
  if (entity === 'staff') {
    return `${row.fullName} — ${row.role} (${row.salary}/mois)`;
  }
  if (entity === 'finances') {
    return `${row.date} · ${row.type === 'revenu' ? '+' : '-'}${row.amount} · ${row.title}`;
  }
  return `${row.date} · ${row.title} (${row.type})`;
}
