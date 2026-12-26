import { StateView } from '../components/ui/StateView';
import { ToolCard } from '../components/ui/ToolCard';
import { TOOLS_CATALOG } from '../config/tools';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';

export default function Favorites() {
  const { t } = useLanguage();
  const { favorites, navigate } = useNavigation();

  const favoriteTools = TOOLS_CATALOG.filter((tool) => favorites.includes(tool.id));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
          {t('pages.favorites.title')}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          {t('pages.favorites.subtitle')}
        </p>
      </div>

      {favoriteTools.length === 0 ? (
        <StateView
          kind="empty"
          title={t('pages.favorites.emptyTitle')}
          description={t('pages.favorites.emptyDesc')}
          actionLabel={t('sidebar.allTools')}
          onAction={() => navigate('tools')}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {favoriteTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      )}
    </div>
  );
}
