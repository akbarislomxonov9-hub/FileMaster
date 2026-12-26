import { Send } from 'lucide-react';
import { useLanguage } from '../../features/language/LanguageContext';
import { useNavigation } from '../../features/navigation/NavigationContext';
import { BrandLogo } from '../ui/BrandLogo';

export function Footer() {
  const { t } = useLanguage();
  const { navigate } = useNavigation();

  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]/45">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="cursor-pointer focus-visible:outline-none"
            >
              <BrandLogo size="md" />
            </button>
            <p className="max-w-sm text-sm text-[var(--text-secondary)] leading-relaxed">
              {t('brand.description')}
            </p>
            <div className="pt-1">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
                <Send className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
                <span>{t('footer.telegramPlaceholder')}</span>
              </span>
            </div>
          </div>

          {/* Product */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {t('footer.product')}
            </h4>
            <ul className="space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('home')}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('nav.home')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('home', { scrollTo: 'features' })}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('nav.features')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('pricing')}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('nav.pricing')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('nav.dashboard')}
                </button>
              </li>
            </ul>
          </div>

          {/* Tools */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {t('footer.tools')}
            </h4>
            <ul className="space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('tool-detail', { toolSlug: 'universal-converter' })}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('tools.items.universalConverter.name')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('tool-detail', { toolSlug: 'pdf-studio' })}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('tools.items.pdfStudio.name')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('tool-detail', { toolSlug: 'image-studio' })}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('tools.items.imageStudio.name')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('tool-detail', { toolSlug: 'smart-ocr' })}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('tools.items.smartOcr.name')}
                </button>
              </li>
            </ul>
          </div>

          {/* Resources */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {t('footer.resources')}
            </h4>
            <ul className="space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('about')}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('nav.about')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('home', { scrollTo: 'formats' })}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('formats.title')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('home', { scrollTo: 'faq' })}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('faq.title')}
                </button>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {t('footer.support')}
            </h4>
            <ul className="space-y-2.5 text-sm text-[var(--text-secondary)]">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('help')}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('sidebar.helpCenter')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('privacy')}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('footer.privacy')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('terms')}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('footer.terms')}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('contact')}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {t('footer.contact')}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <span>{t('common.allRightsReserved')}</span>
          <span>{t('brand.tagline')}</span>
        </div>
      </div>
    </footer>
  );
}
