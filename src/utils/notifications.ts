import type {
  ActivityItem,
  AppNotification,
  CalendarEvent,
  ClientPayment,
  CurrencyCode,
  Invoice,
  NotificationCategory,
  NotificationSettings,
  Project,
  StaffMember,
  TaskItem,
} from '../types';
import { formatCurrency } from './format';
import { getInvoicePaymentSummary, getTodayIso } from './paymentMath';

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  newClients: true,
  deadlines: true,
  tasks: true,
  unpaidInvoices: true,
  leadDays: 3,
};

function diffCalendarDays(targetIso: string, todayIso: string): number {
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [y, m, d] = targetIso.split('-').map(Number);
  const todayUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const targetUtc = Date.UTC(y, (m || 1) - 1, d || 1);
  return Math.round((targetUtc - todayUtc) / 86400000);
}

function formatDayDelta(deltaDays: number): string {
  if (deltaDays < 0) {
    const abs = Math.abs(deltaDays);
    return `En retard · ${abs} j`;
  }
  if (deltaDays === 0) return "Aujourd'hui";
  if (deltaDays === 1) return 'Demain';
  return `Dans ${deltaDays} j`;
}

function toIsoNoon(dateStr: string): string {
  if (!dateStr) return new Date().toISOString();
  if (dateStr.includes('T')) return dateStr;
  return `${dateStr}T12:00:00.000Z`;
}

function isCategoryEnabled(category: NotificationCategory, settings: NotificationSettings): boolean {
  switch (category) {
    case 'client':
      return settings.newClients;
    case 'echeance':
      return settings.deadlines;
    case 'tache':
      return settings.tasks;
    case 'facture':
      return settings.unpaidInvoices;
    default:
      return true;
  }
}

export interface BuildNotificationsInput {
  events: CalendarEvent[];
  projects: Project[];
  tasks: TaskItem[];
  invoices: Invoice[];
  payments: ClientPayment[];
  staff: StaffMember[];
  activities: ActivityItem[];
  currency: CurrencyCode;
  settings: NotificationSettings;
  readIds: string[];
  dismissedIds: string[];
}

export function buildNotifications(input: BuildNotificationsInput): AppNotification[] {
  const {
    events,
    projects,
    tasks,
    invoices,
    payments,
    staff,
    activities,
    currency,
    settings,
    readIds,
    dismissedIds,
  } = input;

  const todayIso = getTodayIso();
  const readSet = new Set(readIds);
  const dismissedSet = new Set(dismissedIds);
  const staffMap = new Map(staff.map((s) => [s.id, s]));
  const items: AppNotification[] = [];

  const pushIfVisible = (item: Omit<AppNotification, 'read'>) => {
    if (!isCategoryEnabled(item.category, settings)) return;
    if (dismissedSet.has(item.id)) return;
    items.push({ ...item, read: readSet.has(item.id) });
  };

  // 1. Live unpaid / partial / overdue invoices (derived from invoices + payments)
  if (settings.unpaidInvoices) {
    for (const inv of invoices) {
      if (inv.status === 'annulee' || inv.status === 'brouillon') continue;
      const summary = getInvoicePaymentSummary(inv, payments, todayIso);
      if (summary.remainingBalance <= 0) continue;

      const delta = diffCalendarDays(inv.dueDate, todayIso);
      const formattedRemaining = formatCurrency(summary.remainingBalance, currency);

      if (summary.isOverdue) {
        pushIfVisible({
          id: `inv-overdue-${inv.id}-${inv.dueDate}`,
          category: 'facture',
          severity: 'critique',
          title: `Facture impayée ${inv.number}`,
          description: `${inv.clientName} — solde restant de ${formattedRemaining}${
            summary.paidAmount > 0 ? ' (paiement partiel reçu)' : ''
          }.`,
          timestamp: toIsoNoon(inv.dueDate),
          metaLabel: delta < 0 ? formatDayDelta(delta) : 'En retard',
          targetSection: 'payments',
          source: 'live',
        });
      } else if (summary.isPartiallyPaid) {
        pushIfVisible({
          id: `inv-partial-${inv.id}`,
          category: 'facture',
          severity: 'attention',
          title: `Paiement partiel — ${inv.number}`,
          description: `${inv.clientName} — reste ${formattedRemaining} à encaisser sur ${formatCurrency(
            summary.totalTTC,
            currency
          )}.`,
          timestamp: toIsoNoon(summary.latestPaymentDate || inv.issueDate),
          metaLabel: delta >= 0 ? `Échéance ${formatDayDelta(delta).toLowerCase()}` : formatDayDelta(delta),
          targetSection: 'payments',
          source: 'live',
        });
      } else if (delta <= settings.leadDays) {
        pushIfVisible({
          id: `inv-due-${inv.id}-${inv.dueDate}`,
          category: 'facture',
          severity: delta <= 0 ? 'critique' : 'attention',
          title: `Facture à encaisser ${inv.number}`,
          description: `${inv.clientName} — ${formattedRemaining} attendus à échéance.`,
          timestamp: toIsoNoon(inv.dueDate),
          metaLabel: formatDayDelta(delta),
          targetSection: 'invoices',
          source: 'live',
        });
      }
    }
  }

  // 2. Live tasks: overdue, due today, upcoming within leadDays, or urgent open tasks
  if (settings.tasks) {
    for (const task of tasks) {
      if (task.status === 'termine' || !task.dueDate) continue;
      const delta = diffCalendarDays(task.dueDate, todayIso);
      const assigneeName = task.assigneeId ? staffMap.get(task.assigneeId)?.fullName : undefined;
      const ownerSuffix = assigneeName ? ` · ${assigneeName}` : ' · Non assignée';

      if (delta < 0) {
        pushIfVisible({
          id: `task-overdue-${task.id}-${task.dueDate}`,
          category: 'tache',
          severity: 'critique',
          title: `Tâche en retard : ${task.title}`,
          description: `${task.code}${ownerSuffix}`,
          timestamp: toIsoNoon(task.dueDate),
          metaLabel: formatDayDelta(delta),
          targetSection: 'tasks',
          source: 'live',
        });
      } else if (delta === 0) {
        pushIfVisible({
          id: `task-today-${task.id}-${task.dueDate}`,
          category: 'tache',
          severity: task.priority === 'urgente' ? 'critique' : 'attention',
          title: `Tâche due aujourd'hui : ${task.title}`,
          description: `${task.code}${ownerSuffix}`,
          timestamp: toIsoNoon(task.dueDate),
          metaLabel: "Aujourd'hui",
          targetSection: 'tasks',
          source: 'live',
        });
      } else if (delta <= settings.leadDays || task.priority === 'urgente') {
        pushIfVisible({
          id: `task-soon-${task.id}-${task.dueDate}`,
          category: 'tache',
          severity: task.priority === 'urgente' ? 'attention' : 'info',
          title:
            task.priority === 'urgente'
              ? `Tâche urgente : ${task.title}`
              : `Échéance tâche : ${task.title}`,
          description: `${task.code}${ownerSuffix}`,
          timestamp: toIsoNoon(task.dueDate),
          metaLabel: formatDayDelta(delta),
          targetSection: 'tasks',
          source: 'live',
        });
      }
    }
  }

  // 3. Live deadlines: calendar events (all planned events within window or overdue) + project due dates
  if (settings.deadlines) {
    for (const ev of events) {
      if (ev.status !== 'planifie' || !ev.date) continue;
      const delta = diffCalendarDays(ev.date, todayIso);
      if (delta > settings.leadDays) continue;

      const isCriticalType = ev.type === 'echeance' || ev.type === 'livraison';
      const prefix =
        ev.type === 'echeance'
          ? 'Échéance'
          : ev.type === 'livraison'
          ? 'Livraison'
          : ev.type === 'reunion'
          ? 'Réunion'
          : 'Rendez-vous';

      pushIfVisible({
        id: `evt-deadline-${ev.id}-${ev.date}`,
        category: 'echeance',
        severity: delta < 0 ? 'critique' : delta === 0 && isCriticalType ? 'attention' : 'info',
        title: `${prefix} : ${ev.title}`,
        description: ev.location
          ? `${ev.allDay ? 'Toute la journée' : `${ev.startTime}–${ev.endTime}`} · ${ev.location}`
          : ev.allDay
          ? 'Toute la journée'
          : `${ev.startTime}–${ev.endTime}`,
        timestamp: toIsoNoon(ev.date),
        metaLabel: formatDayDelta(delta),
        targetSection: 'calendar',
        source: 'live',
      });
    }

    for (const project of projects) {
      if (project.status === 'termine' || project.status === 'en_pause' || !project.dueDate) continue;
      const delta = diffCalendarDays(project.dueDate, todayIso);
      if (delta > settings.leadDays) continue;

      pushIfVisible({
        id: `prj-deadline-${project.id}-${project.dueDate}`,
        category: 'echeance',
        severity: delta < 0 ? 'critique' : 'attention',
        title: `Échéance projet : ${project.name}`,
        description: `${project.clientName} · Avancement ${project.progress}%`,
        timestamp: toIsoNoon(project.dueDate),
        metaLabel: formatDayDelta(delta),
        targetSection: 'projects',
        source: 'live',
      });
    }
  }

  // 4. Recent activity notifications (new clients, newly added tasks, etc.)
  for (const act of activities) {
    let category: NotificationCategory = 'systeme';
    let targetSection: AppNotification['targetSection'] = 'dashboard';
    let severity: AppNotification['severity'] = 'info';

    if (act.type === 'client_added') {
      category = 'client';
      targetSection = 'clients';
      severity = 'info';
    } else if (act.type === 'client_updated' || act.type === 'client_deleted') {
      category = 'client';
      targetSection = 'clients';
    } else if (act.type === 'event_added' || act.type === 'event_updated') {
      category = 'echeance';
      targetSection = 'calendar';
    } else if (act.type === 'task_added') {
      category = 'tache';
      targetSection = 'tasks';
    } else if (act.type === 'invoice_added' || act.type === 'payment_added') {
      category = 'facture';
      targetSection = act.type === 'payment_added' ? 'payments' : 'invoices';
    } else if (act.type === 'project_added') {
      category = 'echeance';
      targetSection = 'projects';
    } else if (act.type === 'quote_added') {
      category = 'systeme';
      targetSection = 'quotes';
    } else {
      continue; // Skip noisy low-priority updates from alert feed
    }

    const id = `act-${act.id}`;
    if (!isCategoryEnabled(category, settings)) continue;
    if (dismissedSet.has(id)) continue;

    items.push({
      id,
      category,
      severity,
      title: act.title,
      description: act.description,
      timestamp: act.timestamp,
      targetSection,
      read: act.read || readSet.has(id),
      source: 'activity',
    });
  }

  const severityWeight: Record<AppNotification['severity'], number> = {
    critique: 3,
    attention: 2,
    info: 1,
  };

  return items.sort((a, b) => {
    // Unread first
    if (a.read !== b.read) return a.read ? 1 : -1;
    // Higher severity first
    if (severityWeight[b.severity] !== severityWeight[a.severity]) {
      return severityWeight[b.severity] - severityWeight[a.severity];
    }
    // Live alerts before activity logs of same severity
    if (a.source !== b.source) return a.source === 'live' ? -1 : 1;
    // Most recent first
    return b.timestamp.localeCompare(a.timestamp);
  });
}
