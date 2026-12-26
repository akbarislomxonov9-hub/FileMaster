import { cn } from '../../utils/formatters';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('fm-skeleton rounded-[10px]', className)} aria-hidden="true" />;
}

export function CardSkeleton() {
  return (
    <div className="rounded-[18px] bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-10 w-10 rounded-[12px]" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <Skeleton className="h-3.5 w-1/3" />
    </div>
  );
}

export function TextSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          className={cn('h-4', idx === lines - 1 ? 'w-3/5' : 'w-full')}
        />
      ))}
    </div>
  );
}

export function ImagePreviewSkeleton() {
  return <Skeleton className="aspect-[16/9] w-full rounded-[16px]" />;
}

export function FileListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[var(--border-subtle)] rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Skeleton className="h-8 w-8 rounded-[8px] shrink-0" />
            <Skeleton className="h-4 w-44 max-w-[60%]" />
          </div>
          <Skeleton className="h-4 w-14 hidden sm:block" />
          <Skeleton className="h-4 w-20 hidden md:block" />
          <Skeleton className="h-8 w-16 rounded-[8px]" />
        </div>
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="flex items-center gap-3.5">
      <Skeleton className="h-12 w-12 rounded-full shrink-0" />
      <div className="space-y-2 flex-1 min-w-0">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3.5 w-48 max-w-full" />
      </div>
    </div>
  );
}
