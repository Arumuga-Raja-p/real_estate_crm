import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A placeholder block with a soft shimmer. Size it with className. */
function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden="true" data-slot="skeleton" className={cn('skeleton', className)} style={style} />;
}

/**
 * Wraps a skeleton layout so screen readers hear "Loading …" once, instead
 * of a pile of empty blocks.
 */
function LoadingRegion({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Small spinner for buttons and inline "refreshing" hints. */
function Spinner({ className }: { className?: string }) {
  return <Loader2 aria-hidden="true" className={cn('spinner size-4 shrink-0 animate-spin', className)} />;
}

export { Skeleton, LoadingRegion, Spinner };
