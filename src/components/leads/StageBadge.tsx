import React from 'react';
import { LeadStage } from '@/lib/types/crm';
import { Badge } from '@/components/ui/badge';
import { getStageColor } from '@/lib/stage-colors';

interface StageBadgeProps {
  stage: LeadStage;
  className?: string;
}

export function StageBadge({ stage, className = '' }: StageBadgeProps) {
  const config = getStageColor(stage);

  return (
    <Badge
      variant="outline"
      className={`font-semibold text-xs px-2.5 py-0.5 rounded-full border shadow-2xs inline-flex items-center gap-1.5 ${config.bg} ${config.text} ${config.border} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </Badge>
  );
}
