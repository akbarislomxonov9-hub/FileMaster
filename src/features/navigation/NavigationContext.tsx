import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { DemoHistoryRecord, RouteId } from '../../types';

const FAVORITES_KEY = 'fm_favorite_tools';
const RECENT_TOOLS_KEY = 'fm_recent_tools';
const HISTORY_KEY = 'fm_history_items';

interface NavigationState {
  route: RouteId;
  activeToolSlug: string | null;
}

interface NavigationContextValue {
  route: RouteId;
  activeToolSlug: string | null;
  navigate: (route: RouteId, options?: { toolSlug?: string; scrollTo?: string }) => void;
  isDashboardRoute: boolean;
  favorites: string[];
  toggleFavorite: (toolId: string) => void;
  recentToolIds: string[];
  historyItems: DemoHistoryRecord[];
  addHistoryEntry: (entry: Omit<DemoHistoryRecord, 'id' | 'timestamp'>) => void;
  clearHistory: () => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
}

const DASHBOARD_ROUTES: RouteId[] = [
  'dashboard',
  'my-files',
  'recent-activity',
  'favorites',
  'history',
  'settings',
];

const KNOWN_ROUTES: RouteId[] = [
  'home',
  'dashboard',
  'tools',
  'tool-detail',
  'my-files',
  'recent-activity',
  'favorites',
  'history',
  'settings',
  'pricing',
  'about',
  'help',
  'privacy',
  'terms',
  'contact',
  'admin',
  'not-found',
];

function parseHash(): NavigationState {
  if (typeof window === 'undefined') return { route: 'home', activeToolSlug: null };
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return { route: 'home', activeToolSlug: null };

  if (raw.startsWith('tools/')) {
    const slug = raw.slice('tools/'.length).trim();
    if (slug) return { route: 'tool-detail', activeToolSlug: slug };
  }

  if (KNOWN_ROUTES.includes(raw as RouteId)) {
    return { route: raw as RouteId, activeToolSlug: null };
  }

  return { route: 'not-found', activeToolSlug: null };
}

function readJsonArray<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [navState, setNavState] = useState<NavigationState>(parseHash);
  const [searchOpen, setSearchOpen] = useState(false);

  const [favorites, setFavorites] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readJsonArray<string>(FAVORITES_KEY) : []
  );

  const [recentToolIds, setRecentToolIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readJsonArray<string>(RECENT_TOOLS_KEY) : []
  );

  const [historyItems, setHistoryItems] = useState<DemoHistoryRecord[]>(() =>
    typeof window !== 'undefined' ? readJsonArray<DemoHistoryRecord>(HISTORY_KEY) : []
  );

  useEffect(() => {
    const onHashChange = () => {
      setNavState(parseHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const addHistoryEntry = useCallback(
    (entry: Omit<DemoHistoryRecord, 'id' | 'timestamp'>) => {
      const next: DemoHistoryRecord = {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setHistoryItems((prev) => {
        const updated = [next, ...prev].slice(0, 30);
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
        return updated;
      });
    },
    []
  );

  const clearHistory = useCallback(() => {
    setHistoryItems([]);
    window.localStorage.removeItem(HISTORY_KEY);
  }, []);

  const toggleFavorite = useCallback((toolId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(toolId)
        ? prev.filter((id) => id !== toolId)
        : [toolId, ...prev];
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const navigate = useCallback(
    (route: RouteId, options?: { toolSlug?: string; scrollTo?: string }) => {
      const targetHash =
        route === 'home'
          ? '#/'
          : route === 'tool-detail' && options?.toolSlug
            ? `#/tools/${options.toolSlug}`
            : `#/${route}`;

      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      setNavState({
        route,
        activeToolSlug: options?.toolSlug ?? null,
      });

      if (route === 'tool-detail' && options?.toolSlug) {
        const slug = options.toolSlug;
        setRecentToolIds((prev) => {
          const updated = [slug, ...prev.filter((id) => id !== slug)].slice(0, 6);
          window.localStorage.setItem(RECENT_TOOLS_KEY, JSON.stringify(updated));
          return updated;
        });
      }

      if (options?.scrollTo) {
        window.setTimeout(() => {
          const el = document.getElementById(options.scrollTo!);
          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    []
  );

  const isDashboardRoute = DASHBOARD_ROUTES.includes(navState.route);

  return (
    <NavigationContext.Provider
      value={{
        route: navState.route,
        activeToolSlug: navState.activeToolSlug,
        navigate,
        isDashboardRoute,
        favorites,
        toggleFavorite,
        recentToolIds,
        historyItems,
        addHistoryEntry,
        clearHistory,
        searchOpen,
        setSearchOpen,
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('useNavigation must be used inside NavigationProvider');
  return ctx;
}
