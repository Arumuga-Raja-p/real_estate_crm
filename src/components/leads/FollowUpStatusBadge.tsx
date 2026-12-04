import React from 'react';
import { FollowUpStatus } from '@/lib/types/crm';
import { Badge } from '@/components/ui/badge';

interface FollowUpStatusBadgeProps {
  status: FollowUpStatus;
  className?: string;
}

const STATUS_CONFIG: Record<FollowUpStatus, { bg: string; text: string; border: string }> = {
  Pending: {
    bg: 'bg-amber-50 dark:bg-amber-950/60',
    text: 'text-amber-800 dark:text-amber-300',
    border: 'border-amber-200 dark:border-amber-900',
  },
  Completed: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/60',
    text: 'text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-900',
  },
  Rescheduled: {
    bg: 'bg-sky-50 dark:bg-sky-950/60',
    text: 'text-sky-700 dark:text-sky-300',
    border: 'border-sky-200 dark:border-sky-900',
  },
  Cancelled: {
    bg: 'bg-muted',
    text: 'text-muted-foreground',
    border: 'border-border',
  },
};

export function FollowUpStatusBadge({ status, className = '' }: FollowUpStatusBadgeProps) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.Pending;
  return (
    <Badge
      variant="outline"
      className={`font-semibold text-[10px] px-2 py-0 rounded-full border ${config.bg} ${config.text} ${config.border} ${className}`}
    >
      {status}
    </Badge>
  );
}
