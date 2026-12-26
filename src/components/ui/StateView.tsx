import {
  AlertOctagon,
  FileQuestion,
  FileWarning,
  Inbox,
  KeyRound,
  SearchX,
  UploadCloud,
  WifiOff,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';

export type StateKind =
  | 'not-found'
  | 'server-error'
  | 'network-error'
  | 'empty'
  | 'no-results'
  | 'unsupported-file'
  | 'upload-failed'
  | 'session-expired';

const STATE_ICONS: Record<StateKind, typeof Inbox> = {
  'not-found': FileQuestion,
  'server-error': AlertOctagon,
  'network-error': WifiOff,
  empty: Inbox,
  'no-results': SearchX,
  'unsupported-file': FileWarning,
  'upload-failed': UploadCloud,
  'session-expired': KeyRound,
};

const STATE_COLORS: Record<StateKind, string> = {
  'not-found': 'text-[var(--accent-primary)] bg-[var(--accent-primary)]/10',
  'server-error': 'text-[var(--status-error)] bg-[var(--status-error)]/10',
  'network-error': 'text-[var(--status-warning)] bg-[var(--status-warning)]/10',
  empty: 'text-[var(--accent-secondary)] bg-[var(--accent-secondary)]/10',
  'no-results': 'text-[var(--text-secondary)] bg-[var(--bg-secondary)]',
  'unsupported-file': 'text-[var(--status-warning)] bg-[var(--status-warning)]/10',
  'upload-failed': 'text-[var(--status-error)] bg-[var(--status-error)]/10',
  'session-expired': 'text-[var(--accent-primary)] bg-[var(--accent-primary)]/10',
};

interface StateViewProps {
  kind: StateKind;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryAction?: ReactNode;
}

export function StateView({
  kind,
  title,
  description,
  actionLabel,
  onAction,
  secondaryAction,
}: StateViewProps) {
  const Icon = STATE_ICONS[kind];

  return (
    <div className="flex flex-col items-center justify-center text-center rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-12 sm:py-16">
      <div
        className={`flex h-14 w-14 items-center justify-center rounded-[16px] ${STATE_COLORS[kind]}`}
      >
        <Icon className="h-7 w-7" />
      </div>
      <h3 className="mt-5 font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)] tracking-tight">
        {title}
      </h3>
      <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)] leading-relaxed">
        {description}
      </p>
      {(actionLabel || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <Button variant="primary" size="md" onClick={onAction}>
              {actionLabel}
            </Button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
