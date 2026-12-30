import type { NavSection, PlatformUserRole } from '../types';

export interface RoleMeta {
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  allowedSections: NavSection[];
  canManageUsers: boolean;
  canDeleteCritical: boolean;
  canExportData: boolean;
}

const ALL_SECTIONS: NavSection[] = [
  'dashboard',
  'assistant',
  'staff',
  'clients',
  'projects',
  'tasks',
  'calendar',
  'quotes',
  'invoices',
  'payments',
  'finances',
  'documents',
  'packs',
  'reports',
  'activity',
  'settings',
];

const MANAGER_SECTIONS: NavSection[] = [
  'dashboard',
  'assistant',
  'staff',
  'clients',
  'projects',
  'tasks',
  'calendar',
  'quotes',
  'invoices',
  'payments',
  'finances',
  'documents',
  'packs',
  'reports',
  'activity',
];

const EMPLOYEE_SECTIONS: NavSection[] = [
  'dashboard',
  'assistant',
  'clients',
  'projects',
  'tasks',
  'calendar',
  'documents',
  'packs',
];

export const ROLE_META: Record<PlatformUserRole, RoleMeta> = {
  admin: {
    label: 'Administrateur',
    shortLabel: 'Admin',
    description: 'Accès complet à tous les modules, finances, journal d’activité, utilisateurs et paramètres.',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900/60',
    allowedSections: ALL_SECTIONS,
    canManageUsers: true,
    canDeleteCritical: true,
    canExportData: true,
  },
  manager: {
    label: 'Manager',
    shortLabel: 'Manager',
    description: 'Pilotage des équipes, clients, projets, tâches, devis, factures, finances et rapports.',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-900/60',
    allowedSections: MANAGER_SECTIONS,
    canManageUsers: false,
    canDeleteCritical: false,
    canExportData: true,
  },
  employe: {
    label: 'Employé',
    shortLabel: 'Employé',
    description: 'Accès opérationnel aux clients, projets, tâches, calendrier, documents et offres.',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-900/60',
    allowedSections: EMPLOYEE_SECTIONS,
    canManageUsers: false,
    canDeleteCritical: false,
    canExportData: false,
  },
};

export const ROLE_ORDER: PlatformUserRole[] = ['admin', 'manager', 'employe'];

export function getRoleLabel(role: PlatformUserRole | undefined): string {
  if (!role) return ROLE_META.employe.label;
  return ROLE_META[role]?.label ?? ROLE_META.employe.label;
}

export function getRoleShortLabel(role: PlatformUserRole | undefined): string {
  if (!role) return ROLE_META.employe.shortLabel;
  return ROLE_META[role]?.shortLabel ?? ROLE_META.employe.shortLabel;
}

export function canRoleAccessSection(role: PlatformUserRole, section: NavSection): boolean {
  const meta = ROLE_META[role] ?? ROLE_META.employe;
  return meta.allowedSections.includes(section);
}

export interface PermissionMatrixRow {
  label: string;
  section?: NavSection;
  admin: boolean;
  manager: boolean;
  employe: boolean;
}

export const PERMISSION_MATRIX: PermissionMatrixRow[] = [
  { label: 'Tableau de bord & Assistant IA', section: 'dashboard', admin: true, manager: true, employe: true },
  { label: 'Clients, Projets, Tâches & Calendrier', section: 'projects', admin: true, manager: true, employe: true },
  { label: 'Documents & Packs commerciaux', section: 'documents', admin: true, manager: true, employe: true },
  { label: 'Devis, Facturation & Paiements', section: 'invoices', admin: true, manager: true, employe: false },
  { label: 'Finances & Rapports', section: 'finances', admin: true, manager: true, employe: false },
  { label: 'Personnels & Salaires', section: 'staff', admin: true, manager: true, employe: false },
  { label: 'Journal d’activité', section: 'activity', admin: true, manager: true, employe: false },
  { label: 'Paramètres & Gestion des accès', section: 'settings', admin: true, manager: false, employe: false },
];
