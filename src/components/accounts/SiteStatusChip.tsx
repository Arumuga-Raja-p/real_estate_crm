import React from 'react';
import { SiteStatus } from '@/lib/types/site-accounts';

export const SITE_STATUS_LABELS: Record<SiteStatus, string> = {
  Active: 'Active',
  'On Hold': 'On hold',
  Completed: 'Completed',
};

const CHIP_CLASS: Record<SiteStatus, string> = { Active: 'Active', 'On Hold': 'Hold', Completed: 'Done' };

export function SiteStatusChip({ status, large }: { status: SiteStatus; large?: boolean }) {
  return (
    <span className={`sa-chip ${CHIP_CLASS[status]}`} style={large ? { fontSize: 13, padding: '4px 12px' } : undefined}>
      {SITE_STATUS_LABELS[status]}
    </span>
  );
}
