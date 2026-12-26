import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Layers,
  Laptop,
  LayoutGrid,
  Search,
  ShieldCheck,
  Sliders,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { ToolCard } from '../components/ui/ToolCard';
import { SUPPORTED_FORMAT_GROUPS } from '../config/formats';
import { HERO_MEDIA } from '../config/navigation';
import { QUICK_ACTION_ORDER, TOOL_CATEGORIES, TOOLS_CATALOG } from '../config/tools';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';
import { useDebounce } from '../hooks/useDebounce';
import { useAppReducedMotion } from '../hooks/useReducedMotion';
import type { ToolCategory } from '../types';

const FEATURE_ICONS = [LayoutGrid, Zap, Layers, ShieldCheck, Laptop, Sliders];

export default function Home() {
  const { t, get } = useLanguage();
  const { navigate, recentToolIds } = useNavigation();
  const reduced = useAppReducedMotion();

  const [toolFilter, setToolFilter] = useState<ToolCategory | 'popular' | 'recent'>('all');
  const [toolSearch, setToolSearch] = useState('');
  const debouncedSearch = useDebounce(toolSearch, 140);

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [selectedPlanName, setSelectedPlanName] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const quickActions = useMemo(
    () =>
      QUICK_ACTION_ORDER.map((id) => TOOLS_CATALOG.find((tool) => tool.id === id)).filter(
        (item): item is NonNullable<typeof item> => Boolean(item)
      ),
    []
  );

  const filteredTools = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return TOOLS_CATALOG.filter((tool) => {
      if (toolFilter === 'popular' && !tool.popular) return false;
      if (toolFilter === 'recent' && !recentToolIds.includes(tool.slug)) return false;
      if (
        toolFilter !== 'all' &&
        toolFilter !== 'popular' &&
        toolFilter !== 'recent' &&
        tool.category !== toolFilter
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        t(tool.nameKey),
        t(tool.descriptionKey),
        t(`tools.filters.${tool.category}`),
        ...tool.formats,
        ...tool.searchKeywords,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [toolFilter, debouncedSearch, recentToolIds, t]);

  const features = get<Array<{ title: string; description: string }>>('features.items');
  const steps = get<Array<{ number: string; title: string; description: string }>>(
    'howItWorks.steps'
  );
  const plans = get<
    Array<{ id: string; name: string; price: string; audience: string; features: string[] }>
  >('pricing.plans');
  const faqItems = get<Array<{ q: string; a: string }>>('faq.items');

  return (
    <div className="w-full overflow-x-hidden">
      {/* 1. FILEMASTER PRO HERO */}
      <section className="relative overflow-hidden border-b border-[var(--border-subtle)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_75%_25%,rgba(121,101,255,0.14),transparent_70%),radial-gradient(45%_45%_at_15%_80%,rgba(53,200,255,0.09),transparent_70%)]"
        />
        <div className="relative mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <motion.div
              initial={reduced ? undefined : { opacity: 0, y: 16 }}
              animate={reduced ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 space-y-6"
            >
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight leading-[1.06] text-[var(--text-primary)]">
                {t('hero.headline')}
              </h1>
              <p className="max-w-xl text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
                {t('hero.subheadline')}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate('tools')}
                  rightIcon={<ArrowRight className="h-4.5 w-4.5" />}
                >
                  {t('hero.ctaPrimary')}
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => navigate('dashboard')}
                >
                  {t('hero.ctaSecondary')}
                </Button>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono-tabular text-xs text-[var(--text-muted)]">
                <span>PDF</span>
                <span>·</span>
                <span>DOCX</span>
                <span>·</span>
                <span>XLSX</span>
                <span>·</span>
                <span>PNG / JPG / WEBP</span>
                <span>·</span>
                <span>SVG</span>
                <span>·</span>
                <span>ZIP</span>
              </div>
            </motion.div>

            <motion.div
              initial={reduced ? undefined : { opacity: 0, scale: 0.97 }}
              animate={reduced ? undefined : { opacity: 1, scale: 1 }}
              transition={{ duration: 0.48, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6"
            >
              <div className="relative aspect-[16/11] w-full overflow-hidden rounded-[24px] border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--shadow-card)]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_MEDIA.heroGlass}
                    alt="FileMaster Pro workspace preview"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#101522] via-[#151C2B] to-[#090B12] text-[#9AA5BA] gap-2">
                    <span className="font-display text-2xl font-bold text-white">FileMaster Pro</span>
                    <span className="font-mono-tabular text-xs">PDF · IMAGE · SVG · OCR · ARCHIVE</span>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. QUICK ACTIONS */}
      <section id="quick-actions" className="py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                {t('quickActions.title')}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-[var(--text-secondary)]">
                {t('quickActions.subtitle')}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('tools')} rightIcon={<ArrowRight className="h-4 w-4" />}>
              {t('common.viewAll')}
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {quickActions.map((tool) => (
              <ToolCard key={tool.id} tool={tool} compact />
            ))}
          </div>
        </div>
      </section>

      {/* 3. ALL TOOLS CATALOG */}
      <section
        id="tools-catalog"
        className="py-16 sm:py-20 lg:py-24 border-y border-[var(--border-subtle)] bg-[var(--bg-secondary)]/35"
      >
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                {t('tools.title')}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-[var(--text-secondary)]">
                {t('tools.subtitle')}
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="text"
                value={toolSearch}
                onChange={(e) => setToolSearch(e.target.value)}
                placeholder={t('common.searchPlaceholder')}
                className="h-11 w-full rounded-[12px] bg-[var(--bg-card)] border border-[var(--border-subtle)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          {/* Interactive Filter Controls */}
          <div className="mb-8 flex items-center gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
            {(['all', 'popular', 'recent', ...TOOL_CATEGORIES.slice(1)] as const).map((cat) => {
              const active = toolFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setToolFilter(cat)}
                  className={`h-9 rounded-[10px] px-3.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                    active
                      ? 'bg-[var(--accent-primary)] text-white border-transparent'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {t(`tools.filters.${cat}`)}
                </button>
              );
            })}
          </div>

          {filteredTools.length === 0 ? (
            <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] py-14 px-6 text-center">
              <p className="font-display text-base font-semibold text-[var(--text-primary)]">
                {t('errors.noSearchTitle')}
              </p>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                {t('errors.noSearchDesc')}
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-5"
                onClick={() => {
                  setToolSearch('');
                  setToolFilter('all');
                }}
              >
                {t('common.clearFilters')}
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
              {filteredTools.map((tool) => (
                <ToolCard key={tool.id} tool={tool} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. FEATURES SECTION */}
      <section id="features" className="py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {t('features.title')}
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)]">
              {t('features.subtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
            {features.map((item, idx) => {
              const Icon = FEATURE_ICONS[idx % FEATURE_ICONS.length];
              return (
                <div
                  key={item.title}
                  className="pt-6 border-t border-[var(--border-subtle)] space-y-3"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[var(--text-primary)] tracking-tight">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. HOW IT WORKS */}
      <section className="py-16 sm:py-20 lg:py-24 border-y border-[var(--border-subtle)] bg-[var(--bg-secondary)]/35">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center mb-12">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {t('howItWorks.title')}
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)]">
              {t('howItWorks.subtitle')}
            </p>
          </div>

          <div className="relative grid grid-cols-1 md:grid-cols-3 gap-8">
            <div
              aria-hidden="true"
              className="hidden md:block absolute top-7 left-[16%] right-[16%] h-px bg-gradient-to-r from-[var(--accent-primary)]/40 via-[var(--accent-secondary)]/40 to-[var(--accent-primary)]/40"
            />
            {steps.map((step, idx) => (
              <motion.div
                key={step.number}
                initial={reduced ? undefined : { opacity: 0, y: 18 }}
                whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.35, delay: idx * 0.08 }}
                className="relative flex flex-col items-start md:items-center text-left md:text-center"
              >
                <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--bg-card)] border border-[var(--border-subtle)] font-mono-tabular text-base font-semibold text-[var(--accent-primary)] shadow-sm">
                  {step.number}
                </div>
                <h3 className="mt-5 font-display text-lg font-semibold text-[var(--text-primary)]">
                  {step.title}
                </h3>
                <p className="mt-2 max-w-xs text-sm text-[var(--text-secondary)] leading-relaxed">
                  {step.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. SUPPORTED FORMATS */}
      <section id="formats" className="py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {t('formats.title')}
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)]">
              {t('formats.subtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {SUPPORTED_FORMAT_GROUPS.map((group) => (
              <Card key={group.id} padding="md" className="space-y-3">
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {t(group.titleKey)}
                </h3>
                <p className="font-mono-tabular text-xs sm:text-[13px] text-[var(--accent-secondary)] leading-relaxed">
                  {group.formats.join(' · ')}
                </p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {t(group.noteKey)}
                </p>
              </Card>
            ))}
          </div>

          <p className="mt-6 text-xs text-[var(--text-muted)] max-w-3xl leading-relaxed">
            {t('formats.disclaimer')}
          </p>
        </div>
      </section>

      {/* 7. PRICING SECTION */}
      <section
        id="pricing"
        className="py-16 sm:py-20 lg:py-24 border-y border-[var(--border-subtle)] bg-[var(--bg-secondary)]/35"
      >
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center mb-12">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {t('pricing.title')}
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)]">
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
                    <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                      {plan.name}
                    </h3>
                    <span className="text-xs font-medium text-[var(--status-success)]">
                      {t('pricing.recommended')}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{plan.audience}</p>

                  <div className="mt-6 pb-6 border-b border-[var(--border-subtle)] flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                      {plan.price}
                    </span>
                    <span className="text-sm text-[var(--text-muted)]">
                      {t('pricing.perMonth')}
                    </span>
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
                    onClick={() => navigate('tools')}
                  >
                    {t('pricing.selectPlan')}
                  </Button>
                </Card>
              );
            })}
          </div>

          <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
            {t('pricing.billingNotice')}
          </p>
        </div>
      </section>

      {/* 8. FAQ SECTION */}
      <section id="faq" className="py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              {t('faq.title')}
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)]">
              {t('faq.subtitle')}
            </p>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
            {faqItems.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-4.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]/40 transition-colors"
                  >
                    <span className="font-display text-[15px] font-semibold text-[var(--text-primary)]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4.5 w-4.5 text-[var(--text-muted)] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[var(--accent-primary)]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 sm:px-6 pb-5 text-sm text-[var(--text-secondary)] leading-relaxed">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <Modal
        open={Boolean(selectedPlanName)}
        onClose={() => setSelectedPlanName(null)}
        title={`${t('pricing.modalTitle')}${selectedPlanName ? ` — ${selectedPlanName}` : ''}`}
        size="sm"
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {t('pricing.modalBody')}
        </p>
        <div className="mt-6 flex justify-end">
          <Button variant="primary" onClick={() => setSelectedPlanName(null)}>
            {t('common.close')}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
