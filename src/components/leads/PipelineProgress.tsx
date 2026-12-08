'use client';

import React from 'react';
import { motion } from 'motion/react';
import { LeadStage, LEAD_STAGES } from '@/lib/types/crm';
import { getStageColor } from '@/lib/stage-colors';

const ACTIVE_STAGES = LEAD_STAGES.filter((s) => s !== 'Lost');

interface PipelineProgressProps {
  stage: LeadStage;
}

export function PipelineProgress({ stage }: PipelineProgressProps) {
  if (stage === 'Lost') {
    return (
      <div className="flex items-center gap-2 w-full sm:w-auto">
        <div className="h-1.5 flex-1 sm:w-48 rounded-full bg-muted overflow-hidden">
          <div className="h-full w-full bg-stage-lost/50" />
        </div>
        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider shrink-0">
          Dropped out of pipeline
        </span>
      </div>
    );
  }

  const currentIndex = ACTIVE_STAGES.indexOf(stage);

  return (
    <div className="flex items-center gap-1 w-full sm:w-auto">
      {ACTIVE_STAGES.map((s, i) => {
        const color = getStageColor(s);
        const isPast = i < currentIndex;
        const isCurrent = i === currentIndex;
        return (
          <div key={s} className="flex-1 sm:w-7 h-1.5 rounded-full bg-muted overflow-hidden" title={s}>
            {(isPast || isCurrent) && (
              <motion.div
                className={`h-full rounded-full ${color.dot}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1, opacity: isCurrent ? [0.6, 1, 0.6] : 1 }}
                transition={
                  isCurrent
                    ? { scaleX: { duration: 0.4, ease: [0.16, 1, 0.3, 1] }, opacity: { duration: 1.6, repeat: Infinity } }
                    : { duration: 0.4, ease: [0.16, 1, 0.3, 1], delay: i * 0.04 }
                }
                style={{ transformOrigin: 'left' }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
