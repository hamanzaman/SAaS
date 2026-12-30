import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Building2,
  Check,
  Download,
  Edit2,
  FileSpreadsheet,
  Lock,
  LogIn,
  Moon,
  Plus,
  Power,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { DataExchangeModal } from '../components/data/DataExchangeModal';
import {
  NotificationCenterDrawer,
  type NotificationDrawerTab,
} from '../components/notifications/NotificationCenterDrawer';
import { Avatar } from '../components/ui/Avatar';
import { BrandLogo } from '../components/ui/BrandLogo';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { CurrencyCode, Language, PlatformUser, PlatformUserRole } from '../types';
import { formatRelativeTime } from '../utils/format';
import {
  PERMISSION_MATRIX,
  ROLE_META,
  ROLE_ORDER,
  getRoleLabel,
} from '../utils/permissions';

export function SettingsPage() {
  const {
    companyProfile,
    updateCompanyProfile,
    preferences,
    updatePreferences,
    platformUsers,
    activeUserId,
    switchActiveUser,
    addPlatformUser,
    updatePlatformUser,
    updatePlatformUserRole,
    togglePlatformUserActive,
    deletePlatformUser,
    resetAllData,
    addToast,
    unreadNotificationCount,
    criticalNotificationCount,
    notificationSettings,
  } = useApp();
  const t = useTranslations(preferences.language);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [profileForm, setProfileForm] = useState(companyProfile);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserJobTitle, setNewUserJobTitle] = useState('');
  const [newUserRole, setNewUserRole] = useState<PlatformUserRole>('employe');
  const [roleFilter, setRoleFilter] = useState<'all' | PlatformUserRole>('all');
  const [editingUser, setEditingUser] = useState<PlatformUser | null>(null);
  const [editForm, setEditForm] = useState<{
    name: string;
    email: string;
    jobTitle: string;
    role: PlatformUserRole;
  }>({ name: '', email: '', jobTitle: '', role: 'employe' });
  const [userToDelete, setUserToDelete] = useState<PlatformUser | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [exchangeTab, setExchangeTab] = useState<'import' | 'export' | null>(null);
  const [notifDrawerTab, setNotifDrawerTab] = useState<NotificationDrawerTab | null>(null);

  const userStats = useMemo(() => {
    const active = platformUsers.filter((u) => u.isActive !== false).length;
    const admins = platformUsers.filter((u) => u.role === 'admin').length;
    const managers = platformUsers.filter((u) => u.role === 'manager').length;
    const employes = platformUsers.filter((u) => u.role === 'employe').length;
    return { total: platformUsers.length, active, admins, managers, employes };
  }, [platformUsers]);

  const filteredUsers = useMemo(
    () =>
      roleFilter === 'all'
        ? platformUsers
        : platformUsers.filter((u) => u.role === roleFilter),
    [platformUsers, roleFilter]
  );

  const openEditUser = (user: PlatformUser) => {
    setEditingUser(user);
    setEditForm({
      name: user.name,
      email: user.email,
      jobTitle: user.jobTitle ?? '',
      role: user.role,
    });
  };

  const handleSaveEditUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editForm.name.trim() || !editForm.email.trim()) {
      addToast("Le nom et l'email sont requis.", 'error');
      return;
    }
    updatePlatformUser(editingUser.id, {
      name: editForm.name.trim(),
      email: editForm.email.trim(),
      jobTitle: editForm.jobTitle.trim() || undefined,
    });
    if (editForm.role !== editingUser.role) {
      updatePlatformUserRole(editingUser.id, editForm.role);
    }
    setEditingUser(null);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast('Veuillez sélectionner un fichier image.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProfileForm((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.name.trim()) {
      addToast('Le nom de l\'entreprise est requis.', 'error');
      return;
    }
    updateCompanyProfile({ ...profileForm, name: profileForm.name.trim() });
  };

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim()) {
      addToast("Veuillez saisir le nom et l'email de l'utilisateur.", 'error');
      return;
    }
    addPlatformUser({
      name: newUserName.trim(),
      email: newUserEmail.trim(),
      jobTitle: newUserJobTitle.trim() || undefined,
      role: newUserRole,
      isActive: true,
    });
    setNewUserName('');
    setNewUserEmail('');
    setNewUserJobTitle('');
    setNewUserRole('employe');
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t.settingsTitle}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.settingsSubtitle}</p>
      </div>

      {/* Section 1: Company Profile */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <Building2 className="h-[18px] w-[18px]" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Profil de l'entreprise
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Identité affichée dans la barre latérale et sur vos exports PDF.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-5">
          {/* Logo Picker */}
          <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
          <BrandLogo
            logoDataUrl={profileForm.logoDataUrl}
            alt={profileForm.name}
            size="lg"
          />
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Importer un logo</span>
              </button>
              {profileForm.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setProfileForm((prev) => ({ ...prev, logoDataUrl: null }))}
                  className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400"
                >
                  Retirer
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Nom de l'agence
              </label>
              <input
                type="text"
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Slogan / Activité
              </label>
              <input
                type="text"
                value={profileForm.tagline}
                onChange={(e) => setProfileForm((p) => ({ ...p, tagline: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Email de contact
              </label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Téléphone
              </label>
              <input
                type="tel"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Adresse postale
              </label>
              <input
                type="text"
                value={profileForm.address}
                onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Site web
                </label>
                <input
                  type="url"
                  value={profileForm.website}
                  onChange={(e) => setProfileForm((p) => ({ ...p, website: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  SIRET
                </label>
                <input
                  type="text"
                  value={profileForm.siret}
                  onChange={(e) => setProfileForm((p) => ({ ...p, siret: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700"
            >
              <Save className="h-4 w-4" />
              <span>{t.save}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Section 2: Preferences */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Préférences</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Personnalisez l'apparence, la langue de l'interface et la devise affichée.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Theme */}
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Thème
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => updatePreferences({ theme: 'light' })}
                className={`flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-medium transition-colors ${
                  preferences.theme === 'light'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Sun className="h-4 w-4" />
                <span>Clair</span>
              </button>
              <button
                type="button"
                onClick={() => updatePreferences({ theme: 'dark' })}
                className={`flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-medium transition-colors ${
                  preferences.theme === 'dark'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Moon className="h-4 w-4" />
                <span>Sombre</span>
              </button>
            </div>
          </div>

          {/* Language */}
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Langue de l'interface
            </label>
            <select
              value={preferences.language}
              onChange={(e) => updatePreferences({ language: e.target.value as Language })}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="fr">Français</option>
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
          </div>

          {/* Currency */}
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Devise par défaut
            </label>
            <select
              value={preferences.currency}
              onChange={(e) => updatePreferences({ currency: e.target.value as CurrencyCode })}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="EUR">Euro (€)</option>
              <option value="USD">Dollar américain ($)</option>
              <option value="CHF">Franc suisse (CHF)</option>
              <option value="MAD">Dirham marocain (MAD)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Section 3: Multi-User Management & RBAC */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400">
              <UserCheck className="h-[18px] w-[18px]" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Utilisateurs & rôles
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gérez les accès Administrateur, Manager et Employé et changez de session pour tester chaque rôle.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 self-start rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300 tabular-nums sm:self-auto">
            <Users className="h-3.5 w-3.5 text-slate-500" />
            {userStats.active} actif{userStats.active > 1 ? 's' : ''} / {userStats.total}
          </span>
        </div>

        {/* Role summary counters */}
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {ROLE_ORDER.map((roleKey) => {
            const meta = ROLE_META[roleKey];
            const count =
              roleKey === 'admin'
                ? userStats.admins
                : roleKey === 'manager'
                ? userStats.managers
                : userStats.employes;
            const isSelected = roleFilter === roleKey;
            return (
              <button
                key={roleKey}
                type="button"
                onClick={() => setRoleFilter(isSelected ? 'all' : roleKey)}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/40 dark:border-indigo-500/80 dark:bg-indigo-950/30'
                    : 'border-slate-200/80 bg-slate-50/60 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                  <span className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {count}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {meta.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Add User Inline Form */}
        <form
          onSubmit={handleAddUser}
          className="mb-5 grid grid-cols-1 gap-3 border-b border-slate-100 pb-5 dark:border-slate-800 md:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="text"
            value={newUserName}
            onChange={(e) => setNewUserName(e.target.value)}
            placeholder="Nom complet"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <input
            type="email"
            value={newUserEmail}
            onChange={(e) => setNewUserEmail(e.target.value)}
            placeholder="email@expert-digital.fr"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <input
            type="text"
            value={newUserJobTitle}
            onChange={(e) => setNewUserJobTitle(e.target.value)}
            placeholder="Fonction (optionnel)"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <select
            value={newUserRole}
            onChange={(e) => setNewUserRole(e.target.value as PlatformUserRole)}
            aria-label="Rôle du nouvel utilisateur"
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="admin">Administrateur</option>
            <option value="manager">Manager</option>
            <option value="employe">Employé</option>
          </select>
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Ajouter un accès</span>
          </button>
        </form>

        {/* Filter bar when filtered */}
        {roleFilter !== 'all' && (
          <div className="mb-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Filtré par rôle : <strong className="text-slate-700 dark:text-slate-200">{getRoleLabel(roleFilter)}</strong> ({filteredUsers.length})
            </span>
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Afficher tous les rôles
            </button>
          </div>
        )}

        {/* Users List */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredUsers.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Aucun utilisateur avec ce rôle.
            </p>
          ) : (
            filteredUsers.map((user) => {
              const isActiveSession = user.id === activeUserId;
              const isEnabled = user.isActive !== false;
              const roleMeta = ROLE_META[user.role] ?? ROLE_META.employe;

              return (
                <div
                  key={user.id}
                  className={`flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 lg:flex-row lg:items-center lg:justify-between ${
                    !isEnabled ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={user.name} src={user.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {user.name}
                        </p>
                        <span
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.label}
                        </span>
                        {isActiveSession && (
                          <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Session active
                          </span>
                        )}
                        {!isEnabled && (
                          <span className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            Suspendu
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {user.jobTitle ? `${user.jobTitle} · ` : ''}
                        {user.email} · {formatRelativeTime(user.lastActive, preferences.language)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isActiveSession && isEnabled && (
                      <button
                        type="button"
                        onClick={() => switchActiveUser(user.id)}
                        title="Basculer sur ce profil"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-950"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Utiliser</span>
                      </button>
                    )}

                    <select
                      value={user.role}
                      onChange={(e) =>
                        updatePlatformUserRole(user.id, e.target.value as PlatformUserRole)
                      }
                      aria-label={`Rôle de ${user.name}`}
                      className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <option value="admin">Administrateur</option>
                      <option value="manager">Manager</option>
                      <option value="employe">Employé</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => openEditUser(user)}
                      title="Modifier le profil"
                      aria-label={`Modifier ${user.name}`}
                      className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => togglePlatformUserActive(user.id)}
                      title={isEnabled ? 'Suspendre cet accès' : 'Réactiver cet accès'}
                      aria-label={isEnabled ? `Suspendre ${user.name}` : `Réactiver ${user.name}`}
                      className={`rounded-lg p-1.5 transition-colors ${
                        isEnabled
                          ? 'text-slate-400 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/50 dark:hover:text-amber-400'
                          : 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      <Power className="h-4 w-4" />
                    </button>

                    {platformUsers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setUserToDelete(user)}
                        title="Révoquer cet accès"
                        aria-label={`Supprimer ${user.name}`}
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Permissions Matrix */}
        <div className="mt-6 border-t border-slate-100 pt-6 dark:border-slate-800">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Matrice des permissions par rôle
            </h3>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                  <th className="px-4 py-2.5">Module / Droit</th>
                  <th className="px-3 py-2.5 text-center">Administrateur</th>
                  <th className="px-3 py-2.5 text-center">Manager</th>
                  <th className="px-3 py-2.5 text-center">Employé</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {PERMISSION_MATRIX.map((row) => (
                  <tr key={row.label} className="bg-white dark:bg-slate-900">
                    <td className="px-4 py-2.5 font-medium text-slate-700 dark:text-slate-200">
                      {row.label}
                    </td>
                    {(['admin', 'manager', 'employe'] as const).map((r) => (
                      <td key={r} className="px-3 py-2.5 text-center">
                        {row[r] ? (
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                            <Lock className="h-3 w-3" />
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Alertes & Notifications */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-5 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Notifications & Alertes intelligentes
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {unreadNotificationCount} non lue{unreadNotificationCount > 1 ? 's' : ''}
              {criticalNotificationCount > 0
                ? ` (${criticalNotificationCount} urgente${criticalNotificationCount > 1 ? 's' : ''})`
                : ''}{' '}
              · Anticipation des échéances : {notificationSettings.leadDays} jour
              {notificationSettings.leadDays > 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setNotifDrawerTab('settings')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Configurer</span>
          </button>
          <button
            type="button"
            onClick={() => setNotifDrawerTab('alerts')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Voir les alertes</span>
          </button>
        </div>
      </div>

      {/* Import / Export Excel, CSV & PDF */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-5 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Import & Export Excel, CSV et PDF
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Importez vos fichiers Excel/CSV ou exportez vos données en classeur .xlsx multi-onglets, CSV ou rapport PDF.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExchangeTab('import')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Importer Excel / CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setExchangeTab('export')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exporter (.xlsx / PDF)</span>
          </button>
        </div>
      </div>

      {/* Restore Demo Data */}
      <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Données locales
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Les modifications sont enregistrées automatiquement dans votre navigateur.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Réinitialiser les données</span>
        </button>
      </div>

      <ConfirmModal
        open={Boolean(userToDelete)}
        title="Révoquer cet accès ?"
        description={
          userToDelete
            ? `${userToDelete.name} (${userToDelete.email}) n'aura plus accès à l'espace Expert Digital.`
            : ''
        }
        confirmLabel="Révoquer"
        cancelLabel={t.cancel}
        onCancel={() => setUserToDelete(null)}
        onConfirm={() => {
          if (userToDelete) deletePlatformUser(userToDelete.id);
          setUserToDelete(null);
        }}
      />

      <ConfirmModal
        open={confirmReset}
        title="Réinitialiser toutes les données ?"
        description="Cette action restaure les clients, collaborateurs, packs et paramètres initiaux de démonstration."
        confirmLabel="Réinitialiser"
        cancelLabel={t.cancel}
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetAllData();
          setConfirmReset(false);
        }}
      />
      <DataExchangeModal
        open={exchangeTab !== null}
        initialTab={exchangeTab ?? 'export'}
        initialExportEntity="all"
        initialImportEntity="clients"
        onClose={() => setExchangeTab(null)}
      />
      {/* Edit User Modal */}
      <AnimatePresence>
        {editingUser && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Modifier l'utilisateur"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingUser(null)}
              className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            />
            <motion.form
              onSubmit={handleSaveEditUser}
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Fermer"
                className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>

              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Modifier l’utilisateur
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Mettez à jour l’identité, la fonction et le rôle d’accès.
              </p>

              <div className="mt-4 space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Nom complet
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Email professionnel
                  </label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Fonction
                  </label>
                  <input
                    type="text"
                    value={editForm.jobTitle}
                    onChange={(e) => setEditForm((f) => ({ ...f, jobTitle: e.target.value }))}
                    placeholder="Ex. Chef de projet digital"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Rôle
                  </label>
                  <select
                    value={editForm.role}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, role: e.target.value as PlatformUserRole }))
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="admin">Administrateur</option>
                    <option value="manager">Manager</option>
                    <option value="employe">Employé</option>
                  </select>
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{t.save}</span>
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      <NotificationCenterDrawer
        open={notifDrawerTab !== null}
        initialTab={notifDrawerTab ?? 'alerts'}
        onClose={() => setNotifDrawerTab(null)}
      />
    </div>
  );
}
