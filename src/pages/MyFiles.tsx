import { FileText, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Card } from '../components/ui/Card';
import { StateView } from '../components/ui/StateView';
import { DEMO_FILES } from '../config/demoData';
import { useLanguage } from '../features/language/LanguageContext';

export default function MyFiles() {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DEMO_FILES;
    return DEMO_FILES.filter(
      (file) =>
        file.name.toLowerCase().includes(q) || file.format.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {t('pages.myFiles.title')}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {t('pages.myFiles.subtitle')}
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('common.search')}
            className="h-10 w-full rounded-[12px] bg-[var(--bg-card)] border border-[var(--border-subtle)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <StateView
          kind="empty"
          title={t('pages.myFiles.emptyTitle')}
          description={t('pages.myFiles.emptyDesc')}
          actionLabel={t('common.clearFilters')}
          onAction={() => setQuery('')}
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-muted)]">
                  <th className="px-5 py-3">{t('dashboard.columns.name')}</th>
                  <th className="px-4 py-3">{t('dashboard.columns.format')}</th>
                  <th className="px-4 py-3 text-right hidden sm:table-cell">
                    {t('dashboard.columns.size')}
                  </th>
                  <th className="px-5 py-3 text-right hidden md:table-cell">
                    {t('dashboard.columns.modified')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((file) => (
                  <tr
                    key={file.id}
                    className="hover:bg-[var(--bg-secondary)]/50 transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {file.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono-tabular text-xs text-[var(--text-secondary)]">
                      {file.format}
                    </td>
                    <td className="px-4 py-3.5 text-right hidden sm:table-cell font-mono-tabular text-xs text-[var(--text-secondary)]">
                      {file.size}
                    </td>
                    <td className="px-5 py-3.5 text-right hidden md:table-cell font-mono-tabular text-xs text-[var(--text-muted)]">
                      {file.modifiedAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
