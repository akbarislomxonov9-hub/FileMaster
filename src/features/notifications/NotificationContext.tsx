import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { NotificationItem, NotificationType } from '../../types';

interface NotificationContextValue {
  notifications: NotificationItem[];
  notify: (params: {
    type: NotificationType;
    title: string;
    message?: string;
    duration?: number;
  }) => void;
  dismiss: (id: string) => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({
      type,
      title,
      message,
      duration = 4200,
    }: {
      type: NotificationType;
      title: string;
      message?: string;
      duration?: number;
    }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: NotificationItem = { id, type, title, message, duration };
      setNotifications((prev) => [item, ...prev].slice(0, 4));

      if (duration > 0) {
        window.setTimeout(() => {
          dismiss(id);
        }, duration);
      }
    },
    [dismiss]
  );

  return (
    <NotificationContext.Provider value={{ notifications, notify, dismiss }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
