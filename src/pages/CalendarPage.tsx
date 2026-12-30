import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  MapPin,
  Plus,
  Search,
  User,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { EventModal } from '../components/calendar/EventModal';
import { AnimatedCounter } from '../components/ui/AnimatedCounter';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { CalendarEvent, CalendarEventStatus, CalendarEventType } from '../types';

type CalendarView = 'month' | 'week' | 'agenda';

const DAY_NAMES_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const TYPE_META: Record<
  CalendarEventType,
  { label: string; chipClass: string; badgeClass: string; dotColor: string }
> = {
  rendez_vous: {
    label: 'Rendez-vous',
    chipClass:
      'bg-indigo-50 text-indigo-800 border-indigo-200/70 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-900',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
    dotColor: '#4f46e5',
  },
  echeance: {
    label: 'Échéance',
    chipClass:
      'bg-rose-50 text-rose-800 border-rose-200/70 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-900',
    badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
    dotColor: '#e11d48',
  },
  reunion: {
    label: 'Réunion',
    chipClass:
      'bg-violet-50 text-violet-800 border-violet-200/70 hover:bg-violet-100 dark:bg-violet-950/60 dark:text-violet-200 dark:border-violet-900',
    badgeClass: 'bg-violet-50 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
    dotColor: '#7c3aed',
  },
  livraison: {
    label: 'Livraison',
    chipClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200/70 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-900',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
    dotColor: '#059669',
  },
};

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

function startOfWeekMonday(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
  const day = copy.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function buildMonthGrid(anchor: Date): { date: Date; iso: string; inMonth: boolean }[] {
  const firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12, 0, 0);
  const gridStart = startOfWeekMonday(firstOfMonth);
  const cells: { date: Date; iso: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    cells.push({
      date: d,
      iso: toIsoDate(d),
      inMonth: d.getMonth() === anchor.getMonth(),
    });
  }
  return cells;
}

function buildWeekDays(anchor: Date): { date: Date; iso: string }[] {
  const start = startOfWeekMonday(anchor);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return { date: d, iso: toIsoDate(d) };
  });
}

function exportIcsCalendar(events: CalendarEvent[], companyName: string): void {
  const fmt = (dateIso: string, time: string) =>
    `${dateIso.replace(/-/g, '')}T${(time || '09:00').replace(':', '')}00`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${companyName}//Agenda//FR`,
    'CALSCALE:GREGORIAN',
  ];
  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@expert-digital.local`);
    if (ev.allDay) {
      const compact = ev.date.replace(/-/g, '');
      lines.push(`DTSTART;VALUE=DATE:${compact}`);
      lines.push(`DTEND;VALUE=DATE:${compact}`);
    } else {
      lines.push(`DTSTART:${fmt(ev.date, ev.startTime)}`);
      lines.push(`DTEND:${fmt(ev.date, ev.endTime)}`);
    }
    lines.push(`SUMMARY:${ev.title.replace(/\n/g, ' ')}`);
    if (ev.location) lines.push(`LOCATION:${ev.location.replace(/\n/g, ' ')}`);
    if (ev.description) lines.push(`DESCRIPTION:${ev.description.replace(/\n/g, ' ')}`);
    lines.push(`STATUS:${ev.status === 'annule' ? 'CANCELLED' : 'CONFIRMED'}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'calendrier-expert-digital.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function CalendarPage() {
  const {
    events,
    clients,
    staff,
    companyProfile,
    preferences,
    updateEvent,
    deleteEvent,
    toggleEventStatus,
    addToast,
  } = useApp();
  const t = useTranslations(preferences.language);
  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const [view, setView] = useState<CalendarView>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);

  const [typeFilter, setTypeFilter] = useState<'all' | CalendarEventType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | CalendarEventStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [modalInitialDate, setModalInitialDate] = useState<string>(todayIso);
  const [pendingDelete, setPendingDelete] = useState<CalendarEvent | null>(null);

  const [draggedEventId, setDraggedEventId] = useState<string | null>(null);
  const [dropTargetIso, setDropTargetIso] = useState<string | null>(null);

  const locale = preferences.language === 'en' ? 'en-GB' : preferences.language === 'es' ? 'es-ES' : 'fr-FR';

  const getClientName = (clientId?: string) =>
    clients.find((c) => c.id === clientId)?.companyName ?? '';
  const getStaffName = (staffId?: string) =>
    staff.find((s) => s.id === staffId)?.fullName ?? '';

  // Filtered events
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...events]
      .filter((ev) => {
        const matchesType = typeFilter === 'all' || ev.type === typeFilter;
        const matchesStatus = statusFilter === 'all' || ev.status === statusFilter;
        const matchesQuery =
          !q ||
          ev.title.toLowerCase().includes(q) ||
          (ev.location ?? '').toLowerCase().includes(q) ||
          (ev.description ?? '').toLowerCase().includes(q) ||
          getClientName(ev.clientId).toLowerCase().includes(q) ||
          getStaffName(ev.staffId).toLowerCase().includes(q);
        return matchesType && matchesStatus && matchesQuery;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        return a.startTime.localeCompare(b.startTime);
      });
  }, [clients, events, searchQuery, staff, statusFilter, typeFilter]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const ev of filteredEvents) {
      if (!map[ev.date]) map[ev.date] = [];
      map[ev.date].push(ev);
    }
    return map;
  }, [filteredEvents]);

  // Stats
  const monthKey = `${cursorDate.getFullYear()}-${String(cursorDate.getMonth() + 1).padStart(2, '0')}`;
  const eventsThisMonth = useMemo(
    () => events.filter((ev) => ev.date.startsWith(monthKey)),
    [events, monthKey]
  );
  const upcomingAppointments = useMemo(
    () =>
      events.filter(
        (ev) => ev.date >= todayIso && ev.status === 'planifie' && ev.type !== 'echeance'
      ).length,
    [events, todayIso]
  );
  const activeDeadlines = useMemo(
    () => events.filter((ev) => ev.type === 'echeance' && ev.status === 'planifie'),
    [events]
  );
  const completedCount = useMemo(
    () => events.filter((ev) => ev.status === 'termine').length,
    [events]
  );
  const overdueDeadlinesCount = useMemo(
    () => activeDeadlines.filter((ev) => ev.date < todayIso).length,
    [activeDeadlines, todayIso]
  );

  // Period grid data
  const monthCells = useMemo(() => buildMonthGrid(cursorDate), [cursorDate]);
  const weekDays = useMemo(() => buildWeekDays(cursorDate), [cursorDate]);

  const selectedDayEvents = useMemo(
    () => eventsByDate[selectedDateIso] ?? [],
    [eventsByDate, selectedDateIso]
  );

  const upcomingDeadlinesList = useMemo(
    () =>
      [...activeDeadlines]
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5),
    [activeDeadlines]
  );

  // Agenda grouped by date
  const agendaGroups = useMemo(() => {
    const groups: { date: string; items: CalendarEvent[] }[] = [];
    for (const ev of filteredEvents) {
      const last = groups[groups.length - 1];
      if (!last || last.date !== ev.date) {
        groups.push({ date: ev.date, items: [ev] });
      } else {
        last.items.push(ev);
      }
    }
    return groups;
  }, [filteredEvents]);

  // Period heading
  const periodLabel = useMemo(() => {
    if (view === 'week') {
      const start = weekDays[0]?.date;
      const end = weekDays[6]?.date;
      if (!start || !end) return '';
      const sFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(start);
      const eFmt = new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(end);
      return `${sFmt} — ${eFmt}`;
    }
    const raw = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
      cursorDate
    );
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [cursorDate, locale, view, weekDays]);

  const goPrev = () => {
    const next = new Date(cursorDate);
    if (view === 'week') {
      next.setDate(next.getDate() - 7);
    } else {
      next.setMonth(next.getMonth() - 1);
    }
    setCursorDate(next);
  };

  const goNext = () => {
    const next = new Date(cursorDate);
    if (view === 'week') {
      next.setDate(next.getDate() + 7);
    } else {
      next.setMonth(next.getMonth() + 1);
    }
    setCursorDate(next);
  };

  const goToday = () => {
    const now = new Date();
    setCursorDate(now);
    setSelectedDateIso(toIsoDate(now));
  };

  const openCreateModal = (dateIso: string) => {
    setEditingEvent(null);
    setModalInitialDate(dateIso);
    setSelectedDateIso(dateIso);
    setModalOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setModalInitialDate(ev.date);
    setSelectedDateIso(ev.date);
    setModalOpen(true);
  };

  // Drag & Drop rescheduling
  const handleDropOnDate = (targetIso: string) => {
    setDropTargetIso(null);
    if (!draggedEventId) return;
    const ev = events.find((item) => item.id === draggedEventId);
    setDraggedEventId(null);
    if (!ev || ev.date === targetIso) return;
    const { id, ...rest } = ev;
    updateEvent(id, { ...rest, date: targetIso });
    setSelectedDateIso(targetIso);
  };

  const handleExportIcs = () => {
    exportIcsCalendar(filteredEvents, companyProfile.name);
    addToast('Calendrier exporté au format .ics.');
  };

  const formatDayHeading = (iso: string) => {
    const d = parseIsoDate(iso);
    const label = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(d);
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t.calendarTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.calendarSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportIcs}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-4 w-4" />
            <span>Exporter .ics</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal(selectedDateIso)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Nouveau rendez-vous</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Événements du mois</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter value={eventsThisMonth.length} />
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <CalendarDays className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Rendez-vous à venir</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter value={upcomingAppointments} />
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Échéances actives</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter value={activeDeadlines.length} />
            </p>
            {overdueDeadlinesCount > 0 && (
              <p className="mt-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                {overdueDeadlinesCount} en retard
              </p>
            )}
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400">
            <AlertCircle className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Terminés</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              <AnimatedCounter value={completedCount} />
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Main Split: Calendar Workspace + Side Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Main Calendar Container */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 xl:col-span-8">
          {/* Toolbar: Navigation + Views */}
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Période précédente"
                  className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={goToday}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  Aujourd'hui
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Période suivante"
                  className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <h2 className="ml-1 font-display text-base font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {periodLabel}
              </h2>
            </div>

            <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {([
                { id: 'month', label: 'Mois' },
                { id: 'week', label: 'Semaine' },
                { id: 'agenda', label: 'Agenda' },
              ] as { id: CalendarView; label: string }[]).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    view === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col gap-2.5 border-b border-slate-100 bg-slate-50/60 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/30 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer par titre, client, lieu…"
                className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | CalendarEventType)}
                aria-label="Filtrer par type"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">Tous les types</option>
                <option value="rendez_vous">Rendez-vous</option>
                <option value="echeance">Échéances</option>
                <option value="reunion">Réunions</option>
                <option value="livraison">Livraisons</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | CalendarEventStatus)}
                aria-label="Filtrer par statut"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">Tous les statuts</option>
                <option value="planifie">Planifié</option>
                <option value="termine">Terminé</option>
                <option value="annule">Annulé</option>
              </select>
            </div>
          </div>

          {/* VIEW 1: Month Grid */}
          {view === 'month' && (
            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                {/* Weekday Header */}
                <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-800/20">
                  {DAY_NAMES_FR.map((dayName) => (
                    <div
                      key={dayName}
                      className="px-2 py-2.5 text-center text-xs font-semibold text-slate-500 dark:text-slate-400"
                    >
                      {dayName}
                    </div>
                  ))}
                </div>

                {/* Day Cells */}
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
                  {monthCells.map((cell) => {
                    const dayEvents = eventsByDate[cell.iso] ?? [];
                    const isToday = cell.iso === todayIso;
                    const isSelected = cell.iso === selectedDateIso;
                    const isDropTarget = dropTargetIso === cell.iso;

                    return (
                      <div
                        key={cell.iso}
                        onClick={() => setSelectedDateIso(cell.iso)}
                        onDoubleClick={() => openCreateModal(cell.iso)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dropTargetIso !== cell.iso) setDropTargetIso(cell.iso);
                        }}
                        onDragLeave={() => {
                          if (dropTargetIso === cell.iso) setDropTargetIso(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropOnDate(cell.iso);
                        }}
                        className={`group min-h-[108px] cursor-pointer p-1.5 transition-colors ${
                          isDropTarget
                            ? 'bg-indigo-50 ring-2 ring-inset ring-indigo-500 dark:bg-indigo-950/60'
                            : isSelected
                            ? 'bg-indigo-50/50 dark:bg-indigo-950/25'
                            : cell.inMonth
                            ? 'bg-white hover:bg-slate-50/70 dark:bg-slate-900 dark:hover:bg-slate-800/30'
                            : 'bg-slate-50/60 dark:bg-slate-950/50'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                              isToday
                                ? 'bg-indigo-600 text-white'
                                : cell.inMonth
                                ? 'text-slate-700 dark:text-slate-200'
                                : 'text-slate-400 dark:text-slate-600'
                            }`}
                          >
                            {cell.date.getDate()}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCreateModal(cell.iso);
                            }}
                            title="Ajouter un événement ce jour"
                            aria-label={`Ajouter le ${cell.iso}`}
                            className="rounded p-0.5 text-slate-400 opacity-0 transition-opacity hover:bg-indigo-100 hover:text-indigo-700 group-hover:opacity-100 dark:hover:bg-indigo-900/60 dark:hover:text-indigo-300"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="space-y-1">
                          {dayEvents.slice(0, 3).map((ev) => {
                            const meta = TYPE_META[ev.type];
                            const isDone = ev.status === 'termine';
                            const isCancelled = ev.status === 'annule';
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  setDraggedEventId(ev.id);
                                }}
                                onDragEnd={() => {
                                  setDraggedEventId(null);
                                  setDropTargetIso(null);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditModal(ev);
                                }}
                                title={`${ev.title} (${ev.allDay ? 'Journée' : ev.startTime}) — glisser pour déplacer`}
                                className={`flex w-full items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-left text-[11px] font-medium transition-colors ${
                                  meta.chipClass
                                } ${isDone || isCancelled ? 'opacity-55 line-through' : ''}`}
                              >
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: meta.dotColor }}
                                />
                                {!ev.allDay && (
                                  <span className="hidden shrink-0 font-mono text-[10px] opacity-75 sm:inline tabular-nums">
                                    {ev.startTime}
                                  </span>
                                )}
                                <span className="truncate">{ev.title}</span>
                              </button>
                            );
                          })}
                          {dayEvents.length > 3 && (
                            <p className="px-1 text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                              +{dayEvents.length - 3} autre(s)
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: Week View */}
          {view === 'week' && (
            <div className="overflow-x-auto">
              <div className="grid min-w-[720px] grid-cols-7 divide-x divide-slate-100 dark:divide-slate-800">
                {weekDays.map((day, idx) => {
                  const dayEvents = eventsByDate[day.iso] ?? [];
                  const isToday = day.iso === todayIso;
                  const isSelected = day.iso === selectedDateIso;
                  const isDropTarget = dropTargetIso === day.iso;
                  return (
                    <div
                      key={day.iso}
                      onClick={() => setSelectedDateIso(day.iso)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dropTargetIso !== day.iso) setDropTargetIso(day.iso);
                      }}
                      onDragLeave={() => {
                        if (dropTargetIso === day.iso) setDropTargetIso(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropOnDate(day.iso);
                      }}
                      className={`flex min-h-[380px] flex-col p-2.5 transition-colors ${
                        isDropTarget
                          ? 'bg-indigo-50 ring-2 ring-inset ring-indigo-500 dark:bg-indigo-950/60'
                          : isSelected
                          ? 'bg-indigo-50/40 dark:bg-indigo-950/20'
                          : 'bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                        <div>
                          <p className="text-[11px] font-medium text-slate-400">
                            {DAY_NAMES_FR[idx]}
                          </p>
                          <p
                            className={`mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold tabular-nums ${
                              isToday
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {day.date.getDate()}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openCreateModal(day.iso);
                          }}
                          aria-label={`Ajouter le ${day.iso}`}
                          className="rounded-lg p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex-1 space-y-2">
                        {dayEvents.length === 0 ? (
                          <p className="py-4 text-center text-[11px] text-slate-400">Libre</p>
                        ) : (
                          dayEvents.map((ev) => {
                            const meta = TYPE_META[ev.type];
                            const clientName = getClientName(ev.clientId);
                            const isDone = ev.status === 'termine';
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  setDraggedEventId(ev.id);
                                }}
                                onDragEnd={() => {
                                  setDraggedEventId(null);
                                  setDropTargetIso(null);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditModal(ev);
                                }}
                                className={`w-full rounded-xl border p-2 text-left transition-colors ${meta.chipClass} ${
                                  isDone ? 'opacity-60' : ''
                                }`}
                              >
                                <p className="font-mono text-[10px] font-medium opacity-80 tabular-nums">
                                  {ev.allDay ? 'Toute la journée' : `${ev.startTime} – ${ev.endTime}`}
                                </p>
                                <p className={`mt-1 text-xs font-semibold leading-snug ${isDone ? 'line-through' : ''}`}>
                                  {ev.title}
                                </p>
                                {clientName && (
                                  <p className="mt-1 truncate text-[10px] opacity-80">{clientName}</p>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 3: Agenda List */}
          {view === 'agenda' && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {agendaGroups.length === 0 ? (
                <div className="px-6 py-16 text-center text-slate-500 dark:text-slate-400">
                  <CalendarDays className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    Aucun événement correspondant
                  </p>
                  <p className="mt-1 text-xs">Ajustez vos filtres ou ajoutez un nouveau rendez-vous.</p>
                </div>
              ) : (
                agendaGroups.map((group) => {
                  const isToday = group.date === todayIso;
                  return (
                    <div key={group.date} className="p-4 sm:px-6">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {formatDayHeading(group.date)}
                          {isToday && (
                            <span className="ml-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                              Aujourd'hui
                            </span>
                          )}
                        </h3>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {group.items.length} élément(s)
                        </span>
                      </div>

                      <div className="space-y-2">
                        {group.items.map((ev) => {
                          const meta = TYPE_META[ev.type];
                          const clientName = getClientName(ev.clientId);
                          const staffName = getStaffName(ev.staffId);
                          const isDone = ev.status === 'termine';

                          return (
                            <div
                              key={ev.id}
                              className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3.5 transition-colors hover:bg-white dark:border-slate-800 dark:bg-slate-800/30 dark:hover:bg-slate-800/70 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex min-w-0 items-start gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleEventStatus(ev.id, isDone ? 'planifie' : 'termine')
                                  }
                                  title={isDone ? 'Marquer comme planifié' : 'Marquer comme terminé'}
                                  aria-label={`Changer le statut de ${ev.title}`}
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                    isDone
                                      ? 'border-emerald-500 bg-emerald-500 text-white'
                                      : 'border-slate-300 bg-white hover:border-indigo-500 dark:border-slate-600 dark:bg-slate-900'
                                  }`}
                                >
                                  {isDone && <CheckCircle2 className="h-3.5 w-3.5" />}
                                </button>

                                <div
                                  onClick={() => openEditModal(ev)}
                                  className="min-w-0 flex-1 cursor-pointer"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p
                                      className={`text-sm font-semibold text-slate-900 dark:text-slate-100 ${
                                        isDone ? 'line-through opacity-60' : ''
                                      }`}
                                    >
                                      {ev.title}
                                    </p>
                                    <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}>
                                      {meta.label}
                                    </span>
                                  </div>

                                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                    <span className="font-mono tabular-nums">
                                      {ev.allDay ? 'Journée entière' : `${ev.startTime} – ${ev.endTime}`}
                                    </span>
                                    {clientName && <span>· {clientName}</span>}
                                    {staffName && (
                                      <span className="inline-flex items-center gap-1">
                                        · <User className="h-3 w-3" /> {staffName}
                                      </span>
                                    )}
                                    {ev.location && (
                                      <span className="inline-flex items-center gap-1">
                                        · <MapPin className="h-3 w-3" /> {ev.location}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => openEditModal(ev)}
                                className="self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:self-center"
                              >
                                {t.edit}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Subtle drag tip for Month/Week */}
          {view !== 'agenda' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/40 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/20 dark:text-slate-400">
              <span>Glissez-déposez un événement sur une autre date pour le reprogrammer.</span>
              <div className="flex items-center gap-3">
                {(Object.entries(TYPE_META) as [CalendarEventType, (typeof TYPE_META)[CalendarEventType]][]).map(
                  ([key, meta]) => (
                    <span key={key} className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: meta.dotColor }}
                      />
                      <span>{meta.label}</span>
                    </span>
                  )
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Side Panel: Selected Day + Upcoming Deadlines */}
        <div className="space-y-6 xl:col-span-4">
          {/* Selected Day Schedule */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  {selectedDateIso === todayIso ? 'Aujourd\'hui' : 'Journée sélectionnée'}
                </p>
                <h3 className="mt-0.5 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {formatDayHeading(selectedDateIso)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => openCreateModal(selectedDateIso)}
                title="Ajouter ce jour"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-colors hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-400"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center dark:border-slate-700">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Aucun rendez-vous prévu ce jour.
                </p>
                <button
                  type="button"
                  onClick={() => openCreateModal(selectedDateIso)}
                  className="mt-2.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                >
                  + Planifier un événement
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayEvents.map((ev) => {
                  const meta = TYPE_META[ev.type];
                  const isDone = ev.status === 'termine';
                  const clientName = getClientName(ev.clientId);
                  return (
                    <div
                      key={ev.id}
                      className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <button
                        type="button"
                        onClick={() => toggleEventStatus(ev.id, isDone ? 'planifie' : 'termine')}
                        aria-label={`Cocher ${ev.title}`}
                        className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                          isDone
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-300 bg-white hover:border-indigo-500 dark:border-slate-600 dark:bg-slate-900'
                        }`}
                      >
                        {isDone && <CheckCircle2 className="h-3 w-3" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(ev)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {ev.allDay ? 'Journée' : ev.startTime}
                          </span>
                        </div>
                        <p
                          className={`mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 ${
                            isDone ? 'line-through opacity-60' : ''
                          }`}
                        >
                          {ev.title}
                        </p>
                        {(clientName || ev.location) && (
                          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                            {[clientName, ev.location].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upcoming Deadlines */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Échéances à suivre
              </h3>
              <span className="text-xs font-medium text-slate-400 tabular-nums">
                {activeDeadlines.length} active(s)
              </span>
            </div>

            {upcomingDeadlinesList.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Toutes vos échéances sont à jour.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingDeadlinesList.map((dl) => {
                  const isOverdue = dl.date < todayIso;
                  const isToday = dl.date === todayIso;
                  const clientName = getClientName(dl.clientId);
                  return (
                    <div key={dl.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(dl)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-medium text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400">
                          {dl.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {clientName ? `${clientName} · ` : ''}
                          <span
                            className={`font-mono tabular-nums ${
                              isOverdue
                                ? 'font-semibold text-rose-600 dark:text-rose-400'
                                : isToday
                                ? 'font-semibold text-amber-600 dark:text-amber-400'
                                : ''
                            }`}
                          >
                            {isOverdue ? 'En retard · ' : isToday ? 'Aujourd\'hui · ' : ''}
                            {new Intl.DateTimeFormat(locale, {
                              day: '2-digit',
                              month: 'short',
                            }).format(parseIsoDate(dl.date))}
                          </span>
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleEventStatus(dl.id, 'termine')}
                        title="Marquer comme terminé"
                        aria-label={`Terminer ${dl.title}`}
                        className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300"
                      >
                        Fait
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Event Create / Edit Modal */}
      <EventModal
        open={modalOpen}
        editingEvent={editingEvent}
        initialDate={modalInitialDate}
        onClose={() => setModalOpen(false)}
        onRequestDelete={(ev) => {
          setModalOpen(false);
          setPendingDelete(ev);
        }}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Supprimer cet événement ?"
        description={
          pendingDelete
            ? `« ${pendingDelete.title} » prévu le ${pendingDelete.date} sera définitivement retiré du calendrier.`
            : ''
        }
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteEvent(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
