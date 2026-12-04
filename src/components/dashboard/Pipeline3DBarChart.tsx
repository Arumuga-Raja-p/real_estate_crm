'use client';

import React from 'react';
import { LeadStage } from '@/lib/types/crm';

export interface Pipeline3DBarDatum {
  stage: LeadStage;
  count: number;
  color: string;
}

interface Pipeline3DBarChartProps {
  data: Pipeline3DBarDatum[];
  selected: LeadStage;
  onSelect: (stage: LeadStage) => void;
}

const MAX_BAR_HEIGHT = 150;
const DEPTH = 9;

export function Pipeline3DBarChart({ data, selected, onSelect }: Pipeline3DBarChartProps) {
  const max = Math.max(...data.map((d) => d.count), 1);

  return (
    <div
      className="flex items-end justify-between gap-2 sm:gap-4 px-3"
      style={{ height: MAX_BAR_HEIGHT + 70, perspective: 700 }}
    >
      {data.map((d) => {
        const height = Math.max((d.count / max) * MAX_BAR_HEIGHT, d.count > 0 ? 12 : 5);
        const isSelected = d.stage === selected;

        return (
          <button
            key={d.stage}
            type="button"
            onClick={() => onSelect(d.stage)}
            className="group flex flex-1 min-w-0 flex-col items-center gap-2 cursor-pointer"
          >
            <span
              className={`text-xs font-bold tabular-nums transition-colors ${
                isSelected ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'
              }`}
            >
              {d.count}
            </span>

            <div
              className="relative transition-transform duration-300 ease-out group-hover:-translate-y-1.5"
              style={{ width: 'min(34px, 70%)', height }}
            >
              {/* Front face */}
              <div
                className="absolute inset-0 rounded-[2px]"
                style={{
                  backgroundColor: d.color,
                  opacity: isSelected ? 1 : 0.72,
                  boxShadow: isSelected ? `0 8px 16px -6px ${d.color}aa` : 'none',
                  transition: 'opacity 200ms, box-shadow 200ms',
                }}
              />
              {/* Top face (3D illusion) */}
              <div
                className="absolute left-0 w-full origin-bottom-left [transform:skewX(-42deg)]"
                style={{
                  top: -DEPTH,
                  height: DEPTH,
                  backgroundColor: d.color,
                  filter: 'brightness(1.5)',
                  opacity: isSelected ? 1 : 0.72,
                }}
              />
              {/* Side face (3D illusion) */}
              <div
                className="absolute top-0 left-full h-full origin-top-left [transform:skewY(-42deg)]"
                style={{
                  width: DEPTH,
                  backgroundColor: d.color,
                  filter: 'brightness(0.6)',
                  opacity: isSelected ? 1 : 0.72,
                }}
              />
            </div>

            <span
              className={`text-[10px] font-semibold text-center leading-tight transition-colors ${
                isSelected ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'
              }`}
            >
              {d.stage}
            </span>
          </button>
        );
      })}
    </div>
  );
}
