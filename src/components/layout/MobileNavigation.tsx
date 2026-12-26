import { AnimatePresence, motion } from 'framer-motion';
import { Monitor, Moon, Sun, X } from 'lucide-react';
import { HEADER_NAV_ITEMS } from '../../config/navigation';
import { useAuth } from '../../features/auth/AuthContext';
import { useLanguage } from '../../features/language/LanguageContext';
import { useNavigation } from '../../features/navigation/NavigationContext';
import { useTheme } from '../../features/theme/ThemeContext';
import type { Language, ThemeMode } from '../../types';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';

interface MobileNavigationProps {
  open: boolean;
  onClose: () => void;
}

export function MobileNavigation({ open, onClose }: MobileNavigationProps) {
  const { t, language, setLanguage } = useLanguage();
  const { mode, setMode } = useTheme();
  const { route, navigate } = useNavigation();
  const { user, setLoginModalOpen } = useAuth();

  const langs: Array<{ code: Language; label: string }> = [
    { code: 'uz', label: 'UZ' },
    { code: 'ru', label: 'RU' },
    { code: 'en', label: 'EN' },
  ];

  const themes: Array<{ code: ThemeMode; icon: typeof Moon; label: string }> = [
    { code: 'dark', icon: Moon, label: t('theme.dark') },
    { code: 'light', icon: Sun, label: t('theme.light') },
    { code: 'system', icon: Monitor, label: t('theme.system') },
  ];

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#05070D]/70 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 top-0 bottom-0 w-full max-w-[300px] bg-[var(--bg-card)] border-l border-[var(--border-subtle)] flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 h-16 border-b border-[var(--border-subtle)]">
              <BrandLogo size="sm" />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
              <nav className="space-y-1">
                {HEADER_NAV_ITEMS.map((item) => {
                  const active = !item.scrollSection && route === item.id;
                  return (
                    <button
                      key={item.labelKey}
                      type="button"
                      onClick={() => {
                        navigate(
                          item.id,
                          item.scrollSection ? { scrollTo: item.scrollSection } : undefined
                        );
                        onClose();
                      }}
                      className={`w-full flex items-center rounded-[12px] px-4 py-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
                      }`}
                    >
                      {t(item.labelKey)}
                    </button>
                  );
                })}
              </nav>

              <div className="border-t border-[var(--border-subtle)] pt-5 space-y-4">
                <div>
                  <div className="text-xs font-medium text-[var(--text-muted)] mb-2 px-1">
                    {t('language.label')}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 rounded-[12px] bg-[var(--bg-secondary)] p-1">
                    {langs.map((l) => (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => setLanguage(l.code)}
                        className={`h-9 rounded-[9px] text-xs font-semibold cursor-pointer transition-colors ${
                          language === l.code
                            ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-[var(--text-muted)] mb-2 px-1">
                    {t('theme.label')}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 rounded-[12px] bg-[var(--bg-secondary)] p-1">
                    {themes.map((th) => {
                      const Icon = th.icon;
                      return (
                        <button
                          key={th.code}
                          type="button"
                          onClick={() => setMode(th.code)}
                          className={`h-9 rounded-[9px] flex items-center justify-center gap-1 text-xs font-medium cursor-pointer transition-colors ${
                            mode === th.code
                              ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[var(--border-subtle)] space-y-2.5">
              {user ? (
                <Button
                  className="w-full"
                  onClick={() => {
                    navigate('dashboard');
                    onClose();
                  }}
                >
                  {t('nav.dashboard')}
                </Button>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => {
                      onClose();
                      setLoginModalOpen(true);
                    }}
                  >
                    {t('nav.login')}
                  </Button>
                  <Button
                    variant="primary"
                    className="w-full"
                    onClick={() => {
                      navigate('dashboard');
                      onClose();
                    }}
                  >
                    {t('nav.getStarted')}
                  </Button>
                </>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
