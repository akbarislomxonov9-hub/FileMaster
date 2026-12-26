import { Check, Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../utils/formatters';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  loadingText?: string;
  success?: boolean;
  successText?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  success = false,
  successText,
  leftIcon,
  rightIcon,
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white shadow-sm hover:shadow-[0_6px_20px_rgba(121,101,255,0.28)]',
    secondary:
      'bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
    outline:
      'bg-transparent border border-[var(--border-strong)] hover:border-[var(--accent-primary)] text-[var(--text-primary)] hover:bg-[var(--accent-primary)]/5',
    ghost:
      'bg-transparent hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
    danger:
      'bg-[var(--status-error)]/12 hover:bg-[var(--status-error)]/20 text-[var(--status-error)] border border-[var(--status-error)]/25',
  };

  const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'h-9 px-3.5 text-xs gap-1.5 rounded-[10px]',
    md: 'h-10 px-4.5 text-sm gap-2 rounded-[12px]',
    lg: 'h-12 px-6 text-sm font-semibold gap-2.5 rounded-[13px]',
  };

  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={cn(
        'inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 cursor-pointer select-none',
        'transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98]',
        'disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...rest}
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>{loadingText || children}</span>
        </>
      ) : success ? (
        <>
          <Check className="h-4 w-4 text-[var(--status-success)] shrink-0" />
          <span>{successText || children}</span>
        </>
      ) : (
        <>
          {leftIcon && <span className="shrink-0">{leftIcon}</span>}
          <span>{children}</span>
          {rightIcon && <span className="shrink-0">{rightIcon}</span>}
        </>
      )}
    </button>
  );
}
