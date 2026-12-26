import { ArrowRight, FileText, HardDrive } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ProgressBar } from '../components/ui/ProgressBar';
import { FileListSkeleton } from '../components/ui/Skeleton';
import { ToolCard } from '../components/ui/ToolCard';
import { DEMO_FILES } from '../config/demoData';
import { QUICK_ACTION_ORDER, TOOLS_CATALOG } from '../config/tools';
import { useAuth } from '../features/auth/AuthContext';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';
import { formatTimestamp } from '../utils/formatters';

export default function Dashboard() {
  const { t } = useLanguage();
  const { navigate, recentToolIds, historyItems } = useNavigation();
  const { user } = useAuth();
  const [showSkeleton, setShowSkeleton] = useState(false);

  const quickTools = useMemo(
    () =>
      QUICK_ACTION_ORDER.slice(0, 4)
        .map((id) => TOOLS_CATALOG.find((item) => item.id === id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    []
  );

  const recentTools = useMemo(
    () =>
      recentToolIds
        .map((slug) => TOOLS_CATALOG.find((item) => item.slug === slug))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [recentToolIds]
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {t('dashboard.welcome')}
            {user ? `, ${user.name}` : ''}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {t('dashboard.welcomeSub')}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowSkeleton((prev) => !prev)}
          >
            {t('dashboard.skeletonPreview')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('tools')}
            rightIcon={<ArrowRight className="h-4 w-4" />}
          >
            {t('sidebar.allTools')}
          </Button>
        </div>
      </div>

      {/* Honest Demo Banner */}
      <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <span className="font-semibold text-[var(--accent-primary)]">{t('common.demo')}</span>
        <span className="mx-2" aria-hidden="true">·</span>
        <span>{t('common.demoNotice')}</span>
      </div>

      {/* Quick Actions */}
      <section className="space-y-4">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          {t('dashboard.quickActionsTitle')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {quickTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} compact />
          ))}
        </div>
      </section>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Files Table */}
        <div className="xl:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {t('dashboard.recentFilesTitle')}{' '}
              <span className="text-xs font-normal text-[var(--text-muted)]">
                ({t('common.demo')})
              </span>
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('my-files')}>
              {t('common.viewAll')}
            </Button>
          </div>

          {showSkeleton ? (
            <FileListSkeleton rows={5} />
          ) : (
            <Card padding="none" className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-muted)]">
                      <th className="px-5 py-3">{t('dashboard.columns.name')}</th>
                      <th className="px-4 py-3 hidden sm:table-cell">{t('dashboard.columns.format')}</th>
                      <th className="px-4 py-3 hidden md:table-cell text-right">{t('dashboard.columns.size')}</th>
                      <th className="px-5 py-3 hidden lg:table-cell text-right">{t('dashboard.columns.modified')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {DEMO_FILES.map((file) => (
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
                        <td className="px-4 py-3.5 hidden sm:table-cell font-mono-tabular text-xs text-[var(--text-secondary)]">
                          {file.format}
                        </td>
                        <td className="px-4 py-3.5 hidden md:table-cell text-right font-mono-tabular text-xs text-[var(--text-secondary)]">
                          {file.size}
                        </td>
                        <td className="px-5 py-3.5 hidden lg:table-cell text-right font-mono-tabular text-xs text-[var(--text-muted)]">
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

        {/* Storage & Activity Summary */}
        <div className="xl:col-span-4 space-y-5">
          <Card padding="md" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4.5 w-4.5 text-[var(--accent-secondary)]" />
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  {t('dashboard.storageTitle')}
                </h3>
              </div>
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                {t('common.demo')}
              </span>
            </div>
            <div>
              <div className="flex items-baseline justify-between text-xs mb-2 font-mono-tabular">
                <span className="text-[var(--text-primary)] font-medium">19.4 MB</span>
                <span className="text-[var(--text-muted)]">1.0 GB ({t('common.demo')})</span>
              </div>
              <ProgressBar value={2} />
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {t('dashboard.storageDemoNote')}
            </p>
          </Card>

          <Card padding="md" className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {t('dashboard.activityTitle')}
            </h3>
            {historyItems.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {t('dashboard.activityDemoNote')}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                {historyItems.slice(0, 4).map((item) => (
                  <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="truncate text-[var(--text-primary)]">{item.fileName}</span>
                    <span className="font-mono-tabular text-[var(--text-muted)] shrink-0">
                      {formatTimestamp(item.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* Recently Used Tools */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          {t('dashboard.recentlyUsedTitle')}
        </h2>
        {recentTools.length === 0 ? (
          <Card padding="md">
            <p className="text-sm text-[var(--text-secondary)]">
              {t('dashboard.noRecentTools')}
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {recentTools.map((tool) => (
              <ToolCard key={tool.id} tool={tool} compact />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
