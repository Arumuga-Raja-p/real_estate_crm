import React from 'react';
import { FollowUpStatus } from '@/lib/types/crm';
import { Badge } from '@/components/ui/badge';

interface FollowUpStatusBadgeProps {
  status: FollowUpStatus;
  className?: string;
}

const STATUS_CONFIG: Record<FollowUpStatus, { bg: string; text: string; border: string }> = {
  Pending: {
    bg: 'bg-warning/15',
    text: 'text-warning',
    border: 'border-warning/30',
  },
  Completed: {
    bg: 'bg-success/10',
    text: 'text-success',
    border: 'border-success/30',
  },
  Rescheduled: {
    bg: 'bg-info/10',
    text: 'text-info',
    border: 'border-info/30',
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
