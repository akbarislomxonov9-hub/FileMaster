import { Globe, Menu, Monitor, Moon, Search, Sun } from 'lucide-react';
import { useState } from 'react';
import { HEADER_NAV_ITEMS } from '../../config/navigation';
import { useAuth } from '../../features/auth/AuthContext';
import { useLanguage } from '../../features/language/LanguageContext';
import { useNavigation } from '../../features/navigation/NavigationContext';
import { useTheme } from '../../features/theme/ThemeContext';
import type { Language, ThemeMode } from '../../types';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';
import { Dropdown } from '../ui/Dropdown';
import { MobileNavigation } from './MobileNavigation';

const LANG_OPTIONS: Array<{ code: Language; short: string; label: string }> = [
  { code: 'uz', short: 'UZ', label: 'O‘zbekcha' },
  { code: 'ru', short: 'RU', label: 'Русский' },
  { code: 'en', short: 'EN', label: 'English' },
];

export function Header() {
  const { t, language, setLanguage } = useLanguage();
  const { mode, setMode, resolvedTheme } = useTheme();
  const { route, navigate, setSearchOpen } = useNavigation();
  const { user, setLoginModalOpen } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const ThemeIcon =
    mode === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;

  const themeOptions: Array<{ value: ThemeMode; label: string; icon: typeof Moon }> = [
    { value: 'dark', label: t('theme.dark'), icon: Moon },
    { value: 'light', label: t('theme.light'), icon: Sun },
    { value: 'system', label: t('theme.system'), icon: Monitor },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 h-16 w-full border-b border-[var(--border-subtle)] bg-[var(--header-bg)] backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Left: Brand Logo */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center cursor-pointer focus-visible:outline-none rounded-lg shrink-0"
          >
            <BrandLogo size="md" />
          </button>

          {/* Center: Clean single-line Navigation Links */}
          <nav
            className="hidden lg:flex items-center gap-7"
            aria-label="Primary navigation"
          >
            {HEADER_NAV_ITEMS.map((item) => {
              const isActive = !item.scrollSection && route === item.id;
              return (
                <button
                  key={item.labelKey}
                  type="button"
                  onClick={() =>
                    navigate(item.id, item.scrollSection ? { scrollTo: item.scrollSection } : undefined)
                  }
                  className={`relative text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer py-1 transition-colors ${
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t(item.labelKey)}
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[var(--accent-primary)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Utilities & Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t('common.search')}
              className="inline-flex h-9 items-center gap-2 rounded-[10px] px-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer shrink-0"
            >
              <Search className="h-4.5 w-4.5" />
              <span className="hidden xl:inline-flex items-center rounded-[6px] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[11px] font-mono-tabular text-[var(--text-muted)]">
                ⌘K
              </span>
            </button>

            <div className="hidden sm:flex items-center gap-1">
              <Dropdown
                trigger={
                  <button
                    type="button"
                    aria-label={t('language.label')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Globe className="h-4 w-4" />
                    <span className="uppercase">{language}</span>
                  </button>
                }
              >
                {LANG_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`w-full flex items-center justify-between rounded-[9px] px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                      language === opt.code
                        ? 'bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="font-mono-tabular text-[11px] opacity-70">{opt.short}</span>
                  </button>
                ))}
              </Dropdown>

              <Dropdown
                trigger={
                  <button
                    type="button"
                    aria-label={t('theme.label')}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer"
                  >
                    <ThemeIcon className="h-4 w-4" />
                  </button>
                }
              >
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMode(opt.value)}
                      className={`w-full flex items-center gap-2.5 rounded-[9px] px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                        mode === opt.value
                          ? 'bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </Dropdown>
            </div>

            <div className="hidden md:flex items-center gap-2 ml-1">
              {user ? (
                <Button variant="primary" size="sm" onClick={() => navigate('dashboard')}>
                  {t('nav.dashboard')}
                </Button>
              ) : (
                <>
                  <Button variant="ghost" size="sm" onClick={() => setLoginModalOpen(true)}>
                    {t('nav.login')}
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => navigate('dashboard')}>
                    {t('nav.getStarted')}
                  </Button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <MobileNavigation open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
