import { useState, type FormEvent } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useLanguage } from '../features/language/LanguageContext';
import { useNotifications } from '../features/notifications/NotificationContext';

export function LegalPage({ kind }: { kind: 'privacy' | 'terms' | 'contact' }) {
  const { t } = useLanguage();
  const { notify } = useNotifications();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    notify({ type: 'info', title: t('pages.legal.contactSent') });
    setName('');
    setEmail('');
    setMessage('');
  };

  if (kind === 'contact') {
    return (
      <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {t('pages.legal.contactTitle')}
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)]">
            {t('pages.legal.contactBody')}
          </p>
        </div>

        <Card padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t('pages.legal.contactName')}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-11 w-full rounded-[12px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t('pages.legal.contactEmail')}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-[12px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t('pages.legal.contactMessage')}
              </label>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-[12px] bg-[var(--bg-secondary)] border border-[var(--border-subtle)] p-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none resize-none"
              />
            </div>
            <Button type="submit" variant="primary" className="w-full sm:w-auto">
              {t('pages.legal.contactSend')}
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  const titleKey = kind === 'privacy' ? 'pages.legal.privacyTitle' : 'pages.legal.termsTitle';
  const bodyKey = kind === 'privacy' ? 'pages.legal.privacyBody' : 'pages.legal.termsBody';

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-5">
      <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
        {t(titleKey)}
      </h1>
      <Card padding="lg">
        <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
          {t(bodyKey)}
        </p>
      </Card>
    </div>
  );
}
