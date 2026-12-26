import type { ReactNode } from 'react';

export function PageTransition({
  children,
  routeKey,
}: {
  children: ReactNode;
  routeKey: string;
}) {
  return (
    <div key={routeKey} className="w-full animate-in fade-in duration-150">
      {children}
    </div>
  );
}
