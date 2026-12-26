import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Home, LogOut, X } from 'lucide-react';
import { SIDEBAR_NAV_ITEMS } from '../../config/navigation';
import { useAuth } from '../../features/auth/AuthContext';
import { useLanguage } from '../../features/language/LanguageContext';
import { useNavigation } from '../../features/navigation/NavigationContext';
import { useNotifications } from '../../features/notifications/NotificationContext';
import { DynamicIcon } from '../../utils/icons';
import { BrandLogo } from '../ui/BrandLogo';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { t } = useLanguage();
  const { route, navigate } = useNavigation();
  const { user, signOut } = useAuth();
  const { notify } = useNotifications();

  const renderContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-4 border-b border-[var(--border-subtle)] shrink-0">
        <button
          type="button"
          onClick={() => {
            navigate('home');
            if (isMobile) onCloseMobile();
          }}
          className="cursor-pointer focus-visible:outline-none overflow-hidden"
        >
          <BrandLogo showText={isMobile || !collapsed} size="sm" />
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer shrink-0"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {SIDEBAR_NAV_ITEMS.map((item) => {
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                navigate(item.id);
                if (isMobile) onCloseMobile();
              }}
              title={!isMobile && collapsed ? t(item.labelKey) : undefined}
              className={`w-full flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-sm font-medium transition-all duration-150 cursor-pointer ${
                active
                  ? 'bg-[var(--accent-primary)]/14 text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              } ${!isMobile && collapsed ? 'justify-center px-2' : ''}`}
            >
              <DynamicIcon name={item.iconName} className="h-4.5 w-4.5 shrink-0" />
              {(isMobile || !collapsed) && (
                <span className="truncate whitespace-nowrap">{t(item.labelKey)}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[var(--border-subtle)] p-3 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            navigate('home');
            if (isMobile) onCloseMobile();
          }}
          className={`w-full flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer ${
            !isMobile && collapsed ? 'justify-center px-2' : ''
          }`}
        >
          <Home className="h-4.5 w-4.5 shrink-0" />
          {(isMobile || !collapsed) && <span className="truncate">{t('nav.home')}</span>}
        </button>

        {user && (
          <button
            type="button"
            onClick={() => {
              signOut();
              notify({ type: 'info', title: t('auth.loggedOutToast') });
              navigate('home');
              if (isMobile) onCloseMobile();
            }}
            className={`w-full flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-sm font-medium text-[var(--status-error)] hover:bg-[var(--status-error)]/10 transition-colors cursor-pointer ${
              !isMobile && collapsed ? 'justify-center px-2' : ''
            }`}
          >
            <LogOut className="h-4.5 w-4.5 shrink-0" />
            {(isMobile || !collapsed) && <span className="truncate">{t('nav.logout')}</span>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)]/65 transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] sticky top-0 h-screen ${
          collapsed ? 'w-[74px]' : 'w-[252px]'
        }`}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="absolute inset-0 bg-[#05070D]/70 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="absolute left-0 top-0 bottom-0 w-[264px] max-w-[85vw] bg-[var(--bg-card)] border-r border-[var(--border-subtle)] shadow-2xl"
            >
              {renderContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
