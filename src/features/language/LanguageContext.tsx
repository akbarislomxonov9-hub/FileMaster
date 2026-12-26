import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import en from '../../i18n/en.json';
import ru from '../../i18n/ru.json';
import uz from '../../i18n/uz.json';
import type { Language } from '../../types';

type Dictionary = Record<string, unknown>;

const DICTIONARIES: Record<Language, Dictionary> = {
  uz,
  ru,
  en,
};

const LANG_STORAGE_KEY = 'fm_language';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (path: string) => string;
  get: <T>(path: string) => T;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function resolvePath(dict: Dictionary, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, dict);
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'uz';
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY) as Language | null;
    return saved === 'uz' || saved === 'ru' || saved === 'en' ? saved : 'uz';
  });

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  }, []);

  const t = useCallback(
    (path: string): string => {
      const value = resolvePath(DICTIONARIES[language], path);
      if (typeof value === 'string') return value;
      const fallback = resolvePath(DICTIONARIES.en, path);
      return typeof fallback === 'string' ? fallback : path;
    },
    [language]
  );

  const get = useCallback(
    <T,>(path: string): T => {
      const value = resolvePath(DICTIONARIES[language], path);
      if (value !== undefined) return value as T;
      return resolvePath(DICTIONARIES.en, path) as T;
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, get }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
