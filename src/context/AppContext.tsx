import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_ACTIVITIES,
  INITIAL_CLIENTS,
  INITIAL_COMPANY_PROFILE,
  INITIAL_DOCUMENTS,
  INITIAL_EVENTS,
  INITIAL_FINANCE_ENTRIES,
  INITIAL_INVOICES,
  INITIAL_PACKS,
  INITIAL_PAYMENTS,
  INITIAL_PLATFORM_USERS,
  INITIAL_PREFERENCES,
  INITIAL_PROJECTS,
  INITIAL_QUOTES,
  INITIAL_STAFF,
  INITIAL_TASKS,
} from '../data/seedData';
import type {
  ActivityItem,
  ActivityType,
  AppNotification,
  AppPreferences,
  CalendarEvent,
  CalendarEventStatus,
  Client,
  ClientPayment,
  CompanyProfile,
  FinanceEntry,
  Invoice,
  InvoiceStatus,
  NavSection,
  NotificationSettings,
  PlatformUser,
  Project,
  ProjectStatus,
  Quote,
  QuoteStatus,
  ServicePack,
  StaffMember,
  StoredDocument,
  TaskItem,
  TaskStatus,
  ToastItem,
  ToastVariant,
} from '../types';
import { inferActivityMeta } from '../utils/activityMeta';
import { clearAllFileBlobs, deleteFileBlob } from '../utils/fileBlobStore';
import { generateId } from '../utils/format';
import { buildNotifications, DEFAULT_NOTIFICATION_SETTINGS } from '../utils/notifications';
import { getInvoiceTotalTTC, getTodayIso } from '../utils/paymentMath';
import { canRoleAccessSection, getRoleLabel } from '../utils/permissions';
import { getNextInvoiceNumber, getNextQuoteNumber, roundCurrency } from '../utils/quoteMath';

const STORAGE_KEYS = {
  staff: 'expert_digital_staff_v1',
  clients: 'expert_digital_clients_v1',
  packs: 'expert_digital_packs_v1',
  events: 'expert_digital_events_v1',
  quotes: 'expert_digital_quotes_v1',
  invoices: 'expert_digital_invoices_v1',
  payments: 'expert_digital_payments_v1',
  finances: 'expert_digital_finances_v1',
  documents: 'expert_digital_documents_v1',
  projects: 'expert_digital_projects_v1',
  tasks: 'expert_digital_tasks_v1',
  users: 'expert_digital_users_v1',
  activities: 'expert_digital_activities_v1',
  company: 'expert_digital_company_v1',
  preferences: 'expert_digital_preferences_v1',
  notificationState: 'expert_digital_notifications_v1',
  activeUserId: 'expert_digital_active_user_v1',
};

interface PersistedNotificationState {
  readIds: string[];
  dismissedIds: string[];
  settings: NotificationSettings;
}

const DEFAULT_PERSISTED_NOTIF_STATE: PersistedNotificationState = {
  readIds: [],
  dismissedIds: [],
  settings: DEFAULT_NOTIFICATION_SETTINGS,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

interface AppContextValue {
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;

  staff: StaffMember[];
  addStaff: (data: Omit<StaffMember, 'id'>) => void;
  updateStaff: (id: string, data: Omit<StaffMember, 'id'>) => void;
  deleteStaff: (id: string) => void;

  clients: Client[];
  addClient: (data: Omit<Client, 'id'>) => void;
  updateClient: (id: string, data: Omit<Client, 'id'>) => void;
  deleteClient: (id: string) => void;

  packs: ServicePack[];
  updatePack: (id: string, data: Partial<Omit<ServicePack, 'id'>>) => void;

  events: CalendarEvent[];
  addEvent: (data: Omit<CalendarEvent, 'id'>) => void;
  updateEvent: (id: string, data: Omit<CalendarEvent, 'id'>) => void;
  deleteEvent: (id: string) => void;
  toggleEventStatus: (id: string, nextStatus: CalendarEventStatus) => void;

  quotes: Quote[];
  addQuote: (data: Omit<Quote, 'id' | 'createdAt'>) => Quote;
  updateQuote: (id: string, data: Omit<Quote, 'id' | 'createdAt'>) => void;
  deleteQuote: (id: string) => void;
  duplicateQuote: (id: string) => Quote | null;
  updateQuoteStatus: (id: string, status: QuoteStatus) => void;

  invoices: Invoice[];
  addInvoice: (data: Omit<Invoice, 'id' | 'createdAt'>) => Invoice;
  updateInvoice: (id: string, data: Omit<Invoice, 'id' | 'createdAt'>) => void;
  deleteInvoice: (id: string) => void;
  duplicateInvoice: (id: string) => Invoice | null;
  updateInvoiceStatus: (id: string, status: InvoiceStatus) => void;
  convertQuoteToInvoice: (quoteId: string) => Invoice | null;

  payments: ClientPayment[];
  addPayment: (data: Omit<ClientPayment, 'id' | 'createdAt'>) => ClientPayment;
  updatePayment: (id: string, data: Omit<ClientPayment, 'id' | 'createdAt'>) => void;
  deletePayment: (id: string) => void;

  financeEntries: FinanceEntry[];
  addFinanceEntry: (data: Omit<FinanceEntry, 'id' | 'createdAt'>) => FinanceEntry;
  updateFinanceEntry: (id: string, data: Omit<FinanceEntry, 'id' | 'createdAt'>) => void;
  deleteFinanceEntry: (id: string) => void;

  documents: StoredDocument[];
  addDocument: (data: Omit<StoredDocument, 'id' | 'uploadedAt' | 'updatedAt'>, explicitId?: string) => StoredDocument;
  updateDocument: (id: string, patch: Partial<Omit<StoredDocument, 'id' | 'uploadedAt'>>) => void;
  deleteDocument: (id: string) => void;
  toggleDocumentStar: (id: string) => void;

  projects: Project[];
  addProject: (data: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>) => Project;
  updateProject: (id: string, patch: Partial<Omit<Project, 'id' | 'createdAt'>>) => void;
  deleteProject: (id: string) => void;
  updateProjectStatus: (id: string, status: ProjectStatus) => void;
  toggleProjectTask: (projectId: string, taskId: string) => void;
  addProjectTask: (projectId: string, title: string, assigneeId?: string, dueDate?: string) => void;
  deleteProjectTask: (projectId: string, taskId: string) => void;

  tasks: TaskItem[];
  addTask: (data: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt'>) => TaskItem;
  updateTask: (id: string, patch: Partial<Omit<TaskItem, 'id' | 'createdAt'>>) => void;
  deleteTask: (id: string) => void;
  moveTask: (id: string, nextStatus: TaskStatus, beforeTaskId?: string | null) => void;
  toggleTaskChecklistItem: (taskId: string, itemId: string) => void;
  addTaskChecklistItem: (taskId: string, text: string) => void;
  deleteTaskChecklistItem: (taskId: string, itemId: string) => void;

  platformUsers: PlatformUser[];
  activeUserId: string;
  currentUser: PlatformUser;
  canAccessSection: (section: NavSection) => boolean;
  switchActiveUser: (id: string) => void;
  addPlatformUser: (data: Omit<PlatformUser, 'id' | 'lastActive'>) => void;
  updatePlatformUser: (id: string, patch: Partial<Omit<PlatformUser, 'id'>>) => void;
  updatePlatformUserRole: (id: string, role: PlatformUser['role']) => void;
  togglePlatformUserActive: (id: string) => void;
  deletePlatformUser: (id: string) => void;

  companyProfile: CompanyProfile;
  updateCompanyProfile: (data: CompanyProfile) => void;

  preferences: AppPreferences;
  updatePreferences: (data: Partial<AppPreferences>) => void;
  toggleTheme: () => void;

  activities: ActivityItem[];
  logActivity: (type: ActivityType, title: string, description: string) => void;
  markActivityRead: (id: string) => void;
  markAllActivitiesRead: () => void;
  clearActivities: () => void;

  notifications: AppNotification[];
  unreadNotificationCount: number;
  criticalNotificationCount: number;
  dismissedNotificationCount: number;
  notificationSettings: NotificationSettings;
  updateNotificationSettings: (patch: Partial<NotificationSettings>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  dismissNotification: (id: string) => void;
  restoreDismissedNotifications: () => void;

  toasts: ToastItem[];
  addToast: (message: string, variant?: ToastVariant) => void;
  dismissToast: (id: string) => void;

  resetAllData: () => void;

  importClients: (rows: Omit<Client, 'id'>[]) => number;
  importStaff: (rows: Omit<StaffMember, 'id'>[]) => number;
  importFinanceEntries: (rows: Omit<FinanceEntry, 'id' | 'createdAt'>[]) => number;
  importEvents: (rows: Omit<CalendarEvent, 'id'>[]) => number;
}

const AppContext = createContext<AppContextValue | null>(null);

const VALID_SECTIONS: NavSection[] = ['dashboard', 'staff', 'clients', 'projects', 'tasks', 'calendar', 'quotes', 'invoices', 'payments', 'finances', 'documents', 'assistant', 'packs', 'reports', 'activity', 'settings'];

function getInitialSection(): NavSection {
  const hash = window.location.hash.replace('#', '') as NavSection;
  return VALID_SECTIONS.includes(hash) ? hash : 'dashboard';
}

function readInitialPayments(existingInvoices: Invoice[]): ClientPayment[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.payments);
    if (raw) return JSON.parse(raw) as ClientPayment[];
  } catch {
    // Fallback below
  }
  // Smart migration for workspaces created before payment tracking
  const invoiceIds = new Set(existingInvoices.map((inv) => inv.id));
  const seeded = INITIAL_PAYMENTS.filter((p) => invoiceIds.has(p.invoiceId));
  const seededInvoiceIds = new Set(seeded.map((p) => p.invoiceId));
  const synthesized: ClientPayment[] = existingInvoices
    .filter((inv) => inv.status === 'payee' && !seededInvoiceIds.has(inv.id))
    .map((inv) => ({
      id: generateId('pay'),
      invoiceId: inv.id,
      invoiceNumber: inv.number,
      clientId: inv.clientId,
      clientName: inv.clientName,
      amount: getInvoiceTotalTTC(inv),
      date: inv.paidDate || inv.issueDate || getTodayIso(),
      method: inv.paymentMethod,
      reference: `REG-${inv.number}`,
      notes: 'Règlement initial importé automatiquement.',
      createdAt: inv.createdAt || new Date().toISOString(),
    }));
  return [...seeded, ...synthesized];
}

function computeInvoiceStatusFromPayments(
  invoice: Invoice,
  invoicePayments: ClientPayment[]
): { status: InvoiceStatus; paidDate?: string } {
  if (invoice.status === 'annulee') return { status: 'annulee', paidDate: undefined };
  const totalTTC = getInvoiceTotalTTC(invoice);
  const paid = roundCurrency(invoicePayments.reduce((s, p) => s + Math.max(0, p.amount), 0));
  const today = getTodayIso();

  if (totalTTC > 0 && paid >= totalTTC - 0.009) {
    const latestDate = [...invoicePayments]
      .sort((a, b) => b.date.localeCompare(a.date))[0]?.date;
    return { status: 'payee', paidDate: latestDate || invoice.paidDate || today };
  }
  if (paid > 0) {
    return { status: invoice.dueDate < today ? 'en_retard' : 'partielle', paidDate: undefined };
  }
  if (invoice.status === 'payee' || invoice.status === 'partielle') {
    return { status: invoice.dueDate < today ? 'en_retard' : 'envoyee', paidDate: undefined };
  }
  return { status: invoice.status, paidDate: undefined };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [activeSection, setActiveSectionState] = useState<NavSection>(getInitialSection);
  const [globalSearch, setGlobalSearch] = useState('');

  const [staff, setStaff] = useState<StaffMember[]>(() => readStorage(STORAGE_KEYS.staff, INITIAL_STAFF));
  const [clients, setClients] = useState<Client[]>(() => readStorage(STORAGE_KEYS.clients, INITIAL_CLIENTS));
  const [packs, setPacks] = useState<ServicePack[]>(() => readStorage(STORAGE_KEYS.packs, INITIAL_PACKS));
  const [events, setEvents] = useState<CalendarEvent[]>(() => readStorage(STORAGE_KEYS.events, INITIAL_EVENTS));
  const [quotes, setQuotes] = useState<Quote[]>(() => readStorage(STORAGE_KEYS.quotes, INITIAL_QUOTES));
  const [invoices, setInvoices] = useState<Invoice[]>(() => readStorage(STORAGE_KEYS.invoices, INITIAL_INVOICES));
  const [payments, setPayments] = useState<ClientPayment[]>(() =>
    readInitialPayments(readStorage(STORAGE_KEYS.invoices, INITIAL_INVOICES))
  );
  const [financeEntries, setFinanceEntries] = useState<FinanceEntry[]>(() =>
    readStorage(STORAGE_KEYS.finances, INITIAL_FINANCE_ENTRIES)
  );
  const [documents, setDocuments] = useState<StoredDocument[]>(() =>
    readStorage(STORAGE_KEYS.documents, INITIAL_DOCUMENTS)
  );
  const [projects, setProjects] = useState<Project[]>(() =>
    readStorage(STORAGE_KEYS.projects, INITIAL_PROJECTS)
  );
  const [tasks, setTasks] = useState<TaskItem[]>(() =>
    readStorage(STORAGE_KEYS.tasks, INITIAL_TASKS)
  );
  const [platformUsers, setPlatformUsers] = useState<PlatformUser[]>(() =>
    readStorage(STORAGE_KEYS.users, INITIAL_PLATFORM_USERS)
  );
  const [activeUserId, setActiveUserId] = useState<string>(() =>
    readStorage(STORAGE_KEYS.activeUserId, INITIAL_PLATFORM_USERS[0].id)
  );
  const [activities, setActivities] = useState<ActivityItem[]>(() =>
    readStorage(STORAGE_KEYS.activities, INITIAL_ACTIVITIES)
  );
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile>(() =>
    readStorage(STORAGE_KEYS.company, INITIAL_COMPANY_PROFILE)
  );
  const [preferences, setPreferences] = useState<AppPreferences>(() =>
    readStorage(STORAGE_KEYS.preferences, INITIAL_PREFERENCES)
  );
  const [notifState, setNotifState] = useState<PersistedNotificationState>(() => {
    const saved = readStorage<Partial<PersistedNotificationState>>(
      STORAGE_KEYS.notificationState,
      DEFAULT_PERSISTED_NOTIF_STATE
    );
    return {
      readIds: Array.isArray(saved.readIds) ? saved.readIds : [],
      dismissedIds: Array.isArray(saved.dismissedIds) ? saved.dismissedIds : [],
      settings: { ...DEFAULT_NOTIFICATION_SETTINGS, ...(saved.settings ?? {}) },
    };
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Persist slices to localStorage
  useEffect(() => writeStorage(STORAGE_KEYS.staff, staff), [staff]);
  useEffect(() => writeStorage(STORAGE_KEYS.clients, clients), [clients]);
  useEffect(() => writeStorage(STORAGE_KEYS.packs, packs), [packs]);
  useEffect(() => writeStorage(STORAGE_KEYS.events, events), [events]);
  useEffect(() => writeStorage(STORAGE_KEYS.quotes, quotes), [quotes]);
  useEffect(() => writeStorage(STORAGE_KEYS.invoices, invoices), [invoices]);
  useEffect(() => writeStorage(STORAGE_KEYS.payments, payments), [payments]);
  useEffect(() => writeStorage(STORAGE_KEYS.finances, financeEntries), [financeEntries]);
  useEffect(() => writeStorage(STORAGE_KEYS.documents, documents), [documents]);
  useEffect(() => writeStorage(STORAGE_KEYS.projects, projects), [projects]);
  useEffect(() => writeStorage(STORAGE_KEYS.tasks, tasks), [tasks]);
  useEffect(() => writeStorage(STORAGE_KEYS.users, platformUsers), [platformUsers]);
  useEffect(() => writeStorage(STORAGE_KEYS.activeUserId, activeUserId), [activeUserId]);
  useEffect(() => writeStorage(STORAGE_KEYS.activities, activities), [activities]);
  useEffect(() => writeStorage(STORAGE_KEYS.company, companyProfile), [companyProfile]);
  useEffect(() => writeStorage(STORAGE_KEYS.preferences, preferences), [preferences]);
  useEffect(() => writeStorage(STORAGE_KEYS.notificationState, notifState), [notifState]);

  // Apply theme class to documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.theme]);

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = preferences.language;
  }, [preferences.language]);

  // Sync hash navigation
  useEffect(() => {
    const onHashChange = () => setActiveSectionState(getInitialSection());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const setActiveSection = useCallback((section: NavSection) => {
    setActiveSectionState(section);
    if (window.location.hash !== `#${section}`) {
      window.location.hash = section;
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message: string, variant: ToastVariant = 'success') => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const currentUser = useMemo<PlatformUser>(() => {
    const matched = platformUsers.find((u) => u.id === activeUserId && u.isActive !== false);
    if (matched) return matched;
    const firstActiveAdmin = platformUsers.find((u) => u.role === 'admin' && u.isActive !== false);
    if (firstActiveAdmin) return firstActiveAdmin;
    const firstActive = platformUsers.find((u) => u.isActive !== false);
    return firstActive ?? platformUsers[0] ?? INITIAL_PLATFORM_USERS[0];
  }, [activeUserId, platformUsers]);

  const canAccessSection = useCallback(
    (section: NavSection) => canRoleAccessSection(currentUser.role, section),
    [currentUser.role]
  );

  const activeActorRef = useRef<PlatformUser>(currentUser);
  useEffect(() => {
    activeActorRef.current = currentUser;
  }, [currentUser]);

  const logActivity = useCallback((type: ActivityType, title: string, description: string) => {
    const actor = activeActorRef.current;
    const { module, action } = inferActivityMeta(type);
    const entry: ActivityItem = {
      id: generateId('act'),
      type,
      title,
      description,
      timestamp: new Date().toISOString(),
      read: false,
      actorName: actor?.name ?? 'Julien Roux',
      actorRole: actor?.role ?? 'admin',
      actorEmail: actor?.email ?? 'j.roux@expert-digital.fr',
      module,
      action,
    };
    setActivities((prev) => [entry, ...prev].slice(0, 500));
  }, []);

  const markActivityRead = useCallback((id: string) => {
    setActivities((prev) => prev.map((a) => (a.id === id ? { ...a, read: true } : a)));
  }, []);

  const markAllActivitiesRead = useCallback(() => {
    setActivities((prev) => prev.map((a) => ({ ...a, read: true })));
  }, []);

  const clearActivities = useCallback(() => {
    setActivities([]);
    addToast('Le journal d\'activité a été vidé.', 'info');
  }, [addToast]);

  // Smart live notifications (new clients, deadlines, tasks, unpaid invoices)
  const notifications = useMemo(
    () =>
      buildNotifications({
        events,
        projects,
        tasks,
        invoices,
        payments,
        staff,
        activities,
        currency: preferences.currency,
        settings: notifState.settings,
        readIds: notifState.readIds,
        dismissedIds: notifState.dismissedIds,
      }),
    [activities, events, invoices, notifState, payments, preferences.currency, projects, staff, tasks]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const criticalNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read && n.severity === 'critique').length,
    [notifications]
  );

  const markNotificationRead = useCallback((id: string) => {
    setNotifState((prev) =>
      prev.readIds.includes(id) ? prev : { ...prev, readIds: [...prev.readIds.slice(-300), id] }
    );
    if (id.startsWith('act-')) {
      const actId = id.slice(4);
      setActivities((prev) => prev.map((a) => (a.id === actId ? { ...a, read: true } : a)));
    }
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    const allIds = notifications.map((n) => n.id);
    setNotifState((prev) => {
      const merged = new Set([...prev.readIds, ...allIds]);
      return { ...prev, readIds: Array.from(merged).slice(-400) };
    });
    setActivities((prev) => prev.map((a) => ({ ...a, read: true })));
    addToast('Toutes les notifications sont marquées comme lues.', 'info');
  }, [addToast, notifications]);

  const dismissNotification = useCallback((id: string) => {
    setNotifState((prev) =>
      prev.dismissedIds.includes(id)
        ? prev
        : { ...prev, dismissedIds: [...prev.dismissedIds.slice(-300), id] }
    );
  }, []);

  const restoreDismissedNotifications = useCallback(() => {
    setNotifState((prev) => ({ ...prev, dismissedIds: [] }));
    addToast('Les notifications masquées ont été restaurées.', 'info');
  }, [addToast]);

  const updateNotificationSettings = useCallback(
    (patch: Partial<NotificationSettings>) => {
      setNotifState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      addToast('Préférences de notifications enregistrées.');
    },
    [addToast]
  );

  // Staff CRUD
  const addStaff = useCallback(
    (data: Omit<StaffMember, 'id'>) => {
      const newMember: StaffMember = { ...data, id: generateId('stf') };
      setStaff((prev) => [newMember, ...prev]);
      logActivity('staff_added', 'Collaborateur ajouté', `${data.fullName} (${data.role}) a rejoint l'équipe.`);
      addToast(`${data.fullName} a été ajouté à l'équipe.`);
    },
    [addToast, logActivity]
  );

  const updateStaff = useCallback(
    (id: string, data: Omit<StaffMember, 'id'>) => {
      setStaff((prev) => prev.map((s) => (s.id === id ? { ...data, id } : s)));
      logActivity('staff_updated', 'Fiche collaborateur modifiée', `${data.fullName} (${data.role}) a été mis à jour.`);
      addToast(`Les informations de ${data.fullName} ont été mises à jour.`);
    },
    [addToast, logActivity]
  );

  const deleteStaff = useCallback(
    (id: string) => {
      setStaff((prev) => {
        const target = prev.find((s) => s.id === id);
        if (target) {
          logActivity('staff_deleted', 'Collaborateur supprimé', `${target.fullName} a été retiré de l'effectif.`);
          addToast(`${target.fullName} a été supprimé.`, 'info');
        }
        return prev.filter((s) => s.id !== id);
      });
    },
    [addToast, logActivity]
  );

  // Client CRUD
  const addClient = useCallback(
    (data: Omit<Client, 'id'>) => {
      const newClient: Client = { ...data, id: generateId('cli') };
      setClients((prev) => [newClient, ...prev]);
      const packName = packs.find((p) => p.id === data.packId)?.shortName ?? 'Pack';
      logActivity('client_added', 'Nouveau client ajouté', `${data.companyName} a souscrit au pack ${packName}.`);
      addToast(`${data.companyName} a été ajouté aux clients.`);
    },
    [addToast, logActivity, packs]
  );

  const updateClient = useCallback(
    (id: string, data: Omit<Client, 'id'>) => {
      setClients((prev) => prev.map((c) => (c.id === id ? { ...data, id } : c)));
      logActivity('client_updated', 'Client mis à jour', `Le dossier de ${data.companyName} a été modifié.`);
      addToast(`Le client ${data.companyName} a été mis à jour.`);
    },
    [addToast, logActivity]
  );

  const deleteClient = useCallback(
    (id: string) => {
      setClients((prev) => {
        const target = prev.find((c) => c.id === id);
        if (target) {
          logActivity('client_deleted', 'Client supprimé', `${target.companyName} a été retiré du portefeuille.`);
          addToast(`${target.companyName} a été supprimé.`, 'info');
        }
        return prev.filter((c) => c.id !== id);
      });
    },
    [addToast, logActivity]
  );

  // Pack CRUD
  const updatePack = useCallback(
    (id: string, data: Partial<Omit<ServicePack, 'id'>>) => {
      setPacks((prev) => {
        const next = prev.map((p) => {
          if (p.id === id) return { ...p, ...data };
          if (data.isPopular) return { ...p, isPopular: false };
          return p;
        });
        const updated = next.find((p) => p.id === id);
        if (updated) {
          logActivity('pack_updated', 'Pack modifié', `L'offre « ${updated.name} » a été mise à jour.`);
          addToast(`Le pack « ${updated.shortName} » a été mis à jour.`);
        }
        return next;
      });
    },
    [addToast, logActivity]
  );

  // Calendar Events CRUD
  const addEvent = useCallback(
    (data: Omit<CalendarEvent, 'id'>) => {
      const created: CalendarEvent = { ...data, id: generateId('evt') };
      setEvents((prev) => [...prev, created]);
      const kind = data.type === 'echeance' ? 'Échéance ajoutée' : 'Événement planifié';
      logActivity('event_added', kind, `« ${data.title} » programmé le ${data.date}.`);
      addToast(`« ${data.title} » ajouté au calendrier.`);
    },
    [addToast, logActivity]
  );

  const updateEvent = useCallback(
    (id: string, data: Omit<CalendarEvent, 'id'>) => {
      setEvents((prev) => prev.map((ev) => (ev.id === id ? { ...data, id } : ev)));
      logActivity('event_updated', 'Calendrier mis à jour', `« ${data.title} » a été modifié.`);
      addToast(`« ${data.title} » mis à jour.`);
    },
    [addToast, logActivity]
  );

  const deleteEvent = useCallback(
    (id: string) => {
      setEvents((prev) => {
        const target = prev.find((ev) => ev.id === id);
        if (target) {
          logActivity('event_deleted', 'Événement supprimé', `« ${target.title} » a été retiré du calendrier.`);
          addToast(`« ${target.title} » supprimé.`, 'info');
        }
        return prev.filter((ev) => ev.id !== id);
      });
    },
    [addToast, logActivity]
  );

  const toggleEventStatus = useCallback(
    (id: string, nextStatus: CalendarEventStatus) => {
      setEvents((prev) => {
        const target = prev.find((ev) => ev.id === id);
        if (target) {
          const label = nextStatus === 'termine' ? 'marqué comme terminé' : nextStatus === 'annule' ? 'annulé' : 'replacé en planifié';
          logActivity('event_updated', 'Statut mis à jour', `« ${target.title} » a été ${label}.`);
          addToast(`« ${target.title} » ${label}.`, nextStatus === 'termine' ? 'success' : 'info');
        }
        return prev.map((ev) => (ev.id === id ? { ...ev, status: nextStatus } : ev));
      });
    },
    [addToast, logActivity]
  );

  // Quotes CRUD
  const addQuote = useCallback(
    (data: Omit<Quote, 'id' | 'createdAt'>): Quote => {
      const created: Quote = {
        ...data,
        id: generateId('qte'),
        createdAt: new Date().toISOString(),
      };
      setQuotes((prev) => [created, ...prev]);
      logActivity('quote_added', 'Nouveau devis créé', `${created.number} pour ${created.clientName}.`);
      addToast(`Devis ${created.number} enregistré.`);
      return created;
    },
    [addToast, logActivity]
  );

  const updateQuote = useCallback(
    (id: string, data: Omit<Quote, 'id' | 'createdAt'>) => {
      setQuotes((prev) =>
        prev.map((q) => (q.id === id ? { ...data, id, createdAt: q.createdAt } : q))
      );
      logActivity('quote_updated', 'Devis modifié', `${data.number} (${data.clientName}) a été mis à jour.`);
      addToast(`Devis ${data.number} mis à jour.`);
    },
    [addToast, logActivity]
  );

  const deleteQuote = useCallback(
    (id: string) => {
      setQuotes((prev) => {
        const target = prev.find((q) => q.id === id);
        if (target) {
          logActivity('quote_deleted', 'Devis supprimé', `${target.number} (${target.clientName}) a été supprimé.`);
          addToast(`Devis ${target.number} supprimé.`, 'info');
        }
        return prev.filter((q) => q.id !== id);
      });
    },
    [addToast, logActivity]
  );

  const duplicateQuote = useCallback(
    (id: string): Quote | null => {
      const source = quotes.find((q) => q.id === id);
      if (!source) return null;
      const nextNum = getNextQuoteNumber(quotes.map((q) => q.number));
      const today = new Date();
      const valid = new Date(today.getTime() + 30 * 86400000);
      const iso = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const copy: Quote = {
        ...source,
        id: generateId('qte'),
        number: nextNum,
        status: 'brouillon',
        issueDate: iso(today),
        validUntil: iso(valid),
        items: source.items.map((item) => ({ ...item, id: generateId('qi') })),
        createdAt: new Date().toISOString(),
      };
      setQuotes((prev) => [copy, ...prev]);
      logActivity('quote_added', 'Devis dupliqué', `${copy.number} créé à partir de ${source.number}.`);
      addToast(`Devis dupliqué sous le numéro ${copy.number}.`);
      return copy;
    },
    [addToast, logActivity, quotes]
  );

  const updateQuoteStatus = useCallback(
    (id: string, status: QuoteStatus) => {
      const labels: Record<QuoteStatus, string> = {
        brouillon: 'Brouillon',
        envoye: 'Envoyé',
        accepte: 'Accepté',
        refuse: 'Refusé',
      };
      setQuotes((prev) => {
        const target = prev.find((q) => q.id === id);
        if (target) {
          logActivity('quote_updated', 'Statut du devis modifié', `${target.number} passé en « ${labels[status]} ».`);
          addToast(`Devis ${target.number} marqué comme « ${labels[status]} ».`);
        }
        return prev.map((q) => (q.id === id ? { ...q, status } : q));
      });
    },
    [addToast, logActivity]
  );

  // Invoices CRUD
  const addInvoice = useCallback(
    (data: Omit<Invoice, 'id' | 'createdAt'>): Invoice => {
      const todayStr = getTodayIso();
      const created: Invoice = {
        ...data,
        paidDate: data.status === 'payee' ? data.paidDate || todayStr : undefined,
        id: generateId('inv'),
        createdAt: new Date().toISOString(),
      };
      setInvoices((prev) => [created, ...prev]);
      if (created.status === 'payee') {
        const totalTTC = getInvoiceTotalTTC(created);
        if (totalTTC > 0) {
          const autoPay: ClientPayment = {
            id: generateId('pay'),
            invoiceId: created.id,
            invoiceNumber: created.number,
            clientId: created.clientId,
            clientName: created.clientName,
            amount: totalTTC,
            date: created.paidDate || todayStr,
            method: created.paymentMethod,
            reference: `REG-${created.number}`,
            notes: 'Paiement intégral enregistré à la création de la facture.',
            createdAt: new Date().toISOString(),
          };
          setPayments((prev) => [autoPay, ...prev]);
        }
      }
      logActivity('invoice_added', 'Nouvelle facture créée', `${created.number} pour ${created.clientName}.`);
      addToast(`Facture ${created.number} enregistrée.`);
      return created;
    },
    [addToast, logActivity]
  );

  const updateInvoice = useCallback(
    (id: string, data: Omit<Invoice, 'id' | 'createdAt'>) => {
      const todayStr = getTodayIso();
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === id
            ? {
                ...data,
                paidDate: data.status === 'payee' ? data.paidDate || inv.paidDate || todayStr : undefined,
                id,
                createdAt: inv.createdAt,
              }
            : inv
        )
      );
      // Sync invoice label/client on existing payments
      setPayments((prev) => {
        const updatedPayments = prev.map((p) =>
          p.invoiceId === id
            ? {
                ...p,
                invoiceNumber: data.number,
                clientId: data.clientId,
                clientName: data.clientName,
              }
            : p
        );
        if (data.status === 'payee') {
          const totalTTC = getInvoiceTotalTTC(data);
          const alreadyPaid = roundCurrency(
            updatedPayments.filter((p) => p.invoiceId === id).reduce((s, p) => s + p.amount, 0)
          );
          const remaining = roundCurrency(totalTTC - alreadyPaid);
          if (remaining > 0.01) {
            return [
              {
                id: generateId('pay'),
                invoiceId: id,
                invoiceNumber: data.number,
                clientId: data.clientId,
                clientName: data.clientName,
                amount: remaining,
                date: data.paidDate || todayStr,
                method: data.paymentMethod,
                reference: `SOL-${data.number}`,
                notes: 'Solde enregistré automatiquement (facture marquée payée).',
                createdAt: new Date().toISOString(),
              },
              ...updatedPayments,
            ];
          }
        }
        return updatedPayments;
      });
      logActivity('invoice_updated', 'Facture modifiée', `${data.number} (${data.clientName}) a été mise à jour.`);
      addToast(`Facture ${data.number} mise à jour.`);
    },
    [addToast, logActivity]
  );

  const deleteInvoice = useCallback(
    (id: string) => {
      setInvoices((prev) => {
        const target = prev.find((inv) => inv.id === id);
        if (target) {
          logActivity('invoice_deleted', 'Facture supprimée', `${target.number} (${target.clientName}) a été supprimée.`);
          addToast(`Facture ${target.number} supprimée.`, 'info');
        }
        return prev.filter((inv) => inv.id !== id);
      });
      setPayments((prev) => prev.filter((p) => p.invoiceId !== id));
    },
    [addToast, logActivity]
  );

  const duplicateInvoice = useCallback(
    (id: string): Invoice | null => {
      const source = invoices.find((inv) => inv.id === id);
      if (!source) return null;
      const nextNum = getNextInvoiceNumber(invoices.map((inv) => inv.number));
      const today = new Date();
      const due = new Date(today.getTime() + 30 * 86400000);
      const iso = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const copy: Invoice = {
        ...source,
        id: generateId('inv'),
        number: nextNum,
        status: 'brouillon',
        issueDate: iso(today),
        dueDate: iso(due),
        paidDate: undefined,
        items: source.items.map((item) => ({ ...item, id: generateId('ii') })),
        createdAt: new Date().toISOString(),
      };
      setInvoices((prev) => [copy, ...prev]);
      logActivity('invoice_added', 'Facture dupliquée', `${copy.number} créée à partir de ${source.number}.`);
      addToast(`Facture dupliquée sous le numéro ${copy.number}.`);
      return copy;
    },
    [addToast, invoices, logActivity]
  );

  const updateInvoiceStatus = useCallback(
    (id: string, status: InvoiceStatus) => {
      const labels: Record<InvoiceStatus, string> = {
        brouillon: 'Brouillon',
        envoyee: 'Envoyée',
        partielle: 'Paiement partiel',
        payee: 'Payée',
        en_retard: 'En retard',
        annulee: 'Annulée',
      };
      const todayStr = getTodayIso();
      const target = invoices.find((inv) => inv.id === id);
      if (target) {
        setInvoices((prev) =>
          prev.map((inv) =>
            inv.id === id
              ? { ...inv, status, paidDate: status === 'payee' ? inv.paidDate || todayStr : undefined }
              : inv
          )
        );
        if (status === 'payee') {
          setPayments((prev) => {
            const totalTTC = getInvoiceTotalTTC(target);
            const alreadyPaid = roundCurrency(
              prev.filter((p) => p.invoiceId === id).reduce((s, p) => s + p.amount, 0)
            );
            const remaining = roundCurrency(totalTTC - alreadyPaid);
            if (remaining <= 0.01) return prev;
            const autoPayment: ClientPayment = {
              id: generateId('pay'),
              invoiceId: target.id,
              invoiceNumber: target.number,
              clientId: target.clientId,
              clientName: target.clientName,
              amount: remaining,
              date: todayStr,
              method: target.paymentMethod,
              reference: `SOL-${target.number}`,
              notes:
                alreadyPaid > 0
                  ? 'Solde restant enregistré automatiquement.'
                  : 'Paiement intégral enregistré automatiquement.',
              createdAt: new Date().toISOString(),
            };
            return [autoPayment, ...prev];
          });
        }
        logActivity('invoice_updated', 'Statut de facture mis à jour', `${target.number} passée en « ${labels[status]} ».`);
        addToast(`Facture ${target.number} marquée « ${labels[status]} ».`, status === 'payee' ? 'success' : 'info');
      }
    },
    [addToast, invoices, logActivity]
  );

  const convertQuoteToInvoice = useCallback(
    (quoteId: string): Invoice | null => {
      const source = quotes.find((q) => q.id === quoteId);
      if (!source) return null;
      const nextNum = getNextInvoiceNumber(invoices.map((inv) => inv.number));
      const today = new Date();
      const due = new Date(today.getTime() + 30 * 86400000);
      const iso = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const created: Invoice = {
        id: generateId('inv'),
        number: nextNum,
        title: source.title,
        clientId: source.clientId,
        clientName: source.clientName,
        clientContact: source.clientContact,
        clientEmail: source.clientEmail,
        clientAddress: source.clientAddress,
        quoteNumber: source.number,
        issueDate: iso(today),
        dueDate: iso(due),
        paymentMethod: 'virement',
        status: 'brouillon',
        items: source.items.map((item) => ({ ...item, id: generateId('ii') })),
        globalDiscountPercent: source.globalDiscountPercent,
        taxRate: source.taxRate,
        paymentTerms: source.paymentTerms,
        notes: source.notes,
        createdAt: new Date().toISOString(),
      };
      setInvoices((prev) => [created, ...prev]);
      logActivity(
        'invoice_added',
        'Devis converti en facture',
        `${source.number} a été converti en facture ${created.number}.`
      );
      addToast(`Devis ${source.number} converti en facture ${created.number}.`);
      return created;
    },
    [addToast, invoices, logActivity, quotes]
  );

  // Client Payments CRUD with automatic invoice balance/status synchronization
  const addPayment = useCallback(
    (data: Omit<ClientPayment, 'id' | 'createdAt'>): ClientPayment => {
      const created: ClientPayment = {
        ...data,
        amount: roundCurrency(Math.max(0, data.amount)),
        id: generateId('pay'),
        createdAt: new Date().toISOString(),
      };
      const nextPayments = [created, ...payments];
      setPayments(nextPayments);

      setInvoices((prev) =>
        prev.map((inv) => {
          if (inv.id !== created.invoiceId) return inv;
          const invPayments = nextPayments.filter((p) => p.invoiceId === inv.id);
          const { status, paidDate } = computeInvoiceStatusFromPayments(inv, invPayments);
          return { ...inv, status, paidDate };
        })
      );

      logActivity(
        'payment_added',
        'Paiement enregistré',
        `${created.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} encaissés pour ${created.clientName} (${created.invoiceNumber}).`
      );
      addToast(`Paiement de ${created.invoiceNumber} enregistré.`);
      return created;
    },
    [addToast, logActivity, payments]
  );

  const updatePayment = useCallback(
    (id: string, data: Omit<ClientPayment, 'id' | 'createdAt'>) => {
      const previous = payments.find((p) => p.id === id);
      const nextPayments = payments.map((p) =>
        p.id === id
          ? {
              ...data,
              amount: roundCurrency(Math.max(0, data.amount)),
              id,
              createdAt: p.createdAt,
            }
          : p
      );
      setPayments(nextPayments);

      const affectedIds = new Set<string>([data.invoiceId]);
      if (previous) affectedIds.add(previous.invoiceId);

      setInvoices((prev) =>
        prev.map((inv) => {
          if (!affectedIds.has(inv.id)) return inv;
          const invPayments = nextPayments.filter((p) => p.invoiceId === inv.id);
          const { status, paidDate } = computeInvoiceStatusFromPayments(inv, invPayments);
          return { ...inv, status, paidDate };
        })
      );

      logActivity('payment_updated', 'Paiement modifié', `Règlement mis à jour pour ${data.clientName} (${data.invoiceNumber}).`);
      addToast('Paiement mis à jour.');
    },
    [addToast, logActivity, payments]
  );

  const deletePayment = useCallback(
    (id: string) => {
      const target = payments.find((p) => p.id === id);
      const nextPayments = payments.filter((p) => p.id !== id);
      setPayments(nextPayments);

      if (target) {
        setInvoices((prev) =>
          prev.map((inv) => {
            if (inv.id !== target.invoiceId) return inv;
            const invPayments = nextPayments.filter((p) => p.invoiceId === inv.id);
            const { status, paidDate } = computeInvoiceStatusFromPayments(inv, invPayments);
            return { ...inv, status, paidDate };
          })
        );
        logActivity(
          'payment_deleted',
          'Paiement supprimé',
          `Un règlement de ${target.invoiceNumber} (${target.clientName}) a été annulé.`
        );
        addToast(`Paiement de ${target.invoiceNumber} supprimé.`, 'info');
      }
    },
    [addToast, logActivity, payments]
  );

  // Financial Entries CRUD (additional revenues & agency expenses)
  const addFinanceEntry = useCallback(
    (data: Omit<FinanceEntry, 'id' | 'createdAt'>): FinanceEntry => {
      const created: FinanceEntry = {
        ...data,
        amount: roundCurrency(Math.max(0, data.amount)),
        id: generateId('fin'),
        createdAt: new Date().toISOString(),
      };
      setFinanceEntries((prev) => [created, ...prev]);
      const kind = created.type === 'revenu' ? 'Revenu ajouté' : 'Dépense ajoutée';
      logActivity('finance_added', kind, `« ${created.title} » (${created.category}) enregistré.`);
      addToast(`${created.type === 'revenu' ? 'Revenu' : 'Dépense'} « ${created.title} » enregistré(e).`);
      return created;
    },
    [addToast, logActivity]
  );

  const updateFinanceEntry = useCallback(
    (id: string, data: Omit<FinanceEntry, 'id' | 'createdAt'>) => {
      setFinanceEntries((prev) =>
        prev.map((entry) =>
          entry.id === id
            ? {
                ...data,
                amount: roundCurrency(Math.max(0, data.amount)),
                id,
                createdAt: entry.createdAt,
              }
            : entry
        )
      );
      logActivity('finance_updated', 'Opération financière modifiée', `« ${data.title} » a été mise à jour.`);
      addToast(`Opération « ${data.title} » mise à jour.`);
    },
    [addToast, logActivity]
  );

  const deleteFinanceEntry = useCallback(
    (id: string) => {
      setFinanceEntries((prev) => {
        const target = prev.find((e) => e.id === id);
        if (target) {
          logActivity('finance_deleted', 'Opération financière supprimée', `« ${target.title} » a été retirée.`);
          addToast(`« ${target.title} » supprimé(e).`, 'info');
        }
        return prev.filter((e) => e.id !== id);
      });
    },
    [addToast, logActivity]
  );

  // Documents Storage CRUD
  const addDocument = useCallback(
    (data: Omit<StoredDocument, 'id' | 'uploadedAt' | 'updatedAt'>, explicitId?: string): StoredDocument => {
      const now = new Date().toISOString();
      const created: StoredDocument = {
        ...data,
        id: explicitId || generateId('doc'),
        uploadedAt: now,
        updatedAt: now,
      };
      setDocuments((prev) => [created, ...prev]);
      logActivity('document_added', 'Document ajouté', `« ${created.name} » classé dans ${created.category}.`);
      addToast(`« ${created.name} » enregistré dans le stockage.`);
      return created;
    },
    [addToast, logActivity]
  );

  const updateDocument = useCallback(
    (id: string, patch: Partial<Omit<StoredDocument, 'id' | 'uploadedAt'>>) => {
      const now = new Date().toISOString();
      setDocuments((prev) =>
        prev.map((doc) => (doc.id === id ? { ...doc, ...patch, updatedAt: now } : doc))
      );
      logActivity('document_updated', 'Document mis à jour', `Les informations du fichier ont été modifiées.`);
      addToast('Document mis à jour.');
    },
    [addToast, logActivity]
  );

  const deleteDocument = useCallback(
    (id: string) => {
      setDocuments((prev) => {
        const target = prev.find((d) => d.id === id);
        if (target) {
          logActivity('document_deleted', 'Document supprimé', `« ${target.name} » a été retiré du stockage.`);
          addToast(`« ${target.name} » supprimé.`, 'info');
        }
        return prev.filter((d) => d.id !== id);
      });
      void deleteFileBlob(id);
    },
    [addToast, logActivity]
  );

  const toggleDocumentStar = useCallback((id: string) => {
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === id ? { ...doc, starred: !doc.starred } : doc))
    );
  }, []);

  // Projects CRUD + task checklist helpers
  const computeTaskProgress = (tasks: Project['tasks'], fallback: number): number => {
    if (tasks.length === 0) return Math.min(100, Math.max(0, Math.round(fallback)));
    const doneCount = tasks.filter((t) => t.done).length;
    return Math.round((doneCount / tasks.length) * 100);
  };

  const addProject = useCallback(
    (data: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>): Project => {
      const now = new Date().toISOString();
      const created: Project = {
        ...data,
        progress: computeTaskProgress(data.tasks, data.progress),
        id: generateId('prj'),
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [created, ...prev]);
      logActivity('project_added', 'Nouveau projet créé', `${created.code} — ${created.name} (${created.clientName}).`);
      addToast(`Projet « ${created.name} » créé.`);
      return created;
    },
    [addToast, logActivity]
  );

  const updateProject = useCallback(
    (id: string, patch: Partial<Omit<Project, 'id' | 'createdAt'>>) => {
      const now = new Date().toISOString();
      setProjects((prev) =>
        prev.map((prj) => {
          if (prj.id !== id) return prj;
          const nextTasks = patch.tasks ?? prj.tasks;
          const nextProgress =
            patch.tasks !== undefined
              ? computeTaskProgress(nextTasks, patch.progress ?? prj.progress)
              : patch.progress !== undefined
                ? Math.min(100, Math.max(0, Math.round(patch.progress)))
                : prj.progress;
          return { ...prj, ...patch, tasks: nextTasks, progress: nextProgress, updatedAt: now };
        })
      );
      logActivity('project_updated', 'Projet mis à jour', 'Les détails ou l’avancement du projet ont été modifiés.');
      addToast('Projet mis à jour.');
    },
    [addToast, logActivity]
  );

  const deleteProject = useCallback(
    (id: string) => {
      setProjects((prev) => {
        const target = prev.find((p) => p.id === id);
        if (target) {
          logActivity('project_deleted', 'Projet supprimé', `${target.code} — ${target.name} a été supprimé.`);
          addToast(`Projet « ${target.name} » supprimé.`, 'info');
        }
        return prev.filter((p) => p.id !== id);
      });
    },
    [addToast, logActivity]
  );

  const updateProjectStatus = useCallback(
    (id: string, status: ProjectStatus) => {
      const target = projects.find((p) => p.id === id);
      const now = new Date().toISOString();
      setProjects((prev) =>
        prev.map((prj) =>
          prj.id === id
            ? {
                ...prj,
                status,
                progress: status === 'termine' ? 100 : prj.progress,
                updatedAt: now,
              }
            : prj
        )
      );
      if (target) {
        logActivity(
          'project_updated',
          'Statut du projet modifié',
          `${target.code} — ${target.name} passé en « ${status.replace('_', ' ')} ».`
        );
      }
      addToast('Statut du projet mis à jour.');
    },
    [addToast, logActivity, projects]
  );

  const toggleProjectTask = useCallback((projectId: string, taskId: string) => {
    const now = new Date().toISOString();
    setProjects((prev) =>
      prev.map((prj) => {
        if (prj.id !== projectId) return prj;
        const tasks = prj.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
        const progress = computeTaskProgress(tasks, prj.progress);
        return { ...prj, tasks, progress, updatedAt: now };
      })
    );
  }, []);

  const addProjectTask = useCallback(
    (projectId: string, title: string, assigneeId?: string, dueDate?: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const target = projects.find((p) => p.id === projectId);
      const now = new Date().toISOString();
      setProjects((prev) =>
        prev.map((prj) => {
          if (prj.id !== projectId) return prj;
          const tasks = [
            ...prj.tasks,
            { id: generateId('tsk'), title: trimmed, done: false, assigneeId, dueDate },
          ];
          return { ...prj, tasks, progress: computeTaskProgress(tasks, prj.progress), updatedAt: now };
        })
      );
      logActivity(
        'project_updated',
        'Jalon ajouté au projet',
        `« ${trimmed} » ajouté${target ? ` à ${target.code}` : ''}.`
      );
      addToast('Tâche ajoutée au projet.');
    },
    [addToast, logActivity, projects]
  );

  const deleteProjectTask = useCallback(
    (projectId: string, taskId: string) => {
      const target = projects.find((p) => p.id === projectId);
      const taskTitle = target?.tasks.find((t) => t.id === taskId)?.title;
      const now = new Date().toISOString();
      setProjects((prev) =>
        prev.map((prj) => {
          if (prj.id !== projectId) return prj;
          const tasks = prj.tasks.filter((t) => t.id !== taskId);
          return { ...prj, tasks, progress: computeTaskProgress(tasks, prj.progress), updatedAt: now };
        })
      );
      if (taskTitle) {
        logActivity(
          'project_updated',
          'Jalon retiré du projet',
          `« ${taskTitle} » supprimé${target ? ` de ${target.code}` : ''}.`
        );
      }
    },
    [logActivity, projects]
  );

  // Tasks Manager CRUD + Kanban move + Checklist helpers
  const addTask = useCallback(
    (data: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt'>): TaskItem => {
      const now = new Date().toISOString();
      const created: TaskItem = {
        ...data,
        id: generateId('task'),
        createdAt: now,
        updatedAt: now,
      };
      setTasks((prev) => [created, ...prev]);
      logActivity('task_added', 'Nouvelle tâche créée', `${created.code} — ${created.title}.`);
      addToast(`Tâche « ${created.title} » ajoutée.`);
      return created;
    },
    [addToast, logActivity]
  );

  const updateTask = useCallback(
    (id: string, patch: Partial<Omit<TaskItem, 'id' | 'createdAt'>>) => {
      const now = new Date().toISOString();
      setTasks((prev) =>
        prev.map((task) => (task.id === id ? { ...task, ...patch, updatedAt: now } : task))
      );
      logActivity('task_updated', 'Tâche mise à jour', 'Les détails de la tâche ont été enregistrés.');
      addToast('Tâche mise à jour.');
    },
    [addToast, logActivity]
  );

  const deleteTask = useCallback(
    (id: string) => {
      setTasks((prev) => {
        const target = prev.find((t) => t.id === id);
        if (target) {
          logActivity('task_deleted', 'Tâche supprimée', `${target.code} — ${target.title} a été supprimée.`);
          addToast(`Tâche « ${target.title} » supprimée.`, 'info');
        }
        return prev.filter((t) => t.id !== id);
      });
    },
    [addToast, logActivity]
  );

  const moveTask = useCallback(
    (id: string, nextStatus: TaskStatus, beforeTaskId?: string | null) => {
      const statusLabels: Record<TaskStatus, string> = {
        a_faire: 'À faire',
        en_cours: 'En cours',
        en_revue: 'En revue',
        termine: 'Terminé',
      };
      const source = tasks.find((t) => t.id === id);
      if (!source) return;
      const changedStatus = source.status !== nextStatus;
      const now = new Date().toISOString();
      setTasks((prev) => {
        const current = prev.find((t) => t.id === id);
        if (!current) return prev;
        const updated: TaskItem = { ...current, status: nextStatus, updatedAt: now };
        const withoutSource = prev.filter((t) => t.id !== id);
        if (beforeTaskId) {
          const targetIdx = withoutSource.findIndex((t) => t.id === beforeTaskId);
          if (targetIdx !== -1) {
            return [
              ...withoutSource.slice(0, targetIdx),
              updated,
              ...withoutSource.slice(targetIdx),
            ];
          }
        }
        return [...withoutSource, updated];
      });
      if (changedStatus) {
        logActivity(
          'task_moved',
          `Tâche déplacée vers ${statusLabels[nextStatus]}`,
          `${source.code} « ${source.title} » passée de ${statusLabels[source.status]} à ${statusLabels[nextStatus]}.`
        );
        addToast(`« ${source.title} » déplacée vers ${statusLabels[nextStatus]}.`, 'info');
      }
    },
    [addToast, logActivity, tasks]
  );

  const toggleTaskChecklistItem = useCallback((taskId: string, itemId: string) => {
    const now = new Date().toISOString();
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== taskId) return task;
        return {
          ...task,
          checklist: task.checklist.map((item) =>
            item.id === itemId ? { ...item, done: !item.done } : item
          ),
          updatedAt: now,
        };
      })
    );
  }, []);

  const addTaskChecklistItem = useCallback((taskId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== taskId) return task;
        return {
          ...task,
          checklist: [...task.checklist, { id: generateId('tc'), text: trimmed, done: false }],
          updatedAt: now,
        };
      })
    );
  }, []);

  const deleteTaskChecklistItem = useCallback((taskId: string, itemId: string) => {
    const now = new Date().toISOString();
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== taskId) return task;
        return {
          ...task,
          checklist: task.checklist.filter((item) => item.id !== itemId),
          updatedAt: now,
        };
      })
    );
  }, []);

  // Platform users CRUD + Active Session Switching
  const switchActiveUser = useCallback(
    (id: string) => {
      const target = platformUsers.find((u) => u.id === id);
      if (!target) return;
      if (target.isActive === false) {
        addToast(`Le compte de ${target.name} est suspendu.`, 'error');
        return;
      }
      const now = new Date().toISOString();
      setActiveUserId(target.id);
      setPlatformUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, lastActive: now } : u))
      );
      activeActorRef.current = target;
      if (!canRoleAccessSection(target.role, activeSection)) {
        setActiveSection('dashboard');
      }
      logActivity(
        'user_updated',
        'Changement de session utilisateur',
        `Session basculée sur ${target.name} (${getRoleLabel(target.role)}).`
      );
      addToast(`Connecté en tant que ${target.name} (${getRoleLabel(target.role)}).`, 'info');
    },
    [activeSection, addToast, logActivity, platformUsers, setActiveSection]
  );

  const addPlatformUser = useCallback(
    (data: Omit<PlatformUser, 'id' | 'lastActive'>) => {
      const user: PlatformUser = {
        ...data,
        isActive: data.isActive ?? true,
        id: generateId('usr'),
        lastActive: new Date().toISOString(),
      };
      setPlatformUsers((prev) => [...prev, user]);
      logActivity(
        'user_added',
        'Utilisateur ajouté',
        `${data.name} (${getRoleLabel(data.role)}) a reçu un accès.`
      );
      addToast(`Accès créé pour ${data.name}.`);
    },
    [addToast, logActivity]
  );

  const updatePlatformUser = useCallback(
    (id: string, patch: Partial<Omit<PlatformUser, 'id'>>) => {
      const target = platformUsers.find((u) => u.id === id);
      if (!target) return;
      const nextRole = patch.role ?? target.role;
      const nextActive = patch.isActive ?? target.isActive !== false;
      const activeAdmins = platformUsers.filter(
        (u) => u.role === 'admin' && u.isActive !== false
      );
      if (
        target.role === 'admin' &&
        target.isActive !== false &&
        activeAdmins.length <= 1 &&
        (nextRole !== 'admin' || !nextActive)
      ) {
        addToast('Impossible de modifier le dernier administrateur actif.', 'error');
        return;
      }
      setPlatformUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
      logActivity(
        'user_updated',
        'Fiche utilisateur modifiée',
        `${patch.name ?? target.name} (${getRoleLabel(nextRole)}) mis à jour.`
      );
      addToast(`Profil de ${patch.name ?? target.name} mis à jour.`);
    },
    [addToast, logActivity, platformUsers]
  );

  const updatePlatformUserRole = useCallback(
    (id: string, role: PlatformUser['role']) => {
      const target = platformUsers.find((u) => u.id === id);
      if (!target) return;
      if (target.role === 'admin' && role !== 'admin') {
        const activeAdmins = platformUsers.filter(
          (u) => u.role === 'admin' && u.isActive !== false
        );
        if (activeAdmins.length <= 1 && target.isActive !== false) {
          addToast('Au moins un administrateur actif est requis.', 'error');
          return;
        }
      }
      setPlatformUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));
      logActivity(
        'user_updated',
        'Rôle utilisateur modifié',
        `${target.name} est désormais ${getRoleLabel(role)}.`
      );
      addToast(`${target.name} est désormais ${getRoleLabel(role)}.`);
    },
    [addToast, logActivity, platformUsers]
  );

  const togglePlatformUserActive = useCallback(
    (id: string) => {
      const target = platformUsers.find((u) => u.id === id);
      if (!target) return;
      const currentlyActive = target.isActive !== false;
      if (currentlyActive && target.role === 'admin') {
        const activeAdmins = platformUsers.filter(
          (u) => u.role === 'admin' && u.isActive !== false
        );
        if (activeAdmins.length <= 1) {
          addToast('Impossible de suspendre le dernier administrateur actif.', 'error');
          return;
        }
      }
      const nextActive = !currentlyActive;
      setPlatformUsers((prev) =>
        prev.map((u) => (u.id === id ? { ...u, isActive: nextActive } : u))
      );
      if (!nextActive && activeUserId === id) {
        const fallbackAdmin = platformUsers.find(
          (u) => u.id !== id && u.role === 'admin' && u.isActive !== false
        );
        if (fallbackAdmin) setActiveUserId(fallbackAdmin.id);
      }
      logActivity(
        'user_updated',
        nextActive ? 'Accès réactivé' : 'Accès suspendu',
        `Le compte de ${target.name} (${getRoleLabel(target.role)}) a été ${
          nextActive ? 'réactivé' : 'suspendu'
        }.`
      );
      addToast(
        `Accès de ${target.name} ${nextActive ? 'réactivé' : 'suspendu'}.`,
        nextActive ? 'success' : 'info'
      );
    },
    [activeUserId, addToast, logActivity, platformUsers]
  );

  const deletePlatformUser = useCallback(
    (id: string) => {
      const target = platformUsers.find((u) => u.id === id);
      if (!target) return;
      if (target.role === 'admin' && target.isActive !== false) {
        const activeAdmins = platformUsers.filter(
          (u) => u.role === 'admin' && u.isActive !== false
        );
        if (activeAdmins.length <= 1) {
          addToast('Impossible de supprimer le dernier administrateur actif.', 'error');
          return;
        }
      }
      setPlatformUsers((prev) => prev.filter((u) => u.id !== id));
      if (activeUserId === id) {
        const fallback = platformUsers.find((u) => u.id !== id && u.isActive !== false);
        if (fallback) setActiveUserId(fallback.id);
      }
      logActivity(
        'user_deleted',
        'Accès utilisateur révoqué',
        `${target.name} (${target.email}) a été retiré des accès.`
      );
      addToast(`L'accès de ${target.name} a été révoqué.`, 'info');
    },
    [activeUserId, addToast, logActivity, platformUsers]
  );

  // Company & Preferences
  const updateCompanyProfile = useCallback(
    (data: CompanyProfile) => {
      setCompanyProfile(data);
      logActivity('settings_updated', 'Profil entreprise enregistré', `Coordonnées de ${data.name} mises à jour.`);
      addToast('Profil de l\'entreprise enregistré.');
    },
    [addToast, logActivity]
  );

  const updatePreferences = useCallback(
    (data: Partial<AppPreferences>) => {
      setPreferences((prev) => ({ ...prev, ...data }));
      const changed = Object.keys(data).join(', ');
      logActivity('settings_updated', 'Préférences mises à jour', `Paramètres modifiés : ${changed}.`);
      addToast('Préférences enregistrées.');
    },
    [addToast, logActivity]
  );

  const toggleTheme = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const resetAllData = useCallback(() => {
    setStaff(INITIAL_STAFF);
    setClients(INITIAL_CLIENTS);
    setPacks(INITIAL_PACKS);
    setEvents(INITIAL_EVENTS);
    setQuotes(INITIAL_QUOTES);
    setInvoices(INITIAL_INVOICES);
    setPayments(INITIAL_PAYMENTS);
    setFinanceEntries(INITIAL_FINANCE_ENTRIES);
    setDocuments(INITIAL_DOCUMENTS);
    setProjects(INITIAL_PROJECTS);
    setTasks(INITIAL_TASKS);
    void clearAllFileBlobs();
    setPlatformUsers(INITIAL_PLATFORM_USERS);
    setActiveUserId(INITIAL_PLATFORM_USERS[0].id);
    setActivities(INITIAL_ACTIVITIES);
    setCompanyProfile(INITIAL_COMPANY_PROFILE);
    setPreferences(INITIAL_PREFERENCES);
    setNotifState(DEFAULT_PERSISTED_NOTIF_STATE);
    addToast('Les données de démonstration ont été restaurées.', 'info');
  }, [addToast]);

  const importClients = useCallback(
    (rows: Omit<Client, 'id'>[]) => {
      if (rows.length === 0) return 0;
      const created: Client[] = rows.map((r) => ({ ...r, id: generateId('cli') }));
      setClients((prev) => [...created, ...prev]);
      logActivity(
        'data_imported',
        'Clients importés (Excel/CSV)',
        `${created.length} client(s) ajouté(s) depuis un fichier tableur.`
      );
      addToast(`${created.length} client(s) importé(s) avec succès.`);
      return created.length;
    },
    [addToast, logActivity]
  );

  const importStaff = useCallback(
    (rows: Omit<StaffMember, 'id'>[]) => {
      if (rows.length === 0) return 0;
      const created: StaffMember[] = rows.map((r) => ({ ...r, id: generateId('stf') }));
      setStaff((prev) => [...created, ...prev]);
      logActivity(
        'data_imported',
        'Personnel importé (Excel/CSV)',
        `${created.length} collaborateur(s) ajouté(s) depuis un fichier tableur.`
      );
      addToast(`${created.length} collaborateur(s) importé(s) avec succès.`);
      return created.length;
    },
    [addToast, logActivity]
  );

  const importFinanceEntries = useCallback(
    (rows: Omit<FinanceEntry, 'id' | 'createdAt'>[]) => {
      if (rows.length === 0) return 0;
      const nowIso = new Date().toISOString();
      const created: FinanceEntry[] = rows.map((r) => ({
        ...r,
        amount: roundCurrency(Math.max(0, r.amount)),
        id: generateId('fin'),
        createdAt: nowIso,
      }));
      setFinanceEntries((prev) => [...created, ...prev]);
      logActivity(
        'data_imported',
        'Écritures financières importées',
        `${created.length} ligne(s) ajoutée(s) depuis un fichier tableur.`
      );
      addToast(`${created.length} écriture(s) financière(s) importée(s).`);
      return created.length;
    },
    [addToast, logActivity]
  );

  const importEvents = useCallback(
    (rows: Omit<CalendarEvent, 'id'>[]) => {
      if (rows.length === 0) return 0;
      const created: CalendarEvent[] = rows.map((r) => ({ ...r, id: generateId('evt') }));
      setEvents((prev) => [...created, ...prev]);
      logActivity(
        'data_imported',
        'Événements importés (Excel/CSV)',
        `${created.length} événement(s) ajouté(s) au calendrier.`
      );
      addToast(`${created.length} événement(s) importé(s) au calendrier.`);
      return created.length;
    },
    [addToast, logActivity]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      activeSection,
      setActiveSection,
      globalSearch,
      setGlobalSearch,
      staff,
      addStaff,
      updateStaff,
      deleteStaff,
      clients,
      addClient,
      updateClient,
      deleteClient,
      packs,
      updatePack,
      events,
      addEvent,
      updateEvent,
      deleteEvent,
      toggleEventStatus,
      quotes,
      addQuote,
      updateQuote,
      deleteQuote,
      duplicateQuote,
      updateQuoteStatus,
      invoices,
      addInvoice,
      updateInvoice,
      deleteInvoice,
      duplicateInvoice,
      updateInvoiceStatus,
      convertQuoteToInvoice,
      payments,
      addPayment,
      updatePayment,
      deletePayment,
      financeEntries,
      addFinanceEntry,
      updateFinanceEntry,
      deleteFinanceEntry,
      documents,
      addDocument,
      updateDocument,
      deleteDocument,
      toggleDocumentStar,
      projects,
      addProject,
      updateProject,
      deleteProject,
      updateProjectStatus,
      toggleProjectTask,
      addProjectTask,
      deleteProjectTask,
      tasks,
      addTask,
      updateTask,
      deleteTask,
      moveTask,
      toggleTaskChecklistItem,
      addTaskChecklistItem,
      deleteTaskChecklistItem,
      platformUsers,
      activeUserId,
      currentUser,
      canAccessSection,
      switchActiveUser,
      addPlatformUser,
      updatePlatformUser,
      updatePlatformUserRole,
      togglePlatformUserActive,
      deletePlatformUser,
      companyProfile,
      updateCompanyProfile,
      preferences,
      updatePreferences,
      toggleTheme,
      activities,
      logActivity,
      markActivityRead,
      markAllActivitiesRead,
      clearActivities,
      notifications,
      unreadNotificationCount,
      criticalNotificationCount,
      dismissedNotificationCount: notifState.dismissedIds.length,
      notificationSettings: notifState.settings,
      updateNotificationSettings,
      markNotificationRead,
      markAllNotificationsRead,
      dismissNotification,
      restoreDismissedNotifications,
      toasts,
      addToast,
      dismissToast,
      resetAllData,
      importClients,
      importStaff,
      importFinanceEntries,
      importEvents,
    }),
    [
      activeSection,
      setActiveSection,
      globalSearch,
      staff,
      addStaff,
      updateStaff,
      deleteStaff,
      clients,
      addClient,
      updateClient,
      deleteClient,
      packs,
      updatePack,
      events,
      addEvent,
      updateEvent,
      deleteEvent,
      toggleEventStatus,
      quotes,
      addQuote,
      updateQuote,
      deleteQuote,
      duplicateQuote,
      updateQuoteStatus,
      invoices,
      addInvoice,
      updateInvoice,
      deleteInvoice,
      duplicateInvoice,
      updateInvoiceStatus,
      convertQuoteToInvoice,
      payments,
      addPayment,
      updatePayment,
      deletePayment,
      financeEntries,
      addFinanceEntry,
      updateFinanceEntry,
      deleteFinanceEntry,
      documents,
      addDocument,
      updateDocument,
      deleteDocument,
      toggleDocumentStar,
      projects,
      addProject,
      updateProject,
      deleteProject,
      updateProjectStatus,
      toggleProjectTask,
      addProjectTask,
      deleteProjectTask,
      tasks,
      addTask,
      updateTask,
      deleteTask,
      moveTask,
      toggleTaskChecklistItem,
      addTaskChecklistItem,
      deleteTaskChecklistItem,
      platformUsers,
      activeUserId,
      currentUser,
      canAccessSection,
      switchActiveUser,
      addPlatformUser,
      updatePlatformUser,
      updatePlatformUserRole,
      togglePlatformUserActive,
      deletePlatformUser,
      companyProfile,
      updateCompanyProfile,
      preferences,
      updatePreferences,
      toggleTheme,
      activities,
      logActivity,
      markActivityRead,
      markAllActivitiesRead,
      clearActivities,
      notifications,
      unreadNotificationCount,
      criticalNotificationCount,
      notifState.dismissedIds.length,
      notifState.settings,
      updateNotificationSettings,
      markNotificationRead,
      markAllNotificationsRead,
      dismissNotification,
      restoreDismissedNotifications,
      toasts,
      addToast,
      dismissToast,
      resetAllData,
      importClients,
      importStaff,
      importFinanceEntries,
      importEvents,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
