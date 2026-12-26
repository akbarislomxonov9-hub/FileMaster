import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { Card } from '../components/ui/Card';
import { HERO_MEDIA } from '../config/navigation';
import { useLanguage } from '../features/language/LanguageContext';

export default function About() {
  const { t, get } = useLanguage();
  const [imgFailed, setImgFailed] = useState(false);
  const roadmap = get<string[]>('pages.about.roadmap');

  return (
    <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-12">
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
          {t('pages.about.title')}
        </h1>
        <p className="mt-3 text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
          {t('pages.about.subtitle')}
        </p>
      </div>

      <div className="aspect-[16/9] w-full overflow-hidden rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        {!imgFailed ? (
          <img
            src={HERO_MEDIA.aboutStudio}
            alt="Minimalist engineering studio environment representing FileMaster Pro"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#101522] to-[#151C2B] text-[#9AA5BA]">
            FileMaster Pro
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
          <p>{t('pages.about.body1')}</p>
          <p>{t('pages.about.body2')}</p>
        </div>

        <Card padding="md" className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            {t('pages.about.roadmapTitle')}
          </h2>
          <ul className="space-y-3 text-sm text-[var(--text-secondary)]">
            {roadmap.map((step, idx) => (
              <li key={step} className="flex items-start gap-2.5">
                <CheckCircle2
                  className={`h-4.5 w-4.5 shrink-0 mt-0.5 ${
                    idx === 0 ? 'text-[var(--status-success)]' : 'text-[var(--text-muted)]'
                  }`}
                />
                <span className={idx === 0 ? 'text-[var(--text-primary)] font-medium' : ''}>
                  {step}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
