import { Check } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { useLanguage } from '../features/language/LanguageContext';

export default function Pricing() {
  const { t, get } = useLanguage();
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  const plans = get<
    Array<{ id: string; name: string; price: string; audience: string; features: string[] }>
  >('pricing.plans');

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
      <div className="mx-auto max-w-2xl text-center mb-12">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
          {t('pricing.title')}
        </h1>
        <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)]">
          {t('pricing.subtitle')}
        </p>
      </div>

      <div
        className={
          plans.length === 1
            ? 'mx-auto max-w-xl'
            : 'grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch'
        }
      >
        {plans.map((plan) => {
          return (
            <Card
              key={plan.id}
              padding="lg"
              className="flex flex-col border-[var(--accent-primary)]/45 shadow-[var(--shadow-hover)]"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                  {plan.name}
                </h2>
                <span className="text-xs font-medium text-[var(--status-success)]">
                  {t('pricing.recommended')}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{plan.audience}</p>

              <div className="mt-6 pb-6 border-b border-[var(--border-subtle)] flex items-baseline gap-1.5">
                <span className="font-display text-4xl font-bold text-[var(--text-primary)] tabular-nums">
                  {plan.price}
                </span>
                <span className="text-sm text-[var(--text-muted)]">{t('pricing.perMonth')}</span>
              </div>

              <ul className="mt-6 flex-1 space-y-3 text-sm text-[var(--text-secondary)]">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-[var(--status-success)] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <Button
                variant="primary"
                className="mt-8 w-full"
                onClick={() => setSelectedPlan(plan.name)}
              >
                {t('pricing.selectPlan')}
              </Button>
            </Card>
          );
        })}
      </div>

      <p className="mt-8 text-center text-xs text-[var(--text-muted)]">
        {t('pricing.billingNotice')}
      </p>

      <Modal
        open={Boolean(selectedPlan)}
        onClose={() => setSelectedPlan(null)}
        title={`${t('pricing.modalTitle')}${selectedPlan ? ` — ${selectedPlan}` : ''}`}
        size="sm"
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('pricing.modalBody')}
        </p>
        <div className="mt-6 flex justify-end">
          <Button variant="primary" onClick={() => setSelectedPlan(null)}>
            {t('common.close')}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
