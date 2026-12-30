import type { ActivityAction, ActivityItem, ActivityModule, ActivityType, NavSection } from '../types';

export const MODULE_META: Record<
  ActivityModule,
  { label: string; navSection: NavSection; badgeClass: string }
> = {
  clients: {
    label: 'Clients',
    navSection: 'clients',
    badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  },
  staff: {
    label: 'Équipe',
    navSection: 'staff',
    badgeClass: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  },
  projects: {
    label: 'Projets',
    navSection: 'projects',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  tasks: {
    label: 'Tâches',
    navSection: 'tasks',
    badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  },
  calendar: {
    label: 'Calendrier',
    navSection: 'calendar',
    badgeClass: 'bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300',
  },
  quotes: {
    label: 'Devis',
    navSection: 'quotes',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  invoices: {
    label: 'Facturation',
    navSection: 'invoices',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  payments: {
    label: 'Paiements',
    navSection: 'payments',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  finances: {
    label: 'Finances',
    navSection: 'finances',
    badgeClass: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
  },
  documents: {
    label: 'Documents',
    navSection: 'documents',
    badgeClass: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300',
  },
  packs: {
    label: 'Packs',
    navSection: 'packs',
    badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  },
  reports: {
    label: 'Rapports',
    navSection: 'reports',
    badgeClass: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
  },
  settings: {
    label: 'Paramètres',
    navSection: 'settings',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  system: {
    label: 'Système',
    navSection: 'activity',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export const ACTION_META: Record<ActivityAction, { label: string; badgeClass: string }> = {
  create: {
    label: 'Création',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/60',
  },
  update: {
    label: 'Modification',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900/60',
  },
  delete: {
    label: 'Suppression',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900/60',
  },
  status: {
    label: 'Statut',
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60',
  },
  import: {
    label: 'Import',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-900/60',
  },
  export: {
    label: 'Export',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-900/60',
  },
  settings: {
    label: 'Configuration',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export function inferActivityMeta(
  type: ActivityType
): { module: ActivityModule; action: ActivityAction } {
  switch (type) {
    case 'client_added':
      return { module: 'clients', action: 'create' };
    case 'client_updated':
      return { module: 'clients', action: 'update' };
    case 'client_deleted':
      return { module: 'clients', action: 'delete' };
    case 'staff_added':
      return { module: 'staff', action: 'create' };
    case 'staff_updated':
      return { module: 'staff', action: 'update' };
    case 'staff_deleted':
      return { module: 'staff', action: 'delete' };
    case 'pack_updated':
      return { module: 'packs', action: 'update' };
    case 'event_added':
      return { module: 'calendar', action: 'create' };
    case 'event_updated':
      return { module: 'calendar', action: 'update' };
    case 'event_deleted':
      return { module: 'calendar', action: 'delete' };
    case 'quote_added':
      return { module: 'quotes', action: 'create' };
    case 'quote_updated':
      return { module: 'quotes', action: 'update' };
    case 'quote_deleted':
      return { module: 'quotes', action: 'delete' };
    case 'invoice_added':
      return { module: 'invoices', action: 'create' };
    case 'invoice_updated':
      return { module: 'invoices', action: 'update' };
    case 'invoice_deleted':
      return { module: 'invoices', action: 'delete' };
    case 'payment_added':
      return { module: 'payments', action: 'create' };
    case 'payment_updated':
      return { module: 'payments', action: 'update' };
    case 'payment_deleted':
      return { module: 'payments', action: 'delete' };
    case 'finance_added':
      return { module: 'finances', action: 'create' };
    case 'finance_updated':
      return { module: 'finances', action: 'update' };
    case 'finance_deleted':
      return { module: 'finances', action: 'delete' };
    case 'document_added':
      return { module: 'documents', action: 'create' };
    case 'document_updated':
      return { module: 'documents', action: 'update' };
    case 'document_deleted':
      return { module: 'documents', action: 'delete' };
    case 'project_added':
      return { module: 'projects', action: 'create' };
    case 'project_updated':
      return { module: 'projects', action: 'update' };
    case 'project_deleted':
      return { module: 'projects', action: 'delete' };
    case 'task_added':
      return { module: 'tasks', action: 'create' };
    case 'task_updated':
      return { module: 'tasks', action: 'update' };
    case 'task_moved':
      return { module: 'tasks', action: 'status' };
    case 'task_deleted':
      return { module: 'tasks', action: 'delete' };
    case 'user_added':
      return { module: 'settings', action: 'create' };
    case 'user_updated':
      return { module: 'settings', action: 'update' };
    case 'user_deleted':
      return { module: 'settings', action: 'delete' };
    case 'settings_updated':
      return { module: 'settings', action: 'settings' };
    case 'report_exported':
      return { module: 'reports', action: 'export' };
    case 'data_imported':
      return { module: 'system', action: 'import' };
    case 'data_exported':
      return { module: 'system', action: 'export' };
    default:
      return { module: 'system', action: 'update' };
  }
}

export function resolveActivityModule(item: ActivityItem): ActivityModule {
  return item.module ?? inferActivityMeta(item.type).module;
}

export function resolveActivityAction(item: ActivityItem): ActivityAction {
  return item.action ?? inferActivityMeta(item.type).action;
}
