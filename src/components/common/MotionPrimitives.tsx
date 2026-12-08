'use client';

import React from 'react';
import { motion } from 'motion/react';

export const EXPO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function StaggerGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.06,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.5, ease: EXPO_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Row of KPI-style stat card skeletons, matching the 2/4-col card grids used on list pages. */
export function KpiRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-pulse">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-20 rounded-[20px] bg-card shadow-card p-3.5 flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-muted/80 shrink-0" />
          <div className="flex-1 space-y-1.5 min-w-0">
            <div className="h-4 w-12 rounded bg-muted/90" />
            <div className="h-2.5 w-20 rounded bg-muted/60" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Skeleton for a table/list block (search bar + rows), matching LeadTable/bookings/reports tables. */
export function TableBlockSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="rounded-lg border border-border bg-card shadow-2xs p-4 space-y-3 animate-pulse">
      <div className="h-9 w-full rounded-md bg-muted/60" />
      <div className="space-y-2.5 pt-1">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 w-full rounded-md bg-muted/40" />
        ))}
      </div>
    </div>
  );
}

/** Skeleton for a card grid (property units, inventory tiles). */
export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 animate-pulse">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-40 rounded-[18px] bg-card shadow-card p-4 space-y-2.5">
          <div className="h-4 w-2/3 rounded bg-muted/80" />
          <div className="h-3 w-1/2 rounded bg-muted/60" />
          <div className="h-16 w-full rounded-lg bg-muted/40 mt-2" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header action bar skeleton */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-xl bg-muted/80" />
          <div className="h-4 w-80 max-w-full rounded-lg bg-muted/60" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-28 rounded-full bg-muted/70" />
          <div className="h-10 w-32 rounded-full bg-success/20" />
        </div>
      </div>

      {/* 4 KPI Card Skeletons */}
      <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-32 rounded-[20px] bg-card shadow-card p-5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-28 rounded bg-muted/80" />
              <div className="h-9 w-9 rounded-full bg-success/15" />
            </div>
            <div className="space-y-2">
              <div className="h-7 w-24 rounded-lg bg-muted/90" />
              <div className="h-3 w-36 rounded bg-muted/60" />
            </div>
          </div>
        ))}
      </div>

      {/* Charts Skeleton */}
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-7">
        <div className="lg:col-span-4 h-72 rounded-[22px] bg-card shadow-card p-6 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="h-4 w-36 rounded bg-muted/80" />
            <div className="h-3 w-64 rounded bg-muted/60" />
          </div>
          <div className="h-44 w-full rounded-xl bg-muted/40" />
        </div>
        <div className="lg:col-span-3 h-72 rounded-[22px] bg-card shadow-card p-6 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="h-4 w-40 rounded bg-muted/80" />
            <div className="h-3 w-48 rounded bg-muted/60" />
          </div>
          <div className="flex items-center gap-6 my-auto">
            <div className="h-28 w-28 rounded-full bg-muted/60 shrink-0" />
            <div className="flex-1 space-y-2.5">
              <div className="h-3 w-full rounded bg-muted/70" />
              <div className="h-3 w-4/5 rounded bg-muted/60" />
              <div className="h-3 w-3/5 rounded bg-muted/50" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
