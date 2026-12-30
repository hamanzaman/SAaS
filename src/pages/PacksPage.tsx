import { AnimatePresence, motion } from 'framer-motion';
import { Check, Pencil, Save, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PackIcon } from '../components/ui/PackIcon';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { ServicePack } from '../types';
import { formatCurrency } from '../utils/format';

export function PacksPage() {
  const { packs, clients, updatePack, preferences, addToast } = useApp();
  const t = useTranslations(preferences.language);

  const [editingPack, setEditingPack] = useState<ServicePack | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [billingNote, setBillingNote] = useState('');
  const [featuresText, setFeaturesText] = useState('');
  const [isPopular, setIsPopular] = useState(false);

  const packStats = useMemo(() => {
    const map: Record<string, { count: number; revenue: number }> = {};
    for (const p of packs) {
      const assigned = clients.filter((c) => c.packId === p.id && c.status === 'actif');
      map[p.id] = {
        count: assigned.length,
        revenue: assigned.reduce((sum, c) => sum + c.monthlyAmount, 0),
      };
    }
    return map;
  }, [clients, packs]);

  useEffect(() => {
    if (!editingPack) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingPack(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingPack]);

  const openEditModal = (pack: ServicePack) => {
    setEditingPack(pack);
    setName(pack.name);
    setDescription(pack.description);
    setPrice(String(pack.price));
    setBillingNote(pack.billingNote);
    setFeaturesText(pack.features.join('\n'));
    setIsPopular(pack.isPopular);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPack) return;
    const numericPrice = Number(price);
    if (!name.trim() || !description.trim()) {
      addToast('Le nom et la description du pack sont obligatoires.', 'error');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      addToast('Veuillez indiquer un tarif mensuel valide.', 'error');
      return;
    }
    const features = featuresText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    updatePack(editingPack.id, {
      name: name.trim(),
      description: description.trim(),
      price: numericPrice,
      billingNote: billingNote.trim(),
      features: features.length > 0 ? features : editingPack.features,
      isPopular,
    });
    setEditingPack(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.packsTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.packsSubtitle}</p>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {packs.length} offres commerciales actives
        </p>
      </div>

      {/* 4 Packs Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        {packs.map((pack, index) => {
          const stats = packStats[pack.id] ?? { count: 0, revenue: 0 };
          return (
            <motion.article
              key={pack.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
              className={`group flex flex-col rounded-2xl border bg-white p-6 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg dark:bg-slate-900 ${
                pack.isPopular
                  ? 'border-indigo-500 ring-1 ring-indigo-500/20 dark:border-indigo-500'
                  : 'border-slate-200/80 hover:border-indigo-200 dark:border-slate-800 dark:hover:border-indigo-800'
              }`}
            >
              {/* Top Icon + Popularity label */}
              <div className="flex items-start justify-between gap-3">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                  style={{ backgroundColor: pack.color }}
                >
                  <PackIcon icon={pack.icon} className="h-5 w-5" />
                </div>
                {pack.isPopular && (
                  <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 whitespace-nowrap dark:bg-indigo-950/70 dark:text-indigo-300">
                    Le plus choisi
                  </span>
                )}
              </div>

              {/* Title & Description */}
              <h2 className="mt-5 font-display text-lg font-bold leading-snug text-slate-900 dark:text-slate-100">
                {pack.name}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                {pack.description}
              </p>

              {/* Price */}
              <div className="mt-5 border-t border-slate-100 pt-5 dark:border-slate-800">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatCurrency(pack.price, preferences.currency)}
                  </span>
                  <span className="text-xs font-medium text-slate-400">/ mois</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{pack.billingNote}</p>
              </div>

              {/* Features List */}
              <ul className="mt-5 flex-1 space-y-2.5">
                {pack.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                    <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
                      <Check className="h-3 w-3 stroke-[2.5]" />
                    </span>
                    <span className="leading-snug">{feature}</span>
                  </li>
                ))}
              </ul>

              {/* Footer Context & Edit Action */}
              <div className="mt-6 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{stats.count} client(s) actif(s)</span>
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {formatCurrency(stats.revenue, preferences.currency)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal(pack)}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    pack.isPopular
                      ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                      : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-300'
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>{t.edit}</span>
                </button>
              </div>
            </motion.article>
          );
        })}
      </div>

      {/* Edit Pack Modal */}
      <AnimatePresence>
        {editingPack && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingPack(null)}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    Modifier le pack
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Catégorie : {editingPack.serviceCategory}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingPack(null)}
                  aria-label="Fermer"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Nom du pack
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Prix mensuel ({preferences.currency})
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="50"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Mention tarifaire
                    </label>
                    <input
                      type="text"
                      value={billingNote}
                      onChange={(e) => setBillingNote(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Description courte
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Prestations incluses (une par ligne)
                  </label>
                  <textarea
                    rows={4}
                    value={featuresText}
                    onChange={(e) => setFeaturesText(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={isPopular}
                    onChange={(e) => setIsPopular(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Mettre en avant comme « Le plus choisi »</span>
                </label>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingPack(null)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                  >
                    <Save className="h-4 w-4" />
                    <span>{t.save}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
