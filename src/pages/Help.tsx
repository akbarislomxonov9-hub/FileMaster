import { useState } from 'react';
import { Card } from '../components/ui/Card';
import { StateView, type StateKind } from '../components/ui/StateView';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';

const PREVIEW_STATES: Array<{ key: string; kind: StateKind; titleKey: string; descKey: string }> = [
  { key: 'empty', kind: 'empty', titleKey: 'errors.emptyTitle', descKey: 'errors.emptyDesc' },
  {
    key: 'noResults',
    kind: 'no-results',
    titleKey: 'errors.noSearchTitle',
    descKey: 'errors.noSearchDesc',
  },
  {
    key: 'network',
    kind: 'network-error',
    titleKey: 'errors.networkTitle',
    descKey: 'errors.networkDesc',
  },
  {
    key: 'server',
    kind: 'server-error',
    titleKey: 'errors.serverTitle',
    descKey: 'errors.serverDesc',
  },
  {
    key: 'unsupported',
    kind: 'unsupported-file',
    titleKey: 'errors.unsupportedTitle',
    descKey: 'errors.unsupportedDesc',
  },
  {
    key: 'uploadFailed',
    kind: 'upload-failed',
    titleKey: 'errors.uploadFailedTitle',
    descKey: 'errors.uploadFailedDesc',
  },
  {
    key: 'sessionExpired',
    kind: 'session-expired',
    titleKey: 'errors.sessionExpiredTitle',
    descKey: 'errors.sessionExpiredDesc',
  },
];

export default function Help() {
  const { t } = useLanguage();
  const { navigate } = useNavigation();
  const [selectedState, setSelectedState] = useState(PREVIEW_STATES[0].key);

  const current = PREVIEW_STATES.find((s) => s.key === selectedState) || PREVIEW_STATES[0];

  return (
    <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
          {t('pages.help.title')}
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)]">
          {t('pages.help.subtitle')}
        </p>
      </div>

      <Card padding="md" className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
          {t('pages.help.errorShowcaseTitle')}
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          {t('pages.help.errorShowcaseDesc')}
        </p>

        <div className="flex flex-wrap gap-2">
          {PREVIEW_STATES.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSelectedState(item.key)}
              className={`h-9 rounded-[10px] px-3.5 text-xs font-medium cursor-pointer transition-colors border ${
                selectedState === item.key
                  ? 'bg-[var(--accent-primary)] text-white border-transparent'
                  : 'bg-[var(--bg-secondary)]/60 text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t(`pages.help.states.${item.key}`)}
            </button>
          ))}
        </div>
      </Card>

      <StateView
        kind={current.kind}
        title={t(current.titleKey)}
        description={t(current.descKey)}
        actionLabel={t('common.backHome')}
        onAction={() => navigate('home')}
      />
    </div>
  );
}
