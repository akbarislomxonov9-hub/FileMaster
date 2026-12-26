import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useNotifications } from '../../features/notifications/NotificationContext';
import type { NotificationType } from '../../types';

const ICON_MAP: Record<NotificationType, typeof Info> = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const COLOR_MAP: Record<NotificationType, string> = {
  success: 'text-[var(--status-success)]',
  error: 'text-[var(--status-error)]',
  warning: 'text-[var(--status-warning)]',
  info: 'text-[var(--accent-secondary)]',
};

export function NotificationCenter() {
  const { notifications, dismiss } = useNotifications();

  return (
    <div
      className="fixed top-20 right-4 left-4 sm:left-auto sm:w-[360px] z-[60] flex flex-col gap-2.5 pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {notifications.map((item) => {
          const Icon = ICON_MAP[item.type];
          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, x: 24, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto flex items-start gap-3 rounded-[14px] bg-[var(--bg-card)] border border-[var(--border-subtle)] px-4 py-3.5 shadow-xl"
            >
              <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${COLOR_MAP[item.type]}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[var(--text-primary)] leading-snug">
                  {item.title}
                </p>
                {item.message && (
                  <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                    {item.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer p-0.5 rounded-md"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
