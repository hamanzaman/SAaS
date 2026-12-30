export type NavSection =
  | 'dashboard'
  | 'staff'
  | 'clients'
  | 'projects'
  | 'tasks'
  | 'calendar'
  | 'quotes'
  | 'invoices'
  | 'payments'
  | 'finances'
  | 'documents'
  | 'assistant'
  | 'packs'
  | 'reports'
  | 'activity'
  | 'settings';

export type Language = 'fr' | 'en' | 'es';
export type CurrencyCode = 'EUR' | 'USD' | 'CHF' | 'MAD';
export type ThemeMode = 'light' | 'dark';

export type StaffRole =
  | 'Community Manager'
  | 'Développeur Web'
  | 'Expert SEO'
  | 'Media Buyer'
  | 'Designer UI/UX'
  | 'Chef de Projet'
  | 'Copywriter';

export type StaffStatus = 'actif' | 'inactif';

export interface StaffMember {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: StaffRole;
  hireDate: string; // YYYY-MM-DD
  salary: number; // monthly
  status: StaffStatus;
  avatarUrl?: string;
}

export type ClientStatus = 'actif' | 'en_pause';

export type PackIconKey = 'share' | 'globe' | 'search' | 'target';

export interface ServicePack {
  id: string;
  name: string;
  shortName: string;
  serviceCategory: 'Social Media' | 'Sites Web' | 'SEO' | 'SEA';
  description: string;
  features: string[];
  price: number; // monthly price in base currency
  billingNote: string;
  icon: PackIconKey;
  color: string; // hex accent for charts
  isPopular: boolean;
  isActive: boolean;
}

export interface Client {
  id: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  packId: string;
  startDate: string; // YYYY-MM-DD
  monthlyAmount: number;
  status: ClientStatus;
}

export type ActivityType =
  | 'client_added'
  | 'client_updated'
  | 'client_deleted'
  | 'staff_added'
  | 'staff_updated'
  | 'staff_deleted'
  | 'pack_updated'
  | 'event_added'
  | 'event_updated'
  | 'event_deleted'
  | 'quote_added'
  | 'quote_updated'
  | 'quote_deleted'
  | 'invoice_added'
  | 'invoice_updated'
  | 'invoice_deleted'
  | 'payment_added'
  | 'payment_updated'
  | 'payment_deleted'
  | 'finance_added'
  | 'finance_updated'
  | 'finance_deleted'
  | 'document_added'
  | 'document_updated'
  | 'document_deleted'
  | 'user_added'
  | 'user_updated'
  | 'user_deleted'
  | 'settings_updated'
  | 'report_exported'
  | 'data_imported'
  | 'data_exported'
  | 'project_added'
  | 'project_updated'
  | 'project_deleted'
  | 'task_added'
  | 'task_updated'
  | 'task_moved'
  | 'task_deleted';

export type ActivityModule =
  | 'clients'
  | 'staff'
  | 'projects'
  | 'tasks'
  | 'calendar'
  | 'quotes'
  | 'invoices'
  | 'payments'
  | 'finances'
  | 'documents'
  | 'packs'
  | 'reports'
  | 'settings'
  | 'system';

export type ActivityAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'status'
  | 'import'
  | 'export'
  | 'settings';

export type InvoiceStatus = 'brouillon' | 'envoyee' | 'partielle' | 'payee' | 'en_retard' | 'annulee';
export type PaymentMethod = 'virement' | 'carte' | 'prelevement' | 'cheque';

export interface ClientPayment {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  clientId?: string;
  clientName: string;
  amount: number; // positive amount paid in base currency (TTC)
  date: string; // YYYY-MM-DD
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  createdAt: string; // ISO
}

export type FinanceEntryType = 'revenu' | 'depense';
export type FinanceStatus = 'valide' | 'en_attente';
export type RevenueCategory =
  | 'Prestations'
  | 'Abonnements'
  | 'Commissions'
  | 'Formation'
  | 'Subvention'
  | 'Autre';
export type ExpenseCategory =
  | 'Salaires'
  | 'Logiciels & SaaS'
  | 'Publicité & Média'
  | 'Bureaux & Loyer'
  | 'Sous-traitance'
  | 'Déplacements'
  | 'Impôts & Charges'
  | 'Matériel'
  | 'Autre';

export interface FinanceEntry {
  id: string;
  type: FinanceEntryType;
  title: string;
  category: RevenueCategory | ExpenseCategory;
  amount: number; // positive amount in base currency
  date: string; // YYYY-MM-DD
  method: PaymentMethod;
  status: FinanceStatus;
  counterparty: string; // fournisseur ou source
  reference?: string;
  recurring?: boolean;
  notes?: string;
  createdAt: string; // ISO
}

export type DocumentCategory = 'contrats' | 'devis' | 'factures' | 'clients' | 'autres';

export interface StoredDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  clientId?: string;
  clientName?: string;
  mimeType: string;
  size: number; // bytes
  tags: string[];
  notes?: string;
  starred?: boolean;
  hasBlob: boolean; // binary data persisted in IndexedDB
  uploadedAt: string; // ISO
  updatedAt: string; // ISO
}

export type ProjectStatus = 'planifie' | 'en_cours' | 'en_revue' | 'termine' | 'en_pause';
export type ProjectPriority = 'basse' | 'normale' | 'haute';

export interface ProjectTask {
  id: string;
  title: string;
  done: boolean;
  assigneeId?: string;
  dueDate?: string; // YYYY-MM-DD
}

export interface Project {
  id: string;
  code: string; // e.g. PRJ-2026-001
  name: string;
  description: string;
  clientId?: string;
  clientName: string;
  packId?: string;
  managerId?: string;
  teamIds: string[];
  startDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  budget: number;
  spent: number;
  status: ProjectStatus;
  priority: ProjectPriority;
  progress: number; // 0..100
  tasks: ProjectTask[];
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export type TaskStatus = 'a_faire' | 'en_cours' | 'en_revue' | 'termine';
export type TaskPriority = 'basse' | 'normale' | 'haute' | 'urgente';

export interface TaskChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskItem {
  id: string;
  code: string; // e.g. TSK-2026-001
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId?: string;
  clientId?: string;
  projectId?: string;
  dueDate: string; // YYYY-MM-DD
  estimatedHours?: number;
  tags: string[];
  checklist: TaskChecklistItem[];
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string; // ISO
  error?: boolean;
}

export interface AiAuditRisk {
  title: string;
  detail: string;
  severity: 'haute' | 'moyenne' | 'basse';
}

export interface AiAuditOpportunity {
  title: string;
  impact: string;
  detail: string;
}

export interface AiAuditActionItem {
  priority: number;
  action: string;
  targetArea: string;
  expectedOutcome: string;
}

export interface AiAuditReport {
  generatedAt: string; // ISO
  healthScore: number; // 0..100
  healthLabel: string;
  executiveSummary: string;
  strengths: string[];
  risks: AiAuditRisk[];
  opportunities: AiAuditOpportunity[];
  actionPlan: AiAuditActionItem[];
}

export interface Invoice {
  id: string;
  number: string; // e.g. FAC-2026-001
  title: string;
  clientId?: string;
  clientName: string;
  clientContact: string;
  clientEmail: string;
  clientAddress?: string;
  quoteNumber?: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  paidDate?: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  status: InvoiceStatus;
  items: QuoteLineItem[];
  globalDiscountPercent: number;
  taxRate: number;
  paymentTerms: string;
  notes: string;
  createdAt: string; // ISO
}

export type QuoteStatus = 'brouillon' | 'envoye' | 'accepte' | 'refuse';

export interface QuoteLineItem {
  id: string;
  description: string;
  details?: string;
  quantity: number;
  unitPrice: number; // HT
  discountPercent: number; // 0 to 100
}

export interface Quote {
  id: string;
  number: string; // e.g. DEV-2026-001
  title: string;
  clientId?: string;
  clientName: string;
  clientContact: string;
  clientEmail: string;
  clientAddress?: string;
  issueDate: string; // YYYY-MM-DD
  validUntil: string; // YYYY-MM-DD
  status: QuoteStatus;
  items: QuoteLineItem[];
  globalDiscountPercent: number; // 0 to 100
  taxRate: number; // e.g. 20
  paymentTerms: string;
  notes: string;
  createdAt: string; // ISO
}

export type CalendarEventType = 'rendez_vous' | 'echeance' | 'reunion' | 'livraison';
export type CalendarEventStatus = 'planifie' | 'termine' | 'annule';
export type CalendarEventPriority = 'basse' | 'normale' | 'haute';

export interface CalendarEvent {
  id: string;
  title: string;
  type: CalendarEventType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  allDay: boolean;
  clientId?: string;
  staffId?: string;
  location?: string;
  description?: string;
  status: CalendarEventStatus;
  priority: CalendarEventPriority;
}

export interface ActivityItem {
  id: string;
  type: ActivityType;
  title: string;
  description: string;
  timestamp: string; // ISO string
  read: boolean;
  actorName?: string;
  actorRole?: PlatformUserRole;
  actorEmail?: string;
  module?: ActivityModule;
  action?: ActivityAction;
}

export type PlatformUserRole = 'admin' | 'manager' | 'employe';

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  role: PlatformUserRole;
  jobTitle?: string;
  isActive?: boolean;
  avatarUrl?: string;
  lastActive: string;
}

export interface CompanyProfile {
  name: string;
  tagline: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  siret: string;
  logoDataUrl: string | null;
}

export interface AppPreferences {
  theme: ThemeMode;
  language: Language;
  currency: CurrencyCode;
}

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

export type NotificationCategory = 'client' | 'echeance' | 'tache' | 'facture' | 'systeme';
export type NotificationSeverity = 'critique' | 'attention' | 'info';

export interface NotificationSettings {
  newClients: boolean;
  deadlines: boolean;
  tasks: boolean;
  unpaidInvoices: boolean;
  leadDays: number; // 1 | 3 | 7 | 14 days ahead for upcoming deadlines
}

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  description: string;
  timestamp: string; // ISO string for ordering / display
  metaLabel?: string; // e.g. "En retard · 5 j", "Solde 1 974 €"
  targetSection: NavSection;
  read: boolean;
  source: 'live' | 'activity';
}
