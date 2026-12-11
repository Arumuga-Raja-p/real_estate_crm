import React from 'react';
import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// Content-shaped loading layouts shared by every page. Each one mirrors the
// page it stands in for (same grid, card count and table columns), so the
// page doesn't jump when the data arrives.

const WIDTHS = ['72%', '55%', '84%', '63%', '48%', '77%', '58%', '68%'];
const width = (i: number) => WIDTHS[i % WIDTHS.length];

export function PageHeaderSkeleton({ actions = 2 }: { actions?: number }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56 rounded-xl" />
        <Skeleton className="h-4 w-80 max-w-full rounded-lg" />
      </div>
      {actions > 0 && (
        <div className="flex items-center gap-2.5">
          {Array.from({ length: actions }).map((_, i) => (
            <Skeleton key={i} className={cn('h-10 rounded-full', i === actions - 1 ? 'w-32' : 'w-28')} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Row of KPI stat cards, matching the 2/4-col card grids used on list pages. */
export function KpiRowSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  const cols = count === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'lg:grid-cols-4';
  return (
    <div className={cn('grid grid-cols-2 gap-3', cols, className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex h-20 items-center gap-3 rounded-[20px] bg-card p-3.5 shadow-card">
          <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-4 w-14 rounded" />
            <Skeleton className="h-2.5 w-24 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A table card: optional toolbar, a header row and body rows with one cell per column. */
export function TableSkeleton({
  columns,
  rows = 6,
  toolbar = true,
  className,
}: {
  /** Relative widths of the columns (fr units), e.g. [2, 1, 1]. */
  columns: number[];
  rows?: number;
  toolbar?: boolean;
  className?: string;
}) {
  const template = columns.map((c) => `${c}fr`).join(' ');
  return (
    <div className={cn('overflow-hidden rounded-lg border border-border bg-card shadow-2xs', className)}>
      {toolbar && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border/70 p-3">
          <Skeleton className="h-9 w-64 max-w-full rounded-md" />
          <Skeleton className="h-9 w-24 rounded-md" />
          <Skeleton className="h-9 w-24 rounded-md" />
        </div>
      )}
      <div className="overflow-x-auto">
        <div style={{ minWidth: columns.length * 90 }}>
          <div className="grid gap-4 border-b border-border/70 bg-muted/30 px-4 py-3" style={{ gridTemplateColumns: template }}>
            {columns.map((_, c) => <Skeleton key={c} className="h-3 rounded" style={{ width: c === 0 ? '50%' : '65%' }} />)}
          </div>
          {Array.from({ length: rows }).map((_, r) => (
            <div key={r} className="grid items-center gap-4 border-b border-border/50 px-4 py-3.5 last:border-b-0" style={{ gridTemplateColumns: template }}>
              {columns.map((_, c) =>
                c === 0 ? (
                  <div key={c} className="space-y-1.5">
                    <Skeleton className="h-3.5 rounded" style={{ width: width(r) }} />
                    <Skeleton className="h-2.5 rounded" style={{ width: '40%' }} />
                  </div>
                ) : (
                  <Skeleton key={c} className="h-3 rounded" style={{ width: width(r + c) }} />
                )
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Grid of cards (projects, property units). */
export function CardGridSkeleton({ count = 6, className }: { count?: number; className?: string }) {
  return (
    <div className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-40 space-y-2.5 rounded-[18px] bg-card p-4 shadow-card">
          <Skeleton className="h-4 rounded" style={{ width: width(i) }} />
          <Skeleton className="h-3 w-1/2 rounded" />
          <Skeleton className="mt-2 h-16 w-full rounded-lg" />
        </div>
      ))}
    </div>
  );
}

/** List rows: round avatar, two lines of text and a badge (team, timelines). */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border/60">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 rounded" style={{ width: `calc(${width(i)} * 0.5)` }} />
            <Skeleton className="h-2.5 w-40 max-w-full rounded" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-8 w-8 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

/** A form card: header, then label + input pairs in two columns, then a button. */
export function FormCardSkeleton({ fields = 4, avatar = false }: { fields?: number; avatar?: boolean }) {
  return (
    <div className="space-y-5 rounded-[20px] bg-card p-5 shadow-card sm:p-6">
      <div className="space-y-2">
        <Skeleton className="h-5 w-44 rounded" />
        <Skeleton className="h-3 w-72 max-w-full rounded" />
      </div>
      {avatar && (
        <div className="flex items-center gap-4">
          <Skeleton className="h-16 w-16 rounded-full" />
          <div className="flex gap-2">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-9 w-9 rounded-full" />)}
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-24 rounded" />
            <Skeleton className="h-10 w-full rounded-md" />
          </div>
        ))}
      </div>
      <Skeleton className="h-10 w-44 rounded-lg" />
    </div>
  );
}

/** Kanban board: one column per stage with a few cards each. */
export function KanbanSkeleton({ columns = 7 }: { columns?: number }) {
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {Array.from({ length: columns }).map((_, c) => (
        <div key={c} className="w-72 shrink-0 space-y-3 rounded-2xl bg-muted/30 p-3">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-24 rounded" />
            <Skeleton className="h-5 w-8 rounded-full" />
          </div>
          {Array.from({ length: 3 - (c % 2) }).map((_, i) => (
            <div key={i} className="space-y-2 rounded-xl bg-card p-3 shadow-card">
              <Skeleton className="h-3.5 rounded" style={{ width: width(c + i) }} />
              <Skeleton className="h-2.5 w-1/2 rounded" />
              <div className="flex gap-2 pt-1">
                <Skeleton className="h-5 w-14 rounded-full" />
                <Skeleton className="h-5 w-10 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Calendar body: month grid (2 cols) and day panel (1 col). The page keeps its real toolbar. */
export function CalendarSkeleton() {
  return (
    <LoadingRegion label="Loading calendar" className="grid gap-4 lg:grid-cols-3">
      <div className="rounded-[20px] bg-card p-4 shadow-card lg:col-span-2">
        <div className="mb-3 grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="mx-auto h-3 w-8 rounded" />)}
        </div>
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 35 }).map((_, i) => (
            <div key={i} className="h-20 space-y-1.5 rounded-lg border border-border/50 p-1.5">
              <Skeleton className="h-3 w-5 rounded" />
              {i % 4 === 1 && <Skeleton className="h-3 w-full rounded" />}
              {i % 6 === 3 && <Skeleton className="h-3 w-3/4 rounded" />}
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-3 rounded-[20px] bg-card p-4 shadow-card">
        <Skeleton className="h-5 w-36 rounded" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-1.5 rounded-xl border border-border/50 p-3">
            <Skeleton className="h-3.5 rounded" style={{ width: width(i) }} />
            <Skeleton className="h-2.5 w-1/2 rounded" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}

/** Overview dashboard: header, focus strip, 4 KPIs, chart + donut/bookings, follow-ups table. */
export function DashboardSkeleton() {
  return (
    <LoadingRegion label="Loading dashboard" className="space-y-6">
      <PageHeaderSkeleton />
      <Skeleton className="h-14 w-full rounded-[20px]" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex h-32 flex-col justify-between rounded-[20px] bg-card p-5 shadow-card">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-28 rounded" />
              <Skeleton className="h-9 w-9 rounded-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-7 w-24 rounded-lg" />
              <Skeleton className="h-3 w-36 rounded" />
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-7">
        <div className="flex h-80 flex-col justify-between rounded-[22px] bg-card p-6 shadow-card lg:col-span-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-36 rounded" />
            <Skeleton className="h-3 w-64 rounded" />
          </div>
          <div className="flex h-48 items-end gap-2">
            {[40, 65, 50, 80, 60, 90, 70, 55, 75, 45, 85, 62].map((h, i) => (
              <Skeleton key={i} className="flex-1 rounded-t-md" style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>
        <div className="space-y-4 lg:col-span-3">
          <div className="flex items-center gap-6 rounded-[22px] bg-card p-6 shadow-card">
            <Skeleton className="h-28 w-28 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2.5">
              <Skeleton className="h-3 w-full rounded" />
              <Skeleton className="h-3 w-4/5 rounded" />
              <Skeleton className="h-3 w-3/5 rounded" />
            </div>
          </div>
          <div className="space-y-3 rounded-[22px] bg-card p-6 shadow-card">
            <Skeleton className="h-4 w-40 rounded" />
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-3 rounded" style={{ width: width(i) }} />)}
          </div>
        </div>
      </div>
      <TableSkeleton columns={[2, 1, 1, 1, 1]} rows={4} toolbar={false} />
    </LoadingRegion>
  );
}

/** Reports (team and per-employee): filter bar, 4 KPIs, comparison table. */
export function ReportSkeleton({ columns = [2, 1, 1, 1, 1, 1, 1, 1, 1] }: { columns?: number[] }) {
  return (
    <LoadingRegion label="Loading report" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-[20px] bg-card p-3 shadow-card">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9 w-24 rounded-full" />)}
        <div className="flex-1" />
        <Skeleton className="h-9 w-36 rounded-lg" />
      </div>
      <KpiRowSkeleton />
      <TableSkeleton columns={columns} rows={6} toolbar={false} />
    </LoadingRegion>
  );
}

/** Lead detail: status strip, overview card (1 col) beside notes (2 cols), timeline. */
export function LeadDetailSkeleton() {
  return (
    <LoadingRegion label="Loading lead" className="space-y-5">
      <PageHeaderSkeleton />
      <div className="flex flex-wrap items-center gap-3 rounded-[20px] bg-card p-4 shadow-card">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-4 w-40 rounded" />
        <div className="flex-1" />
        <Skeleton className="h-4 w-32 rounded" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 rounded-[20px] bg-card p-5 shadow-card">
          <div className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-2/3 rounded" />
              <Skeleton className="h-3 w-1/2 rounded" />
            </div>
          </div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-2.5 w-20 rounded" />
              <Skeleton className="h-4 rounded" style={{ width: width(i) }} />
            </div>
          ))}
        </div>
        <div className="space-y-4 lg:col-span-2">
          <div className="space-y-2.5 rounded-[20px] bg-card p-5 shadow-card">
            <Skeleton className="h-4 w-32 rounded" />
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-3 rounded" style={{ width: width(i + 2) }} />)}
          </div>
          <div className="space-y-3 rounded-[20px] bg-card p-5 shadow-card">
            <Skeleton className="h-4 w-28 rounded" />
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-9 w-28 rounded-lg" />
          </div>
        </div>
      </div>
      <div className="rounded-[20px] bg-card p-5 shadow-card">
        <Skeleton className="mb-2 h-4 w-36 rounded" />
        <ListSkeleton rows={4} />
      </div>
    </LoadingRegion>
  );
}

/** Inventory: header, category tabs, project cards, filter bar, unit grid. */
export function PropertiesSkeleton() {
  return (
    <LoadingRegion label="Loading inventory" className="space-y-5 sm:space-y-6">
      <PageHeaderSkeleton />
      <div className="flex gap-2 overflow-hidden">
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-9 w-28 shrink-0 rounded-full" />)}
      </div>
      <CardGridSkeleton count={3} className="xl:grid-cols-3" />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-64 max-w-full rounded-md" />
        <Skeleton className="h-9 w-32 rounded-md" />
        <Skeleton className="h-9 w-32 rounded-md" />
      </div>
      <CardGridSkeleton count={8} />
    </LoadingRegion>
  );
}

/** Profile: form card with avatar presets, then three small stat cards. */
export function ProfileSkeleton() {
  return (
    <LoadingRegion label="Loading profile" className="mx-auto max-w-4xl space-y-5">
      <FormCardSkeleton fields={4} avatar />
      <KpiRowSkeleton count={3} />
    </LoadingRegion>
  );
}
