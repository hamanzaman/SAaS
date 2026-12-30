import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type {
  CalendarEvent,
  CalendarEventPriority,
  CalendarEventStatus,
  CalendarEventType,
} from '../../types';

interface EventModalProps {
  open: boolean;
  editingEvent: CalendarEvent | null;
  initialDate: string;
  onClose: () => void;
  onRequestDelete: (event: CalendarEvent) => void;
}

const EVENT_TYPE_OPTIONS: { value: CalendarEventType; label: string; activeClass: string }[] = [
  {
    value: 'rendez_vous',
    label: 'Rendez-vous',
    activeClass: 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
  },
  {
    value: 'echeance',
    label: 'Échéance',
    activeClass: 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
  },
  {
    value: 'reunion',
    label: 'Réunion',
    activeClass: 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
  },
  {
    value: 'livraison',
    label: 'Livraison',
    activeClass: 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
];

export function EventModal({
  open,
  editingEvent,
  initialDate,
  onClose,
  onRequestDelete,
}: EventModalProps) {
  const { clients, staff, addEvent, updateEvent, addToast } = useApp();

  const [title, setTitle] = useState('');
  const [type, setType] = useState<CalendarEventType>('rendez_vous');
  const [date, setDate] = useState(initialDate);
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [clientId, setClientId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<CalendarEventPriority>('normale');
  const [status, setStatus] = useState<CalendarEventStatus>('planifie');

  useEffect(() => {
    if (!open) return;
    if (editingEvent) {
      setTitle(editingEvent.title);
      setType(editingEvent.type);
      setDate(editingEvent.date);
      setAllDay(editingEvent.allDay);
      setStartTime(editingEvent.startTime || '10:00');
      setEndTime(editingEvent.endTime || '11:00');
      setClientId(editingEvent.clientId ?? '');
      setStaffId(editingEvent.staffId ?? '');
      setLocation(editingEvent.location ?? '');
      setDescription(editingEvent.description ?? '');
      setPriority(editingEvent.priority);
      setStatus(editingEvent.status);
    } else {
      setTitle('');
      setType('rendez_vous');
      setDate(initialDate);
      setAllDay(false);
      setStartTime('10:00');
      setEndTime('11:00');
      setClientId('');
      setStaffId('');
      setLocation('');
      setDescription('');
      setPriority('normale');
      setStatus('planifie');
    }
  }, [editingEvent, initialDate, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      addToast('Veuillez saisir un titre pour cet événement.', 'error');
      return;
    }
    if (!date) {
      addToast('Veuillez choisir une date valide.', 'error');
      return;
    }
    if (!allDay && endTime <= startTime) {
      addToast('L\'heure de fin doit être postérieure à l\'heure de début.', 'error');
      return;
    }

    const payload = {
      title: title.trim(),
      type,
      date,
      allDay,
      startTime: allDay ? '00:00' : startTime,
      endTime: allDay ? '23:59' : endTime,
      clientId: clientId || undefined,
      staffId: staffId || undefined,
      location: location.trim() || undefined,
      description: description.trim() || undefined,
      priority,
      status,
    };

    if (editingEvent) {
      updateEvent(editingEvent.id, payload);
    } else {
      addEvent(payload);
    }
    onClose();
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
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 my-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {editingEvent ? 'Modifier l\'événement' : 'Nouveau rendez-vous ou échéance'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Associé directement à vos clients et collaborateurs Expert Digital.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Type Selector */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Type d'événement
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {EVENT_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setType(opt.value);
                        if (opt.value === 'echeance' && !editingEvent) {
                          setAllDay(true);
                          setPriority('haute');
                        }
                      }}
                      className={`h-9 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                        type === opt.value
                          ? opt.activeClass
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700/80'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Titre *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex : Point mensuel stratégie SEO, Échéance facture..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {/* Date & Time Row */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                    <Clock className="h-3 w-3" />
                    Début
                  </label>
                  <input
                    type="time"
                    disabled={allDay}
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                    <Clock className="h-3 w-3" />
                    Fin
                  </label>
                  <input
                    type="time"
                    disabled={allDay}
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                  />
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Événement / échéance sur toute la journée</span>
              </label>

              {/* Client & Staff Relations */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Client associé
                  </label>
                  <select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Aucun client spécifique</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Collaborateur responsable
                  </label>
                  <select
                    value={staffId}
                    onChange={(e) => setStaffId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Non assigné</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} — {s.role}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Priority & Status */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Priorité
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as CalendarEventPriority)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="basse">Basse</option>
                    <option value="normale">Normale</option>
                    <option value="haute">Haute</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Statut
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CalendarEventStatus)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="planifie">Planifié</option>
                    <option value="termine">Terminé</option>
                    <option value="annule">Annulé</option>
                  </select>
                </div>
              </div>

              {/* Location */}
              <div>
                <label className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <MapPin className="h-3 w-3" />
                  Lieu ou lien de visioconférence
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ex : Google Meet, Bureau Paris, Téléphone…"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {/* Description */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Notes / Ordre du jour
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Objectifs du rendez-vous, livrables attendus ou détails utiles…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div>
                  {editingEvent && (
                    <button
                      type="button"
                      onClick={() => onRequestDelete(editingEvent)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Supprimer</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {editingEvent && editingEvent.status !== 'termine' && (
                    <button
                      type="button"
                      onClick={() => {
                        setStatus('termine');
                        updateEvent(editingEvent.id, {
                          title: title.trim() || editingEvent.title,
                          type,
                          date,
                          allDay,
                          startTime: allDay ? '00:00' : startTime,
                          endTime: allDay ? '23:59' : endTime,
                          clientId: clientId || undefined,
                          staffId: staffId || undefined,
                          location: location.trim() || undefined,
                          description: description.trim() || undefined,
                          priority,
                          status: 'termine',
                        });
                        onClose();
                      }}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Terminer</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Annuler
                  </button>

                  <button
                    type="submit"
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap"
                  >
                    <Save className="h-4 w-4" />
                    <span>{editingEvent ? 'Mettre à jour' : 'Enregistrer'}</span>
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
