import { KeyRound, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAdmin } from '../../features/admin/AdminContext';
import { useLanguage } from '../../features/language/LanguageContext';
import { useNavigation } from '../../features/navigation/NavigationContext';
import { Button } from './Button';
import { Modal } from './Modal';

export function AdminPasscodeModal() {
  const { passcodeModalOpen, setPasscodeModalOpen, setAdminSession } = useAdmin();
  const { navigate } = useNavigation();
  const { language } = useLanguage();
  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [mode, setMode] = useState<'loading' | 'env' | 'claimed' | 'unset'>('loading');
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!passcodeModalOpen) return;
    setCode('');
    setConfirmCode('');
    setError(null);
    setMode('loading');
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data: { mode?: 'env' | 'claimed' | 'unset' }) => {
        setMode(data.mode || 'env');
      })
      .catch(() => setMode('env'));
  }, [passcodeModalOpen]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = code.trim();
    if (!trimmed) return;

    if (mode === 'unset') {
      if (trimmed.length < 6) {
        setError(
          tr(
            'Kod kamida 6 ta belgidan iborat bo‘lishi kerak.',
            'Код должен содержать минимум 6 символов.',
            'Passcode must be at least 6 characters.'
          )
        );
        return;
      }
      if (trimmed !== confirmCode.trim()) {
        setError(tr('Kodlar mos kelmadi.', 'Коды не совпадают.', 'Passcodes do not match.'));
        return;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/admin/setup-passcode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: trimmed }),
        });
        const data = (await res.json()) as { token?: string; role?: string; error?: string };
        if (!res.ok || !data.token) {
          setError(data.error || 'Setup failed');
          return;
        }
        setAdminSession(data.token, data.role || 'SUPER_ADMIN');
        setPasscodeModalOpen(false);
        navigate('admin');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/admin/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      });
      const data = (await res.json()) as {
        token?: string;
        role?: string;
        error?: string;
        needsSetup?: boolean;
      };
      if (data.needsSetup) {
        setMode('unset');
        setError(null);
        return;
      }
      if (!res.ok || !data.token) {
        setError(
          tr('Admin kodi noto‘g‘ri.', 'Неверный код администратора.', 'Incorrect admin passcode.')
        );
        return;
      }
      setAdminSession(data.token, data.role || 'SUPER_ADMIN');
      setPasscodeModalOpen(false);
      navigate('admin');
    } catch {
      setError(tr('Server bilan bog‘lanib bo‘lmadi.', 'Сервер недоступен.', 'Could not reach server.'));
    } finally {
      setBusy(false);
    }
  };

  const isSetup = mode === 'unset';

  return (
    <Modal
      open={passcodeModalOpen}
      onClose={() => setPasscodeModalOpen(false)}
      title={
        isSetup
          ? tr('Admin kodini o‘rnatish', 'Настройка кода админа', 'Set Initial Admin Code')
          : tr('Admin panel kodi', 'Код панели администратора', 'Admin Access Code')
      }
      description={
        isSetup
          ? tr(
              'Birinchi kirish: serverda saqlanadigan admin kodini belgilang (login shart emas).',
              'Первый запуск: задайте защищённый код администратора.',
              'First-time setup: choose a passcode hashed on the server. No login needed.'
            )
          : tr(
              'Login kerak emas — faqat admin kodini kiriting.',
              'Логин не требуется — введите только код администратора.',
              'No login required — enter only your admin passcode.'
            )
      }
      size="sm"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            {isSetup ? <ShieldCheck className="h-3.5 w-3.5" /> : <KeyRound className="h-3.5 w-3.5" />}
            {tr('Admin kodi', 'Код', 'Passcode')}
          </label>
          <input
            type="password"
            autoFocus
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="••••••••••"
            className="w-full h-11 rounded-[12px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        {isSetup && (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              {tr('Kodni tasdiqlang', 'Подтвердите код', 'Confirm Passcode')}
            </label>
            <input
              type="password"
              required
              value={confirmCode}
              onChange={(e) => setConfirmCode(e.target.value)}
              placeholder="••••••••••"
              className="w-full h-11 rounded-[12px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        )}

        {error && (
          <p className="text-xs text-[var(--status-error)] rounded-[9px] bg-[var(--status-error)]/10 px-3 py-2">
            {error}
          </p>
        )}

        <div className="pt-1 flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
            Ctrl + Shift + A
          </span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setPasscodeModalOpen(false)}>
              {tr('Bekor qilish', 'Отмена', 'Cancel')}
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={busy || mode === 'loading'}>
              {isSetup
                ? tr('Saqlash va kirish', 'Сохранить и войти', 'Set & Enter')
                : tr('Kirish', 'Войти', 'Unlock')}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
