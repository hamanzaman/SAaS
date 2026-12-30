import type { Language, NavSection } from '../types';

export interface Translations {
  nav: Record<NavSection, string>;
  searchPlaceholder: string;
  notifications: string;
  markAllRead: string;
  noNotifications: string;
  lightMode: string;
  darkMode: string;
  profile: string;
  collapseSidebar: string;
  expandSidebar: string;
  save: string;
  reset: string;
  cancel: string;
  edit: string;
  delete: string;
  confirmDelete: string;
  all: string;
  active: string;
  inactive: string;
  paused: string;
  dashboardTitle: string;
  dashboardSubtitle: string;
  staffTitle: string;
  staffSubtitle: string;
  clientsTitle: string;
  clientsSubtitle: string;
  projectsTitle: string;
  projectsSubtitle: string;
  tasksTitle: string;
  tasksSubtitle: string;
  packsTitle: string;
  packsSubtitle: string;
  calendarTitle: string;
  calendarSubtitle: string;
  quotesTitle: string;
  quotesSubtitle: string;
  invoicesTitle: string;
  invoicesSubtitle: string;
  paymentsTitle: string;
  paymentsSubtitle: string;
  financesTitle: string;
  financesSubtitle: string;
  documentsTitle: string;
  documentsSubtitle: string;
  assistantTitle: string;
  assistantSubtitle: string;
  reportsTitle: string;
  reportsSubtitle: string;
  activityTitle: string;
  activitySubtitle: string;
  settingsTitle: string;
  settingsSubtitle: string;
}

const TRANSLATIONS: Record<Language, Translations> = {
  fr: {
    nav: {
      dashboard: 'Tableau de bord',
      staff: 'Personnels Expert Digital',
      clients: 'Clients',
      projects: 'Projets',
      tasks: 'Tâches',
      calendar: 'Calendrier',
      quotes: 'Devis',
      invoices: 'Facturation',
      payments: 'Paiements',
      finances: 'Finances',
      documents: 'Documents',
      assistant: 'Assistant IA',
      packs: 'Nos Packs',
      reports: 'Rapports',
      activity: 'Journal d\'activité',
      settings: 'Paramètres',
    },
    searchPlaceholder: 'Rechercher un client, collaborateur, événement…',
    notifications: 'Notifications',
    markAllRead: 'Tout marquer comme lu',
    noNotifications: 'Aucune notification récente',
    lightMode: 'Mode clair',
    darkMode: 'Mode sombre',
    profile: 'Profil',
    collapseSidebar: 'Réduire le menu',
    expandSidebar: 'Déplier le menu',
    save: 'Enregistrer',
    reset: 'Réinitialiser',
    cancel: 'Annuler',
    edit: 'Modifier',
    delete: 'Supprimer',
    confirmDelete: 'Confirmer la suppression',
    all: 'Tous',
    active: 'Actif',
    inactive: 'Inactif',
    paused: 'En pause',
    dashboardTitle: 'Tableau de bord',
    dashboardSubtitle: 'Vue d\'ensemble de la performance commerciale et opérationnelle.',
    staffTitle: 'Personnels Expert Digital',
    staffSubtitle: 'Gérez les collaborateurs, les postes et le statut de l\'équipe.',
    clientsTitle: 'Clients',
    clientsSubtitle: 'Suivez votre portefeuille client et vos revenus récurrents mensuels.',
    projectsTitle: 'Projets',
    projectsSubtitle: 'Pilotez vos projets clients, budgets, équipes, échéances et suivi d\'avancement.',
    tasksTitle: 'Gestionnaire de tâches',
    tasksSubtitle: 'Attribuez les tâches à votre équipe, gérez les priorités, échéances et pilotez l\'avancement en Kanban.',
    calendarTitle: 'Calendrier',
    calendarSubtitle: 'Planifiez vos rendez-vous clients, réunions et échéances importantes.',
    quotesTitle: 'Devis',
    quotesSubtitle: 'Créez des devis professionnels avec calcul automatique HT/TVA/TTC et export PDF.',
    invoicesTitle: 'Facturation',
    invoicesSubtitle: 'Émettez vos factures numérotées, suivez la TVA, les paiements et exportez en PDF.',
    paymentsTitle: 'Suivi des paiements',
    paymentsSubtitle: 'Suivez l\'historique des encaissements, les paiements partiels et les soldes restants par client.',
    financesTitle: 'Finances & Rentabilité',
    financesSubtitle: 'Pilotez vos revenus, dépenses, bénéfices nets et statistiques financières en temps réel.',
    documentsTitle: 'Documents & Stockage',
    documentsSubtitle: 'Organisez vos contrats, devis, factures et fichiers clients dans un espace centralisé.',
    assistantTitle: 'Assistant IA',
    assistantSubtitle: 'Analysez vos performances, détectez les risques et obtenez des recommandations concrètes à partir de vos données.',
    packsTitle: 'Nos Packs',
    packsSubtitle: 'Consultez et ajustez vos offres commerciales et leurs tarifs.',
    reportsTitle: 'Rapports',
    reportsSubtitle: 'Analysez vos performances par période et exportez vos synthèses.',
    activityTitle: 'Journal d\'activité',
    activitySubtitle: 'Historique complet et traçable de toutes les opérations effectuées par vos utilisateurs.',
    settingsTitle: 'Paramètres',
    settingsSubtitle: 'Configurez le profil de l\'agence, les préférences et les accès.',
  },
  en: {
    nav: {
      dashboard: 'Dashboard',
      staff: 'Agency Team',
      clients: 'Clients',
      projects: 'Projects',
      tasks: 'Tasks',
      calendar: 'Calendar',
      quotes: 'Quotes',
      invoices: 'Invoices',
      payments: 'Payments',
      finances: 'Finances',
      documents: 'Documents',
      assistant: 'AI Assistant',
      packs: 'Service Packs',
      reports: 'Reports',
      activity: 'Activity Log',
      settings: 'Settings',
    },
    searchPlaceholder: 'Search clients, team members, events…',
    notifications: 'Notifications',
    markAllRead: 'Mark all as read',
    noNotifications: 'No recent notifications',
    lightMode: 'Light mode',
    darkMode: 'Dark mode',
    profile: 'Profile',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar',
    save: 'Save',
    reset: 'Reset',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    confirmDelete: 'Confirm deletion',
    all: 'All',
    active: 'Active',
    inactive: 'Inactive',
    paused: 'Paused',
    dashboardTitle: 'Dashboard',
    dashboardSubtitle: 'Overview of commercial and operational agency performance.',
    staffTitle: 'Expert Digital Team',
    staffSubtitle: 'Manage staff members, roles, compensation and active status.',
    clientsTitle: 'Clients',
    clientsSubtitle: 'Track your client portfolio and monthly recurring revenue.',
    projectsTitle: 'Projects',
    projectsSubtitle: 'Track client projects, budgets, teams, deadlines and milestone progress.',
    tasksTitle: 'Task Manager',
    tasksSubtitle: 'Assign tasks to your team, manage priorities, deadlines and track workflow in Kanban.',
    calendarTitle: 'Calendar',
    calendarSubtitle: 'Schedule client meetings, team sessions and key deadlines.',
    quotesTitle: 'Quotes',
    quotesSubtitle: 'Build professional proposals with automatic tax calculations and PDF export.',
    invoicesTitle: 'Invoices',
    invoicesSubtitle: 'Issue numbered invoices, track VAT, payment statuses and export PDFs.',
    paymentsTitle: 'Payment Tracking',
    paymentsSubtitle: 'Track payment history, partial payments and remaining balances by client.',
    financesTitle: 'Finances & Profit',
    financesSubtitle: 'Manage revenues, expenses, net profit and financial analytics in real time.',
    documentsTitle: 'Documents & Storage',
    documentsSubtitle: 'Organize contracts, quotes, invoices and client files in one centralized vault.',
    assistantTitle: 'AI Assistant',
    assistantSubtitle: 'Analyze agency performance, spot risks, and get actionable recommendations grounded in your live data.',
    packsTitle: 'Service Packs',
    packsSubtitle: 'Review and update your commercial packages and pricing.',
    reportsTitle: 'Reports',
    reportsSubtitle: 'Analyze performance by period and export summary reports.',
    activityTitle: 'Activity Log',
    activitySubtitle: 'Complete, searchable audit trail of every action performed by your team.',
    settingsTitle: 'Settings',
    settingsSubtitle: 'Configure agency profile, preferences and platform users.',
  },
  es: {
    nav: {
      dashboard: 'Panel',
      staff: 'Equipo Expert Digital',
      clients: 'Clientes',
      projects: 'Proyectos',
      tasks: 'Tareas',
      calendar: 'Calendario',
      quotes: 'Presupuestos',
      invoices: 'Facturación',
      payments: 'Pagos',
      finances: 'Finanzas',
      documents: 'Documentos',
      assistant: 'Asistente IA',
      packs: 'Nuestros Packs',
      reports: 'Informes',
      activity: 'Registro de actividad',
      settings: 'Configuración',
    },
    searchPlaceholder: 'Buscar clientes, equipo, eventos…',
    notifications: 'Notificaciones',
    markAllRead: 'Marcar todo leído',
    noNotifications: 'Sin notificaciones recientes',
    lightMode: 'Modo claro',
    darkMode: 'Modo oscuro',
    profile: 'Perfil',
    collapseSidebar: 'Contraer menú',
    expandSidebar: 'Expandir menú',
    save: 'Guardar',
    reset: 'Restablecer',
    cancel: 'Cancelar',
    edit: 'Editar',
    delete: 'Eliminar',
    confirmDelete: 'Confirmar eliminación',
    all: 'Todos',
    active: 'Activo',
    inactive: 'Inactivo',
    paused: 'En pausa',
    dashboardTitle: 'Panel de control',
    dashboardSubtitle: 'Resumen del rendimiento comercial y operativo de la agencia.',
    staffTitle: 'Equipo Expert Digital',
    staffSubtitle: 'Gestiona colaboradores, puestos, salarios y estado.',
    clientsTitle: 'Clientes',
    clientsSubtitle: 'Sigue tu cartera de clientes y los ingresos mensuales recurrentes.',
    projectsTitle: 'Proyectos',
    projectsSubtitle: 'Gestiona proyectos de clientes, presupuestos, equipos, fechas y progreso.',
    tasksTitle: 'Gestor de tareas',
    tasksSubtitle: 'Asigna tareas al equipo, gestiona prioridades, fechas límite y sigue el flujo en Kanban.',
    calendarTitle: 'Calendario',
    calendarSubtitle: 'Organiza citas con clientes, reuniones y fechas límite clave.',
    quotesTitle: 'Presupuestos',
    quotesSubtitle: 'Crea presupuestos profesionales con cálculo automático y exportación PDF.',
    invoicesTitle: 'Facturación',
    invoicesSubtitle: 'Emite facturas numeradas, controla IVA, estados de pago y exporta PDF.',
    paymentsTitle: 'Seguimiento de pagos',
    paymentsSubtitle: 'Controla el historial de cobros, pagos parciales y saldos pendientes por cliente.',
    financesTitle: 'Finanzas y Rentabilidad',
    financesSubtitle: 'Gestiona ingresos, gastos, beneficio neto y estadísticas financieras en tiempo real.',
    documentsTitle: 'Documentos y Archivos',
    documentsSubtitle: 'Organiza contratos, presupuestos, facturas y archivos de clientes en un solo lugar.',
    assistantTitle: 'Asistente IA',
    assistantSubtitle: 'Analiza el rendimiento de tu agencia, detecta riesgos y obtén recomendaciones concretas en tiempo real.',
    packsTitle: 'Nuestros Packs',
    packsSubtitle: 'Consulta y actualiza tus paquetes comerciales y tarifas.',
    reportsTitle: 'Informes',
    reportsSubtitle: 'Analiza el rendimiento por periodo y exporta resúmenes.',
    activityTitle: 'Registro de actividad',
    activitySubtitle: 'Historial completo de todas las operaciones realizadas por tus usuarios.',
    settingsTitle: 'Configuración',
    settingsSubtitle: 'Configura el perfil de la agencia, preferencias y accesos.',
  },
};

export function useTranslations(lang: Language): Translations {
  return TRANSLATIONS[lang] ?? TRANSLATIONS.fr;
}
