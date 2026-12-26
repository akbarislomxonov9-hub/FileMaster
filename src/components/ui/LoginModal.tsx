import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useAuth } from '../../features/auth/AuthContext';
import { useLanguage } from '../../features/language/LanguageContext';
import { useNavigation } from '../../features/navigation/NavigationContext';
import { useNotifications } from '../../features/notifications/NotificationContext';

export function LoginModal() {
  const { loginModalOpen, setLoginModalOpen, login, register } = useAuth();
  const { language } = useLanguage();
  const { navigate } = useNavigation();
  const { notify } = useNotifications();
  const tr = (uz: string, ru: string, en: string) =>
    language === 'uz' ? uz : language === 'ru' ? ru : en;

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result =
        mode === 'login'
          ? await login({ email, password })
          : await register({ email, username, password, language });
      if (!result.ok) {
        setError(result.error || 'Authentication failed');
        return;
      }
      notify({
        type: 'success',
        title:
          mode === 'login'
            ? tr('Tizimga kirdingiz', 'Вы вошли в аккаунт', 'Signed in')
            : tr('Akkaunt yaratildi', 'Аккаунт создан', 'Account created'),
      });
      setPassword('');
      navigate('dashboard');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={loginModalOpen}
      onClose={() => setLoginModalOpen(false)}
      title={
        mode === 'login'
          ? tr('FileMaster akkauntiga kirish', 'Вход в FileMaster', 'Sign in to FileMaster')
          : tr('Bepul akkaunt yaratish', 'Создать аккаунт', 'Create free account')
      }
      description={tr(
        'Veb-sayt va Telegram bot yagona tarix va sozlamalar bilan ishlaydi.',
        'Сайт и Telegram-бот используют единую историю и настройки.',
        'Website and Telegram share one account and conversion history.'
      )}
      size="sm"
    >
      <div className="mb-4 flex gap-1.5 rounded-[10px] bg-[var(--bg-secondary)] p-1">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError(null);
          }}
          className={`flex-1 h-8 rounded-[8px] text-xs font-medium cursor-pointer ${
            mode === 'login'
              ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {tr('Kirish', 'Вход', 'Sign In')}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError(null);
          }}
          className={`flex-1 h-8 rounded-[8px] text-xs font-medium cursor-pointer ${
            mode === 'register'
              ? 'bg-[var(--bg-card)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {tr('Ro‘yxatdan o‘tish', 'Регистрация', 'Register')}
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        {mode === 'register' && (
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {tr('Ism / Username', 'Имя', 'Username')}
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full h-10 rounded-[10px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full h-10 rounded-[10px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
            {tr('Parol (kamida 8 belgi)', 'Пароль (мин. 8 символов)', 'Password (min 8 chars)')}
          </label>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-10 rounded-[10px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        {error && (
          <p className="text-xs text-[var(--status-error)] rounded-[9px] bg-[var(--status-error)]/10 px-3 py-2">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setLoginModalOpen(false)}>
            {tr('Bekor qilish', 'Отмена', 'Cancel')}
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={busy}>
            {mode === 'login'
              ? tr('Kirish', 'Войти', 'Sign In')
              : tr('Yaratish', 'Создать', 'Create Account')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
