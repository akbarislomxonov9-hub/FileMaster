import {
  Activity,
  FileStack,
  Lock,
  RefreshCw,
  ScrollText,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { useAdmin } from '../features/admin/AdminContext';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';
import { useNotifications } from '../features/notifications/NotificationContext';
import { formatBytes } from '../utils/formatters';

type AdminTab = 'overview' | 'users' | 'conversions' | 'monitoring' | 'settings' | 'logs';

interface AdminOverview {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  totalConversions: number;
  successfulConversions: number;
  failedConversions: number;
  pendingConversions: number;
  todayActivity: number;
  telegramLinkedAccounts: number;
  activeTempFiles: number;
  activeSessions: number;
}

interface AdminUserRow {
  id: string;
  email: string;
  username: string;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  status: 'active' | 'suspended';
  conversionCount: number;
  createdAt: string;
  telegram: { telegramUserId: string; telegramUsername?: string } | null;
}

interface AdminConversionRow {
  id: string;
  jobId: string;
  userEmail: string;
  originalFilename: string;
  inputFormat: string;
  outputFormat: string;
  inputSize: number;
  outputSize?: number;
  status: string;
  source: string;
  progress: number;
  errorMessage?: string;
  createdAt: string;
}

interface AdminMonitoring {
  backendStatus: string;
  uptimeSeconds: number;
  nodeVersion: string;
  memoryRssMb: number;
  database: { status: string; persistent: boolean };
  ffmpeg: { available: boolean };
  telegram: { configured: boolean; enabled: boolean };
  queue: { activeJobs: number; queuedJobs: number; tempFilesInMemory: number };
  storage: { status: string; maxUploadMb: number };
  recentErrors: Array<{ at: string; route: string; message: string }>;
}

interface AdminSettings {
  maxUploadMb: number;
  fileRetentionMinutes: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  notificationsEnabled: boolean;
  allowRegistrations: boolean;
  telegramBotEnabled: boolean;
  siteName: string;
  siteAnnouncement: string;
  supportedFormats: string[];
}

interface AdminLogRow {
  id: string;
  adminId: string;
  action: string;
  targetUserId?: string;
  details: string;
  createdAt: string;
}

export default function AdminPanel() {
  const { adminToken, adminRole, setPasscodeModalOpen, adminFetch, lockAdmin } = useAdmin();
  const { navigate } = useNavigation();
  const { notify } = useNotifications();
  const { language } = useLanguage();
  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [conversions, setConversions] = useState<AdminConversionRow[]>([]);
  const [convSearch, setConvSearch] = useState('');
  const [convStatusFilter, setConvStatusFilter] = useState('all');
  const [monitoring, setMonitoring] = useState<AdminMonitoring | null>(null);
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [formatsText, setFormatsText] = useState('');
  const [passcodeMode, setPasscodeMode] = useState<'env' | 'claimed' | 'unset'>('env');
  const [newPasscode, setNewPasscode] = useState('');
  const [logs, setLogs] = useState<AdminLogRow[]>([]);

  const loadTabData = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      if (tab === 'overview') {
        const res = await adminFetch('/api/admin/overview');
        if (res.ok) setOverview(await res.json());
      } else if (tab === 'users') {
        const params = new URLSearchParams({ q: userSearch, status: userStatusFilter });
        const res = await adminFetch(`/api/admin/users?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as { items: AdminUserRow[] };
          setUsers(data.items);
        }
      } else if (tab === 'conversions') {
        const params = new URLSearchParams({ q: convSearch, status: convStatusFilter });
        const res = await adminFetch(`/api/admin/conversions?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as { items: AdminConversionRow[] };
          setConversions(data.items);
        }
      } else if (tab === 'monitoring') {
        const res = await adminFetch('/api/admin/monitoring');
        if (res.ok) setMonitoring(await res.json());
      } else if (tab === 'settings') {
        const res = await adminFetch('/api/admin/settings');
        if (res.ok) {
          const data = (await res.json()) as {
            settings: AdminSettings;
            passcodeMode: 'env' | 'claimed' | 'unset';
          };
          setSettings(data.settings);
          setFormatsText(data.settings.supportedFormats.join(', '));
          setPasscodeMode(data.passcodeMode);
        }
      } else if (tab === 'logs') {
        const res = await adminFetch('/api/admin/logs');
        if (res.ok) {
          const data = (await res.json()) as { items: AdminLogRow[] };
          setLogs(data.items);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, adminFetch, tab, userSearch, userStatusFilter, convSearch, convStatusFilter]);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  if (!adminToken) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
          <Lock className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            {tr('Admin panel yopiq', 'Панель администратора закрыта', 'Admin Panel Locked')}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {tr(
              'Login kerak emas — kirish uchun Ctrl + Shift + A bosing va admin kodini kiriting.',
              'Нажмите Ctrl + Shift + A и введите код администратора.',
              'Press Ctrl + Shift + A and enter your admin passcode to continue.'
            )}
          </p>
        </div>
        <Button variant="primary" onClick={() => setPasscodeModalOpen(true)} leftIcon={<Shield className="h-4 w-4" />}>
          {tr('Kod kiritish', 'Ввести код', 'Enter Passcode')}
        </Button>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof Users }> = [
    { id: 'overview', label: tr('Umumiy', 'Обзор', 'Overview'), icon: Shield },
    { id: 'users', label: tr('Foydalanuvchilar', 'Пользователи', 'Users'), icon: Users },
    { id: 'conversions', label: tr('Konversiyalar', 'Конверсии', 'Conversions'), icon: FileStack },
    { id: 'monitoring', label: tr('Monitoring', 'Мониторинг', 'Monitoring'), icon: Activity },
    { id: 'settings', label: tr('Sozlamalar', 'Настройки', 'Settings'), icon: Settings },
    { id: 'logs', label: tr('Audit jurnali', 'Журнал аудита', 'Audit Logs'), icon: ScrollText },
  ];

  const handleToggleUserStatus = async (u: AdminUserRow) => {
    const nextStatus = u.status === 'active' ? 'suspended' : 'active';
    const res = await adminFetch(`/api/admin/users/${u.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      notify({
        type: 'success',
        title: u.email,
        message: nextStatus === 'suspended' ? 'Suspended' : 'Restored',
      });
      void loadTabData();
    }
  };

  const handleChangeRole = async (u: AdminUserRow, role: AdminUserRow['role']) => {
    const res = await adminFetch(`/api/admin/users/${u.id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      notify({ type: 'success', title: u.email, message: `Role: ${role}` });
      void loadTabData();
    } else {
      const err = (await res.json()) as { error?: string };
      notify({ type: 'error', title: 'Error', message: err.error || 'Failed' });
    }
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    const res = await adminFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        ...settings,
        supportedFormats: formatsText
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
      }),
    });
    if (res.ok) {
      notify({
        type: 'success',
        title: tr('Sozlamalar saqlandi', 'Настройки сохранены', 'Settings saved'),
      });
      void loadTabData();
    } else {
      notify({ type: 'error', title: 'Error', message: 'Failed to save settings' });
    }
  };

  const handleRotatePasscode = async () => {
    if (newPasscode.trim().length < 6) return;
    const res = await adminFetch('/api/admin/change-passcode', {
      method: 'POST',
      body: JSON.stringify({ newCode: newPasscode.trim() }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (res.ok && data.ok) {
      setNewPasscode('');
      notify({
        type: 'success',
        title: tr('Admin kodi yangilandi', 'Код обновлён', 'Passcode updated'),
      });
    } else {
      notify({ type: 'error', title: 'Error', message: data.error || 'Failed' });
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
              {tr('Admin boshqaruv paneli', 'Панель администратора', 'Admin Control Panel')}
            </h1>
            <span className="font-mono-tabular text-[11px] font-semibold rounded-[8px] px-2.5 py-1 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
              {adminRole || 'SUPER_ADMIN'}
            </span>
          </div>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {tr(
              'Foydalanuvchilar, konversiyalar, Telegram ulanishlar va to‘liq sayt sozlamalari (real ma’lumotlar).',
              'Пользователи, конверсии, Telegram-привязки и все настройки сайта (реальные данные).',
              'Real users, conversions, Telegram links, monitoring, and full platform settings.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" loading={loading} leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void loadTabData()}>
            {tr('Yangilash', 'Обновить', 'Refresh')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Lock className="h-3.5 w-3.5" />}
            onClick={async () => {
              await lockAdmin();
              navigate('home');
            }}
          >
            {tr('Yopish', 'Выйти', 'Lock')}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`h-9 px-3.5 rounded-[10px] inline-flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'overview' && overview && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: tr('Jami foydalanuvchilar', 'Всего пользователей', 'Total Users'), value: overview.totalUsers },
            { label: tr('Faol foydalanuvchilar', 'Активные', 'Active Users'), value: overview.activeUsers },
            { label: tr('Jami konversiyalar', 'Всего конверсий', 'Total Conversions'), value: overview.totalConversions },
            { label: tr('Muvaffaqiyatli', 'Успешные', 'Completed'), value: overview.successfulConversions },
            { label: tr('Xatolar', 'Ошибки', 'Failed'), value: overview.failedConversions },
            { label: tr('Jarayonda', 'В очереди', 'Pending'), value: overview.pendingConversions },
            { label: tr('Bugungi faollik', 'Сегодня', "Today's Activity"), value: overview.todayActivity },
            { label: tr('Telegram ulanganlar', 'Telegram привязки', 'Telegram Linked'), value: overview.telegramLinkedAccounts },
          ].map((stat) => (
            <div key={stat.label} className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5">
              <p className="text-xs text-[var(--text-secondary)]">{stat.label}</p>
              <p className="mt-2 font-display text-3xl font-semibold font-mono-tabular text-[var(--text-primary)]">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 p-4 border-b border-[var(--border-subtle)]">
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={tr('Email yoki username qidirish…', 'Поиск по email…', 'Search email or username…')}
              className="h-9 flex-1 min-w-[200px] rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />
            <select
              value={userStatusFilter}
              onChange={(e) => setUserStatusFilter(e.target.value)}
              className="h-9 rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              <option value="all">{tr('Barchasi', 'Все', 'All Statuses')}</option>
              <option value="active">{tr('Faol', 'Активные', 'Active')}</option>
              <option value="suspended">{tr('Bloklangan', 'Заблокированные', 'Suspended')}</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3">{tr('Foydalanuvchi', 'Пользователь', 'User')}</th>
                  <th className="px-3 py-3">{tr('Roli', 'Роль', 'Role')}</th>
                  <th className="px-3 py-3">Telegram</th>
                  <th className="px-3 py-3">{tr('Konversiya', 'Конверсии', 'Jobs')}</th>
                  <th className="px-3 py-3">{tr('Holat', 'Статус', 'Status')}</th>
                  <th className="px-4 py-3 text-right">{tr('Amal', 'Действие', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[var(--text-muted)]">
                      {tr('Hozircha ro‘yxatdan o‘tgan foydalanuvchilar yo‘q.', 'Пользователей пока нет.', 'No registered users yet.')}
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--text-primary)]">{u.username}</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">{u.email}</div>
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={u.role}
                          onChange={(e) => void handleChangeRole(u, e.target.value as AdminUserRow['role'])}
                          className="h-8 rounded-[7px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2 text-[11px] font-mono-tabular"
                        >
                          <option value="USER">USER</option>
                          <option value="ADMIN">ADMIN</option>
                          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        </select>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular text-[var(--text-secondary)]">
                        {u.telegram ? (u.telegram.telegramUsername ? `@${u.telegram.telegramUsername}` : u.telegram.telegramUserId) : '—'}
                      </td>
                      <td className="px-3 py-3 font-mono-tabular">{u.conversionCount}</td>
                      <td className="px-3 py-3">
                        <span className={u.status === 'active' ? 'text-[var(--status-success)]' : 'text-[var(--status-error)]'}>
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="secondary" size="sm" onClick={() => void handleToggleUserStatus(u)}>
                          {u.status === 'active' ? tr('Bloklash', 'Бан', 'Suspend') : tr('Tiklash', 'Вернуть', 'Restore')}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'conversions' && (
        <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 p-4 border-b border-[var(--border-subtle)]">
            <input
              type="text"
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              placeholder={tr('Job ID yoki fayl nomi…', 'Поиск по Job ID…', 'Search job ID or file…')}
              className="h-9 flex-1 min-w-[200px] rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
            />
            <select
              value={convStatusFilter}
              onChange={(e) => setConvStatusFilter(e.target.value)}
              className="h-9 rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              <option value="all">{tr('Barchasi', 'Все', 'All')}</option>
              <option value="completed">completed</option>
              <option value="processing">processing</option>
              <option value="failed">failed</option>
              <option value="cancelled">cancelled</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3">File / Job ID</th>
                  <th className="px-3 py-3">{tr('Yo‘nalish', 'Формат', 'Route')}</th>
                  <th className="px-3 py-3">{tr('Manba', 'Источник', 'Source')}</th>
                  <th className="px-3 py-3">{tr('Hajmi', 'Размер', 'Size')}</th>
                  <th className="px-3 py-3">{tr('Holat', 'Статус', 'Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {conversions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-[var(--text-muted)]">
                      {tr('Server konversiyalari hali yo‘q.', 'Серверных конверсий пока нет.', 'No server conversion jobs recorded yet.')}
                    </td>
                  </tr>
                ) : (
                  conversions.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--text-primary)]">{c.originalFilename}</div>
                        <div className="text-[11px] font-mono-tabular text-[var(--text-muted)]">{c.jobId.slice(0, 12)}… · {c.userEmail}</div>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular">{c.inputFormat} → {c.outputFormat}</td>
                      <td className="px-3 py-3 uppercase text-[11px]">{c.source}</td>
                      <td className="px-3 py-3 font-mono-tabular">{formatBytes(c.inputSize)}</td>
                      <td className="px-3 py-3">
                        <span className={c.status === 'completed' ? 'text-[var(--status-success)]' : c.status === 'failed' ? 'text-[var(--status-error)]' : 'text-[var(--accent-secondary)]'}>
                          {c.status} ({c.progress}%)
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'monitoring' && monitoring && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-2.5 text-xs">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">{tr('Tizim holati', 'Состояние системы', 'Service Health')}</h2>
            {[
              ['Backend', monitoring.backendStatus],
              ['Database', `${monitoring.database.status} (${monitoring.database.persistent ? 'disk' : 'ephemeral'})`],
              ['FFmpeg Engine', monitoring.ffmpeg.available ? 'ready' : 'unavailable'],
              ['Telegram Bot', monitoring.telegram.configured ? 'configured' : 'not configured'],
              ['Memory RSS', `${monitoring.memoryRssMb} MB`],
              ['Uptime', `${monitoring.uptimeSeconds}s`],
              ['Active Queue', `${monitoring.queue.activeJobs} active / ${monitoring.queue.queuedJobs} queued`],
              ['Temp Files', String(monitoring.queue.tempFilesInMemory)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-[var(--border-subtle)]/60 pb-2 last:border-0">
                <span className="text-[var(--text-secondary)]">{k}</span>
                <span className="font-mono-tabular text-[var(--text-primary)]">{v}</span>
              </div>
            ))}
          </div>

          <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-2.5 text-xs">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">{tr('So‘nggi xatolar', 'Последние ошибки', 'Recent Errors')}</h2>
            {monitoring.recentErrors.length === 0 ? (
              <p className="text-[var(--text-muted)] py-6 text-center">{tr('Xatolar qayd etilmagan.', 'Ошибок нет.', 'No recent errors logged.')}</p>
            ) : (
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {monitoring.recentErrors.map((err, i) => (
                  <div key={i} className="rounded-[9px] bg-[var(--bg-secondary)] p-2.5">
                    <div className="font-mono-tabular text-[11px] text-[var(--status-error)]">{err.route}</div>
                    <div className="text-[var(--text-primary)] mt-0.5">{err.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'settings' && settings && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4 text-xs">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {tr('Sayt sozlamalari', 'Настройки платформы', 'Platform Settings')}
            </h2>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">{tr('Sayt nomi', 'Название сайта', 'Site Name')}</label>
              <input
                type="text"
                value={settings.siteName}
                onChange={(e) => setSettings({ ...settings, siteName: e.target.value })}
                className="h-9 w-full rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs"
              />
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">{tr('Umumiy e’lon (banner)', 'Объявление', 'Site Announcement')}</label>
              <input
                type="text"
                value={settings.siteAnnouncement}
                onChange={(e) => setSettings({ ...settings, siteAnnouncement: e.target.value })}
                className="h-9 w-full rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[var(--text-secondary)] mb-1">{tr('Max yuklash (MB)', 'Макс. файл (МБ)', 'Max Upload (MB)')}</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={settings.maxUploadMb}
                  onChange={(e) => setSettings({ ...settings, maxUploadMb: Number(e.target.value) || 100 })}
                  className="h-9 w-full rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)] mb-1">{tr('Saqlash muddati (daq)', 'Хранение (мин)', 'Retention (min)')}</label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={settings.fileRetentionMinutes}
                  onChange={(e) => setSettings({ ...settings, fileRetentionMinutes: Number(e.target.value) || 15 })}
                  className="h-9 w-full rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">{tr('Formatlar', 'Форматы', 'Supported Formats')}</label>
              <textarea
                rows={3}
                value={formatsText}
                onChange={(e) => setFormatsText(e.target.value)}
                className="w-full rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] p-2.5 text-xs font-mono-tabular"
              />
            </div>

            {[
              { key: 'maintenanceMode' as const, label: tr('Texnik ishlar rejimi', 'Режим обслуживания', 'Maintenance Mode') },
              { key: 'allowRegistrations' as const, label: tr('Ro‘yxatdan o‘tish ochiq', 'Регистрация разрешена', 'Allow Registrations') },
              { key: 'notificationsEnabled' as const, label: tr('Bildirishnomalar yoqilgan', 'Уведомления включены', 'Notifications Enabled') },
              { key: 'telegramBotEnabled' as const, label: tr('Telegram bot faol', 'Telegram-бот активен', 'Telegram Bot Enabled') },
            ].map((toggle) => (
              <label key={toggle.key} className="flex items-center justify-between cursor-pointer">
                <span className="text-[var(--text-primary)]">{toggle.label}</span>
                <input
                  type="checkbox"
                  checked={settings[toggle.key]}
                  onChange={(e) => setSettings({ ...settings, [toggle.key]: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
            ))}

            <Button variant="primary" onClick={() => void handleSaveSettings()}>
              {tr('Sozlamalarni saqlash', 'Сохранить настройки', 'Save Settings')}
            </Button>
          </div>

          <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4 text-xs h-fit">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {tr('Admin kirish kodi', 'Код доступа администратора', 'Admin Passcode')}
            </h2>
            <p className="text-[var(--text-secondary)]">
              {passcodeMode === 'env'
                ? tr(
                    'Kod server environment variable (ADMIN_PASSCODE) orqali boshqariladi.',
                    'Код управляется переменной окружения ADMIN_PASSCODE.',
                    'Passcode is managed by the server ADMIN_PASSCODE environment variable.'
                  )
                : tr(
                    'Bu yerdan admin panel kirish kodini yangilashingiz mumkin.',
                    'Здесь можно обновить код входа в админ-панель.',
                    'Rotate the hashed server-side passcode used by Ctrl + Shift + A.'
                  )}
            </p>
            {passcodeMode !== 'env' && (
              <div className="flex gap-2">
                <input
                  type="password"
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  placeholder={tr('Yangi kod (min 6)', 'Новый код', 'New passcode')}
                  className="h-9 flex-1 rounded-[9px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-xs"
                />
                <Button variant="secondary" size="sm" onClick={() => void handleRotatePasscode()}>
                  {tr('Yangilash', 'Обновить', 'Update')}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3">{tr('Vaqt', 'Время', 'Time')}</th>
                  <th className="px-3 py-3">{tr('Harakat', 'Действие', 'Action')}</th>
                  <th className="px-4 py-3">{tr('Tafsilotlar', 'Детали', 'Details')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-10 text-center text-[var(--text-muted)]">
                      {tr('Hozircha jurnal yozuvlari yo‘q.', 'Записей аудита пока нет.', 'No audit logs yet.')}
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-3 font-mono-tabular text-[var(--accent-secondary)]">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-primary)]">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
