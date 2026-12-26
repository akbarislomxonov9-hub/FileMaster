import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../components/ui/Button';
import { CardSkeleton } from '../components/ui/Skeleton';
import { StateView } from '../components/ui/StateView';
import { ToolCard } from '../components/ui/ToolCard';
import { TOOL_CATEGORIES, TOOLS_CATALOG } from '../config/tools';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';
import { useDebounce } from '../hooks/useDebounce';
import type { ToolCategory } from '../types';

export default function Tools() {
  const { t } = useLanguage();
  const { recentToolIds } = useNavigation();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ToolCategory | 'popular' | 'recent'>('all');
  const [previewSkeleton, setPreviewSkeleton] = useState(false);

  const debouncedQuery = useDebounce(query, 150);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return TOOLS_CATALOG.filter((tool) => {
      if (category === 'popular' && !tool.popular) return false;
      if (category === 'recent' && !recentToolIds.includes(tool.slug)) return false;
      if (
        category !== 'all' &&
        category !== 'popular' &&
        category !== 'recent' &&
        tool.category !== category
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
  }, [category, debouncedQuery, recentToolIds, t]);

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            {t('tools.title')}
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm sm:text-base text-[var(--text-secondary)]">
            {t('tools.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-3 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('common.searchPlaceholder')}
              className="h-11 w-full rounded-[12px] bg-[var(--bg-card)] border border-[var(--border-subtle)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <Button
            variant="secondary"
            size="md"
            onClick={() => setPreviewSkeleton((prev) => !prev)}
            className="hidden sm:inline-flex"
          >
            {t('dashboard.skeletonPreview')}
          </Button>
        </div>
      </div>

      <div className="mb-8 flex items-center gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
        {(['all', 'popular', 'recent', ...TOOL_CATEGORIES.slice(1)] as const).map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`h-9 rounded-[10px] px-3.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                active
                  ? 'bg-[var(--accent-primary)] text-white border-transparent'
                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t(`tools.filters.${cat}`)}
            </button>
          );
        })}
      </div>

      {previewSkeleton ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <CardSkeleton key={idx} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <StateView
          kind="no-results"
          title={t('errors.noSearchTitle')}
          description={t('errors.noSearchDesc')}
          actionLabel={t('common.clearFilters')}
          onAction={() => {
            setQuery('');
            setCategory('all');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      )}
    </div>
  );
}
