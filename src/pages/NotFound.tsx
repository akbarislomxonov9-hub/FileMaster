import { StateView } from '../components/ui/StateView';
import { useLanguage } from '../features/language/LanguageContext';
import { useNavigation } from '../features/navigation/NavigationContext';

export default function NotFound() {
  const { t } = useLanguage();
  const { navigate } = useNavigation();

  return (
    <div className="mx-auto max-w-2xl px-4 py-20 sm:py-28">
      <StateView
        kind="not-found"
        title={t('errors.notFoundTitle')}
        description={t('errors.notFoundDesc')}
        actionLabel={t('common.backHome')}
        onAction={() => navigate('home')}
      />
    </div>
  );
}
