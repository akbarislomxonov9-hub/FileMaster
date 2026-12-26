import { ArrowUpRight, Star } from 'lucide-react';
import { useLanguage } from '../../features/language/LanguageContext';
import { useNavigation } from '../../features/navigation/NavigationContext';
import type { ToolDefinition } from '../../types';
import { DynamicIcon } from '../../utils/icons';
import { Card } from './Card';

const HUE_CLASSES: Record<ToolDefinition['accentHue'], string> = {
  violet: 'text-[#7965FF] bg-[#7965FF]/12',
  cyan: 'text-[#35C8FF] bg-[#35C8FF]/12',
  emerald: 'text-[#30D69A] bg-[#30D69A]/12',
  amber: 'text-[#FFB84D] bg-[#FFB84D]/12',
  rose: 'text-[#FF647C] bg-[#FF647C]/12',
};

interface ToolCardProps {
  tool: ToolDefinition;
  compact?: boolean;
}

export function ToolCard({ tool, compact = false }: ToolCardProps) {
  const { t } = useLanguage();
  const { navigate, favorites, toggleFavorite } = useNavigation();
  const isFav = favorites.includes(tool.id);

  return (
    <Card
      interactive
      padding={compact ? 'sm' : 'md'}
      onClick={() => navigate('tool-detail', { toolSlug: tool.slug })}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate('tool-detail', { toolSlug: tool.slug });
        }
      }}
      className="group flex flex-col h-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-[12px] shrink-0 transition-transform duration-200 group-hover:scale-105 ${HUE_CLASSES[tool.accentHue]}`}
        >
          <DynamicIcon name={tool.iconName} className="h-5 w-5" />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(tool.id);
            }}
            aria-label={isFav ? t('common.removeFromFavorites') : t('common.addToFavorites')}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-[9px] transition-colors cursor-pointer ${
              isFav
                ? 'text-[#FFB84D] bg-[#FFB84D]/12'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
            }`}
          >
            <Star className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
          </button>
          <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-primary)]" />
        </div>
      </div>

      <div className="mt-4 flex-1">
        <h3 className="font-display text-[15px] sm:text-base font-semibold text-[var(--text-primary)] leading-snug tracking-tight">
          {t(tool.nameKey)}
        </h3>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-2">
          {t(tool.descriptionKey)}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span className="truncate font-mono-tabular">
          {tool.formats.slice(0, compact ? 3 : 4).join(' · ')}
        </span>
        <span
          className={`shrink-0 whitespace-nowrap font-medium ${
            tool.status === 'active'
              ? 'text-[var(--status-success)]'
              : 'text-[var(--accent-primary)]'
          }`}
        >
          {tool.status === 'active' ? t('common.openTool') : t('common.comingSoon')}
        </span>
      </div>
    </Card>
  );
}
