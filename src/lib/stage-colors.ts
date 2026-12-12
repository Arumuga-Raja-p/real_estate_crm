import { LeadStage } from '@/lib/types/crm';

export interface StageColorConfig {
  /** Tailwind bg utility for soft/tinted badge backgrounds */
  bg: string;
  /** Tailwind text utility */
  text: string;
  /** Tailwind border utility */
  border: string;
  /** Tailwind bg utility for solid dots/indicators */
  dot: string;
  /** CSS var reference for SVG stroke/fill where Tailwind classes don't apply */
  cssVar: string;
  label: string;
}

export const STAGE_COLORS: Record<LeadStage, StageColorConfig> = {
  New: {
    bg: 'bg-stage-new/10',
    text: 'text-stage-new',
    border: 'border-stage-new/30',
    dot: 'bg-stage-new',
    cssVar: 'var(--stage-new)',
    label: 'New Lead',
  },
  Contacted: {
    bg: 'bg-stage-contacted/10',
    text: 'text-stage-contacted',
    border: 'border-stage-contacted/30',
    dot: 'bg-stage-contacted',
    cssVar: 'var(--stage-contacted)',
    label: 'Contacted',
  },
  'Site Visit': {
    bg: 'bg-stage-site-visit/10',
    text: 'text-stage-site-visit',
    border: 'border-stage-site-visit/30',
    dot: 'bg-stage-site-visit',
    cssVar: 'var(--stage-site-visit)',
    label: 'Site Visit',
  },
  Interested: {
    bg: 'bg-stage-interested/10',
    text: 'text-stage-interested',
    border: 'border-stage-interested/30',
    dot: 'bg-stage-interested',
    cssVar: 'var(--stage-interested)',
    label: 'Interested',
  },
  Negotiation: {
    bg: 'bg-stage-negotiation/10',
    text: 'text-stage-negotiation',
    border: 'border-stage-negotiation/30',
    dot: 'bg-stage-negotiation',
    cssVar: 'var(--stage-negotiation)',
    label: 'Negotiation',
  },
  Booked: {
    bg: 'bg-stage-booked/10',
    text: 'text-stage-booked',
    border: 'border-stage-booked/30',
    dot: 'bg-stage-booked',
    cssVar: 'var(--stage-booked)',
    label: 'Booked Deal',
  },
  Lost: {
    bg: 'bg-muted',
    text: 'text-muted-foreground',
    border: 'border-border',
    dot: 'bg-stage-lost',
    cssVar: 'var(--stage-lost)',
    label: 'Lost',
  },
};

export function getStageColor(stage: LeadStage): StageColorConfig {
  return STAGE_COLORS[stage] || STAGE_COLORS.New;
}
