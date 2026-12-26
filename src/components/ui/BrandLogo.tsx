import { cn } from '../../utils/formatters';

interface LogoProps {
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandLogo({ showText = true, size = 'md', className }: LogoProps) {
  const iconDims =
    size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-14 w-14' : 'h-8 w-8';
  const textClass =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-[17px]';

  return (
    <span className={cn('inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap', className)}>
      <span
        className={cn(
          'relative inline-flex items-center justify-center rounded-[10px] overflow-hidden bg-[#101522] border border-white/15 shrink-0',
          iconDims
        )}
      >
        <svg
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className="h-full w-full p-1.5"
        >
          <defs>
            <linearGradient id="fmLogoGrad" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7965FF" />
              <stop offset="100%" stopColor="#35C8FF" />
            </linearGradient>
          </defs>
          <rect
            x="5"
            y="8"
            width="17"
            height="22"
            rx="3.5"
            fill="url(#fmLogoGrad)"
            fillOpacity="0.3"
            stroke="url(#fmLogoGrad)"
            strokeWidth="1.75"
          />
          <rect
            x="12"
            y="5"
            width="19"
            height="23"
            rx="3.5"
            fill="#151C2B"
            stroke="url(#fmLogoGrad)"
            strokeWidth="1.9"
          />
          <path
            d="M17 13H26M17 18H23.5M17 23H20.5"
            stroke="#F5F7FF"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </span>
      {showText && (
        <span className={cn('font-display font-bold tracking-tight text-[var(--text-primary)]', textClass)}>
          FileMaster <span className="text-[var(--accent-primary)]">Pro</span>
        </span>
      )}
    </span>
  );
}
