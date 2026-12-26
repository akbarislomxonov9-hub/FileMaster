import { CheckCircle2, Copy, Link2, Monitor, Moon, RotateCcw, Send, Sun, Unlink } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../features/auth/AuthContext';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';
import { useTheme } from '../features/theme/ThemeContext';
import { getApiBaseUrl } from '../services/api/client';
import type { Language, ThemeMode } from '../types';

export default function Settings({ onReplayIntro }: { onReplayIntro?: () => void }) {
  const { t, language, setLanguage } = useLanguage();
  const { mode, setMode, reduceMotion, setReduceMotion } = useTheme();
  const { user, authToken, authFetch, setLoginModalOpen, refreshUser } = useAuth();
  const { notify } = useNotifications();
  const apiUrl = getApiBaseUrl();

  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [linkCode, setLinkCode] = useState<{ code: string; expiresAt: string; botUsername?: string } | null>(null);
  const [tgBusy, setTgBusy] = useState(false);

  const themes: Array<{ code: ThemeMode; label: string; icon: typeof Moon }> = [
    { code: 'dark', label: t('theme.dark'), icon: Moon },
    { code: 'light', label: t('theme.light'), icon: Sun },
    { code: 'system', label: t('theme.system'), icon: Monitor },
  ];

  const langs: Array<{ code: Language; label: string }> = [
    { code: 'uz', label: 'O‘zbekcha' },
    { code: 'ru', label: 'Русский' },
    { code: 'en', label: 'English' },
  ];

  const handleGenerateTelegramCode = async () => {
    setTgBusy(true);
    try {
      const res = await authFetch('/api/telegram/link/code', { method: 'POST' });
      const data = (await res.json()) as { code?: string; expiresAt?: string; botUsername?: string; error?: string };
      if (res.ok && data.code && data.expiresAt) {
        setLinkCode({ code: data.code, expiresAt: data.expiresAt, botUsername: data.botUsername });
        notify({
          type: 'success',
          title: tr('Tasdiqlash kodi yaratildi', 'Код создан', 'Verification code ready'),
          message: tr('Kod 10 daqiqa amal qiladi.', 'Код действует 10 минут.', 'Valid for 10 minutes.'),
        });
      } else {
        notify({ type: 'error', title: 'Error', message: data.error || 'Could not generate code' });
      }
    } finally {
      setTgBusy(false);
    }
  };

  const handleUnlinkTelegram = async () => {
    setTgBusy(true);
    try {
      const res = await authFetch('/api/telegram/unlink', { method: 'POST' });
      if (res.ok) {
        setLinkCode(null);
        await refreshUser();
        notify({
          type: 'info',
          title: tr('Telegram uzildi', 'Telegram отключён', 'Telegram unlinked'),
        });
      }
    } finally {
      setTgBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
          {t('pages.settings.title')}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          {t('pages.settings.subtitle')}
        </p>
      </div>

      {/* Telegram Account Linking */}
      <Card padding="md" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Send className="h-4.5 w-4.5 text-[var(--accent-secondary)]" />
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {tr('Telegram akkauntni ulash', 'Привязка Telegram', 'Telegram Account Link')}
            </h2>
          </div>
          {user?.telegram && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-success)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {user.telegram.telegramUsername ? `@${user.telegram.telegramUsername}` : user.telegram.telegramUserId}
            </span>
          )}
        </div>

        <p className="text-xs text-[var(--text-secondary)]">
          {tr(
            'Veb-sayt va Telegram bot bitta konversiya tarixi va profil bilan ishlashi uchun bir martalik tasdiqlash kodi orqali ulang.',
            'Привяжите Telegram одноразовым кодом, чтобы история конверсий была общей.',
            'Connect your Telegram account with a one-time code to share conversion history across both interfaces.'
          )}
        </p>

        {!authToken || !user ? (
          <Button variant="secondary" size="sm" leftIcon={<Link2 className="h-4 w-4" />} onClick={() => setLoginModalOpen(true)}>
            {tr('Ulanish uchun tizimga kiring', 'Войдите для привязки', 'Sign in to connect Telegram')}
          </Button>
        ) : user.telegram ? (
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-[var(--text-secondary)] font-mono-tabular">
              ID: {user.telegram.telegramUserId}
            </span>
            <Button variant="secondary" size="sm" loading={tgBusy} leftIcon={<Unlink className="h-4 w-4" />} onClick={() => void handleUnlinkTelegram()}>
              {tr('Uzish', 'Отключить', 'Unlink')}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <Button variant="primary" size="sm" loading={tgBusy} leftIcon={<Link2 className="h-4 w-4" />} onClick={() => void handleGenerateTelegramCode()}>
              {tr('Telegram ulash kodini olish', 'Получить код привязки', 'Connect Telegram')}
            </Button>

            {linkCode && (
              <div className="rounded-[12px] border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-lg font-bold tracking-wider text-[var(--text-primary)]">
                    {linkCode.code}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Copy className="h-3.5 w-3.5" />}
                    onClick={async () => {
                      await navigator.clipboard.writeText(linkCode.code);
                      notify({ type: 'success', title: tr('Kod nusxalandi', 'Код скопирован', 'Code copied') });
                    }}
                  >
                    {tr('Nusxa', 'Копия', 'Copy')}
                  </Button>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {tr(
                    `Ushbu bir martalik kodni ${linkCode.botUsername ? '@' + linkCode.botUsername : 'FileMaster Telegram bot'} ga yuboring. Amal qilish muddati: 10 daqiqa.`,
                    `Отправьте этот одноразовый код боту ${linkCode.botUsername ? '@' + linkCode.botUsername : 'FileMaster'}.`,
                    `Send this one-time code to ${linkCode.botUsername ? '@' + linkCode.botUsername : 'the FileMaster Telegram bot'}. Expires in 10 minutes.`
                  )}
                </p>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Theme */}
      <Card padding="md" className="space-y-4">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          {t('pages.settings.appearance')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {themes.map((item) => {
            const Icon = item.icon;
            const active = mode === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  setMode(item.code);
                  notify({ type: 'success', title: t('common.saved') });
                }}
                className={`flex items-center justify-center gap-2 rounded-[12px] border px-4 py-3 text-sm font-medium cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Language */}
      <Card padding="md" className="space-y-4">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          {t('pages.settings.language')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {langs.map((item) => {
            const active = language === item.code;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => setLanguage(item.code)}
                className={`rounded-[12px] border px-4 py-3 text-sm font-medium cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Accessibility / Motion */}
      <Card padding="md" className="space-y-4">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          {t('pages.settings.accessibility')}
        </h2>
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">
              {t('pages.settings.reduceMotion')}
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {t('pages.settings.reduceMotionDesc')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={reduceMotion}
            onClick={() => setReduceMotion(!reduceMotion)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${
              reduceMotion ? 'bg-[var(--accent-primary)]' : 'bg-[var(--bg-secondary)] border border-[var(--border-subtle)]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                reduceMotion ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {onReplayIntro && (
          <div className="pt-3 border-t border-[var(--border-subtle)]">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={onReplayIntro}
            >
              {t('pages.settings.replayIntro')}
            </Button>
          </div>
        )}
      </Card>

      {/* Backend Connection */}
      <Card padding="md" className="space-y-2.5">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          {t('pages.settings.backendSection')}
        </h2>
        <div className="text-xs text-[var(--text-muted)]">{t('pages.settings.backendUrl')}</div>
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 font-mono-tabular text-xs text-[var(--text-primary)]">
          {apiUrl || window.location.origin}
        </div>
      </Card>
    </div>
  );
}
