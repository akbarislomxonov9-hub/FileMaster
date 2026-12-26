import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/formatters';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  children: ReactNode;
}

export function Card({
  interactive = false,
  padding = 'md',
  className,
  children,
  ...rest
}: CardProps) {
  const padMap = {
    none: 'p-0',
    sm: 'p-4',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-8',
  };

  return (
    <div
      className={cn(
        'rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)]',
        padMap[padding],
        interactive &&
          'transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[var(--accent-primary)]/45 hover:bg-[var(--bg-card-hover)] hover:shadow-[var(--shadow-hover)]',
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
