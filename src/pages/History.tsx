import { Trash2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { StateView } from '../components/ui/StateView';
import { TOOLS_CATALOG } from '../config/tools';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';
import { formatTimestamp } from '../utils/formatters';

export default function HistoryPage() {
  const { t } = useLanguage();
  const { historyItems, clearHistory, navigate } = useNavigation();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {t('pages.history.title')}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {t('pages.history.subtitle')}
          </p>
        </div>
        {historyItems.length > 0 && (
          <Button
            variant="danger"
            size="sm"
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={clearHistory}
          >
            {t('pages.history.clearButton')}
          </Button>
        )}
      </div>

      {historyItems.length === 0 ? (
        <StateView
          kind="empty"
          title={t('errors.emptyTitle')}
          description={t('errors.emptyDesc')}
          actionLabel={t('sidebar.allTools')}
          onAction={() => navigate('tools')}
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="divide-y divide-[var(--border-subtle)]">
            {historyItems.map((entry) => {
              const tool = TOOLS_CATALOG.find((item) => item.id === entry.toolId);
              return (
                <div
                  key={entry.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {entry.fileName}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {tool ? t(tool.nameKey) : entry.toolId} · {entry.status}
                    </div>
                  </div>
                  <div className="font-mono-tabular text-xs text-[var(--text-muted)] shrink-0">
                    {formatTimestamp(entry.timestamp)}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
