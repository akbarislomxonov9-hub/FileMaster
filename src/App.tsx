import { MotionConfig } from 'framer-motion';
import { Globe, Menu, Monitor, Moon, Search, Sun } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { IntroAnimation } from './components/animations/IntroAnimation';
import { PageTransition } from './components/animations/PageTransition';
import { Footer } from './components/layout/Footer';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { AdminPasscodeModal } from './components/ui/AdminPasscodeModal';
import { Dropdown } from './components/ui/Dropdown';
import { Loader } from './components/ui/ProgressBar';
import { LoginModal } from './components/ui/LoginModal';
import { NotificationCenter } from './components/ui/NotificationCenter';
import { AdminProvider, useAdmin } from './features/admin/AdminContext';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { LanguageProvider, useLanguage } from './features/language/LanguageContext';
import { NavigationProvider, useNavigation } from './features/navigation/NavigationContext';
import { NotificationProvider } from './features/notifications/NotificationContext';
import { GlobalSearchModal } from './features/search/GlobalSearchModal';
import { FileBridgeProvider } from './features/files/FileBridgeContext';
import { ThemeProvider, useTheme } from './features/theme/ThemeContext';
import { LegalPage } from './pages/Legal';
import Home from './pages/Home';
import Tools from './pages/Tools';
import Dashboard from './pages/Dashboard';
import Pricing from './pages/Pricing';
import About from './pages/About';
import Help from './pages/Help';
import Settings from './pages/Settings';
import MyFiles from './pages/MyFiles';
import Favorites from './pages/Favorites';
import HistoryPage from './pages/History';
import NotFound from './pages/NotFound';
import AdminPanel from './pages/AdminPanel';
import type { Language, ThemeMode } from './types';

// Heavy processing engines remain code-split for fast initial paint
const ToolDetail = lazy(() => import('./pages/ToolDetail'));
const Converter = lazy(() => import('./pages/Converter'));
const Viewer = lazy(() => import('./pages/Viewer'));
const PdfStudio = lazy(() => import('./pages/PdfStudio'));
const SvgStudio = lazy(() => import('./pages/SvgStudio'));
const SmartOcr = lazy(() => import('./pages/SmartOcr'));
const ArchiveStudio = lazy(() => import('./pages/ArchiveStudio'));
const FileInspector = lazy(() => import('./pages/FileInspector'));
const MetadataEditor = lazy(() => import('./pages/MetadataEditor'));
const FontDetector = lazy(() => import('./pages/FontDetector'));
const ColorPicker = lazy(() => import('./pages/ColorPicker'));

const INTRO_SESSION_KEY = 'fm_intro_seen_v1';

function DashboardTopBar({ onOpenMobileSidebar }: { onOpenMobileSidebar: () => void }) {
  const { t, language, setLanguage } = useLanguage();
  const { mode, setMode, resolvedTheme } = useTheme();
  const { setSearchOpen, route } = useNavigation();
  const { user } = useAuth();

  const ThemeIcon = mode === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;
  const pageTitleMap: Record<string, string> = {
    dashboard: t('sidebar.overview'),
    'my-files': t('sidebar.myFiles'),
    'recent-activity': t('sidebar.recentActivity'),
    favorites: t('sidebar.favorites'),
    history: t('sidebar.history'),
    settings: t('sidebar.settings'),
  };

  const langs: Array<{ code: Language; label: string }> = [
    { code: 'uz', label: 'O‘zbekcha' },
    { code: 'ru', label: 'Русский' },
    { code: 'en', label: 'English' },
  ];

  const themes: Array<{ code: ThemeMode; label: string; icon: typeof Moon }> = [
    { code: 'dark', label: t('theme.dark'), icon: Moon },
    { code: 'light', label: t('theme.light'), icon: Sun },
    { code: 'system', label: t('theme.system'), icon: Monitor },
  ];

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--header-bg)] backdrop-blur-xl px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open sidebar"
          className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] cursor-pointer shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="font-display text-sm sm:text-[15px] font-semibold text-[var(--text-primary)] truncate">
          {pageTitleMap[route] || t('nav.dashboard')}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label={t('common.search')}
          className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t('common.search')}</span>
          <span className="hidden md:inline font-mono-tabular text-[10px] text-[var(--text-muted)]">
            ⌘K
          </span>
        </button>

        <Dropdown
          trigger={
            <button
              type="button"
              aria-label={t('language.label')}
              className="inline-flex h-9 items-center gap-1 rounded-[10px] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] cursor-pointer uppercase"
            >
              <Globe className="h-4 w-4" />
              <span className="hidden sm:inline">{language}</span>
            </button>
          }
        >
          {langs.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => setLanguage(item.code)}
              className={`w-full rounded-[9px] px-3 py-2 text-left text-xs font-medium cursor-pointer ${
                language === item.code
                  ? 'bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </Dropdown>

        <Dropdown
          trigger={
            <button
              type="button"
              aria-label={t('theme.label')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
            >
              <ThemeIcon className="h-4 w-4" />
            </button>
          }
        >
          {themes.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => setMode(item.code)}
                className={`w-full flex items-center gap-2 rounded-[9px] px-3 py-2 text-xs font-medium cursor-pointer ${
                  mode === item.code
                    ? 'bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </Dropdown>

        {user && (
          <div className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-primary)]/15 text-xs font-semibold text-[var(--accent-primary)]">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>
    </header>
  );
}

function AppShell() {
  const { route, activeToolSlug, isDashboardRoute, navigate } = useNavigation();
  const { setPasscodeModalOpen, adminToken } = useAdmin();
  const { t } = useLanguage();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.sessionStorage.getItem(INTRO_SESSION_KEY) !== 'true';
  });

  // Global Ctrl + Shift + A (or Cmd + Shift + A) shortcut for Admin Panel
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        if (adminToken) {
          navigate('admin');
        } else {
          setPasscodeModalOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [adminToken, navigate, setPasscodeModalOpen]);

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
    try {
      window.sessionStorage.setItem(INTRO_SESSION_KEY, 'true');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleReplayIntro = useCallback(() => {
    setShowIntro(true);
  }, []);

  const renderPage = () => {
    switch (route) {
      case 'home':
        return <Home />;
      case 'tools':
        return <Tools />;
      case 'tool-detail':
        if (activeToolSlug === 'universal-converter') return <Converter />;
        if (activeToolSlug === 'universal-viewer') return <Viewer />;
        if (activeToolSlug === 'pdf-studio') return <PdfStudio />;
        if (activeToolSlug === 'svg-studio') return <SvgStudio />;
        if (activeToolSlug === 'smart-ocr') return <SmartOcr />;
        if (activeToolSlug === 'archive-studio') return <ArchiveStudio />;
        if (activeToolSlug === 'file-inspector') return <FileInspector />;
        if (activeToolSlug === 'metadata-editor') return <MetadataEditor />;
        if (activeToolSlug === 'font-detector') return <FontDetector />;
        if (activeToolSlug === 'color-picker') return <ColorPicker />;
        return <ToolDetail />;
      case 'pricing':
        return <Pricing />;
      case 'about':
        return <About />;
      case 'help':
        return <Help />;
      case 'privacy':
        return <LegalPage kind="privacy" />;
      case 'terms':
        return <LegalPage kind="terms" />;
      case 'contact':
        return <LegalPage kind="contact" />;
      case 'admin':
        return <AdminPanel />;
      case 'dashboard':
        return <Dashboard />;
      case 'my-files':
        return <MyFiles />;
      case 'recent-activity':
      case 'history':
        return <HistoryPage />;
      case 'favorites':
        return <Favorites />;
      case 'settings':
        return <Settings onReplayIntro={handleReplayIntro} />;
      default:
        return <NotFound />;
    }
  };

  const transitionKey = `${route}:${activeToolSlug || ''}`;

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col">
      <IntroAnimation visible={showIntro} onComplete={handleIntroComplete} />

      {isDashboardRoute ? (
        <div className="flex min-h-screen w-full">
          <Sidebar
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
            mobileOpen={mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
          />
          <div className="flex-1 flex flex-col min-w-0">
            <DashboardTopBar onOpenMobileSidebar={() => setMobileSidebarOpen(true)} />
            <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
              <Suspense fallback={<Loader label={t('common.loading')} />}>
                <PageTransition routeKey={transitionKey}>
                  {renderPage()}
                </PageTransition>
              </Suspense>
            </main>
          </div>
        </div>
      ) : (
        <>
          <Header />
          <main className="flex-1 w-full">
            <Suspense fallback={<Loader label={t('common.loading')} />}>
              <PageTransition routeKey={transitionKey}>
                {renderPage()}
              </PageTransition>
            </Suspense>
          </main>
          <Footer />
        </>
      )}

      <GlobalSearchModal />
      <LoginModal />
      <AdminPasscodeModal />
      <NotificationCenter />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <LanguageProvider>
          <NotificationProvider>
            <AuthProvider>
              <AdminProvider>
                <FileBridgeProvider>
                  <NavigationProvider>
                    <AppShell />
                  </NavigationProvider>
                </FileBridgeProvider>
              </AdminProvider>
            </AuthProvider>
          </NotificationProvider>
        </LanguageProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
