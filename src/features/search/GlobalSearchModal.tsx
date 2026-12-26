import { AnimatePresence, motion } from 'framer-motion';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TOOLS_CATALOG } from '../../config/tools';
import { useLanguage } from '../../features/language/LanguageContext';
import { useNavigation } from '../../features/navigation/NavigationContext';
import { useDebounce } from '../../hooks/useDebounce';
import { DynamicIcon } from '../../utils/icons';

export function GlobalSearchModal() {
  const { searchOpen, setSearchOpen, navigate } = useNavigation();
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const debouncedQuery = useDebounce(query, 120);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  const results = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return TOOLS_CATALOG.slice(0, 8);
    return TOOLS_CATALOG.filter((tool) => {
      const name = t(tool.nameKey).toLowerCase();
      const desc = t(tool.descriptionKey).toLowerCase();
      const cat = t(`tools.filters.${tool.category}`).toLowerCase();
      const formats = tool.formats.join(' ').toLowerCase();
      const keywords = tool.searchKeywords.join(' ').toLowerCase();
      return (
        name.includes(q) ||
        desc.includes(q) ||
        cat.includes(q) ||
        formats.includes(q) ||
        keywords.includes(q)
      );
    });
  }, [debouncedQuery, t]);

  useEffect(() => {
    setActiveIndex(0);
  }, [results.length]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSearchOpen(false);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) =>
          results.length ? (prev - 1 + results.length) % results.length : 0
        );
      } else if (event.key === 'Enter' && results[activeIndex]) {
        event.preventDefault();
        navigate('tool-detail', { toolSlug: results[activeIndex].slug });
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, results, activeIndex, navigate, setSearchOpen]);

  return (
    <AnimatePresence>
      {searchOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-start justify-center pt-[10vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('common.search')}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSearchOpen(false)}
            className="absolute inset-0 bg-[#05070D]/72 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-2xl"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]">
              <Search className="h-4.5 w-4.5 text-[var(--text-muted)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('common.searchPlaceholder')}
                className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] px-2 py-1 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="hidden sm:inline-flex items-center rounded-[7px] border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] font-mono-tabular text-[var(--text-muted)] cursor-pointer hover:text-[var(--text-primary)]"
              >
                ESC
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto p-2">
              {results.length === 0 ? (
                <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
                  {t('searchModal.noMatch')}
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="px-3 py-1.5 text-xs font-medium text-[var(--text-muted)]">
                    {t('searchModal.categories')}
                  </div>
                  {results.map((tool, index) => {
                    const active = index === activeIndex;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => {
                          navigate('tool-detail', { toolSlug: tool.slug });
                          setSearchOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent-primary)]/12 text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                        }`}
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-secondary)] text-[var(--accent-primary)]">
                          <DynamicIcon name={tool.iconName} className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                            {t(tool.nameKey)}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] truncate">
                            {t(`tools.filters.${tool.category}`)} · {tool.formats.slice(0, 4).join(', ')}
                          </div>
                        </div>
                        {active && (
                          <CornerDownLeft className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]/50 px-4 py-2.5 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <span>↑↓ {t('searchModal.hintNavigate')}</span>
                <span>↵ {t('searchModal.hintOpen')}</span>
              </div>
              <span>ESC {t('searchModal.hintClose')}</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
