import { AnimatePresence, motion } from 'framer-motion';
import { FileUp, Save, UploadCloud, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { DocumentCategory, StoredDocument } from '../../types';
import { saveFileBlob } from '../../utils/fileBlobStore';
import { generateId } from '../../utils/format';

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  contrats: 'Contrats',
  devis: 'Devis',
  factures: 'Factures',
  clients: 'Fichiers clients',
  autres: 'Autres',
};

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

interface DocumentUploadModalProps {
  open: boolean;
  defaultCategory?: DocumentCategory;
  initialFile?: File | null;
  editingDoc?: StoredDocument | null;
  onClose: () => void;
}

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

export function DocumentUploadModal({
  open,
  defaultCategory = 'contrats',
  initialFile = null,
  editingDoc = null,
  onClose,
}: DocumentUploadModalProps) {
  const { clients, addDocument, updateDocument, addToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DocumentCategory>(defaultCategory);
  const [clientId, setClientId] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [notes, setNotes] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingDoc) {
      setSelectedFile(null);
      setName(editingDoc.name);
      setCategory(editingDoc.category);
      setClientId(editingDoc.clientId ?? '');
      setTagsInput(editingDoc.tags.join(', '));
      setNotes(editingDoc.notes ?? '');
      return;
    }

    setSelectedFile(initialFile);
    setName(initialFile?.name ?? '');
    setCategory(defaultCategory);
    setClientId('');
    setTagsInput('');
    setNotes('');
  }, [defaultCategory, editingDoc, initialFile, open]);

  const acceptFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) {
      addToast('Le fichier dépasse la limite recommandée de 25 Mo.', 'error');
      return;
    }
    setSelectedFile(file);
    if (!name.trim() || !editingDoc) {
      setName(file.name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      addToast('Veuillez renseigner le nom du document.', 'error');
      return;
    }

    const client = clients.find((c) => c.id === clientId);
    const tags = tagsInput
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 6);

    setSubmitting(true);
    try {
      if (editingDoc) {
        updateDocument(editingDoc.id, {
          name: trimmedName,
          category,
          clientId: client?.id,
          clientName: client?.companyName,
          tags,
          notes: notes.trim() || undefined,
        });
        onClose();
        return;
      }

      if (!selectedFile) {
        addToast('Veuillez sélectionner ou déposer un fichier à importer.', 'error');
        return;
      }

      const newId = generateId('doc');
      const saved = await saveFileBlob(newId, selectedFile);
      addDocument(
        {
          name: trimmedName,
          category,
          clientId: client?.id,
          clientName: client?.companyName,
          mimeType: selectedFile.type || 'application/octet-stream',
          size: selectedFile.size,
          tags,
          notes: notes.trim() || undefined,
          starred: false,
          hasBlob: saved,
        },
        newId
      );
      if (!saved) {
        addToast('Métadonnées enregistrées, mais stockage binaire local indisponible.', 'info');
      }
      onClose();
    } finally {
      setSubmitting(false);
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
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <FileUp className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {editingDoc ? 'Modifier le document' : 'Importer un fichier'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Stockage persistant local (PDF, images, Office, ZIP, CSV…).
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

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              {!editingDoc && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    acceptFile(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-7 text-center transition-colors ${
                    dragActive
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 bg-slate-50/70 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800/40'
                  }`}
                >
                  <UploadCloud className="h-8 w-8 text-indigo-500" />
                  {selectedFile ? (
                    <div className="mt-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {selectedFile.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatFileSize(selectedFile.size)} · Cliquer pour remplacer
                      </p>
                    </div>
                  ) : (
                    <div className="mt-2">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        Glissez un fichier ici ou parcourez
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Taille maximale : 25 Mo
                      </p>
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => acceptFile(e.target.files?.[0])}
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Nom du document *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex : Contrat-prestation-client-2026.pdf"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Dossier
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {(Object.keys(DOCUMENT_CATEGORY_LABELS) as DocumentCategory[]).map((key) => (
                      <option key={key} value={key}>
                        {DOCUMENT_CATEGORY_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Client associé
                  </label>
                  <select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Document interne / général</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Tags (séparés par des virgules)
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Ex : Signé, SEO, 2026"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Notes (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contexte, date de renouvellement, version…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>{editingDoc ? 'Mettre à jour' : 'Enregistrer'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
