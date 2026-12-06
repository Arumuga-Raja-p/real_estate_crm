'use client';

import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';

export interface ThroughputPoint {
  label: string;
  opened: number;
  completed: number;
}

interface LeadThroughputChartProps {
  data: ThroughputPoint[];
}

const WIDTH = 760;
const HEIGHT = 230;
const PAD_LEFT = 34;
const PAD_RIGHT = 10;
const PAD_TOP = 14;
const PAD_BOTTOM = 10;

export function LeadThroughputChart({ data }: LeadThroughputChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const max = Math.max(...data.map((d) => Math.max(d.opened, d.completed)), 1);
  const niceMax = Math.ceil(max / 15) * 15 || 15;
  const innerW = WIDTH - PAD_LEFT - PAD_RIGHT;
  const innerH = HEIGHT - PAD_TOP - PAD_BOTTOM;

  const points = useMemo(
    () =>
      data.map((d, i) => ({
        x: PAD_LEFT + (data.length > 1 ? (i / (data.length - 1)) * innerW : innerW / 2),
        yOpened: PAD_TOP + innerH - (d.opened / niceMax) * innerH,
        yCompleted: PAD_TOP + innerH - (d.completed / niceMax) * innerH,
        ...d,
      })),
    [data, innerW, innerH, niceMax]
  );

  const pathFor = (key: 'yOpened' | 'yCompleted') =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p[key].toFixed(1)}`).join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(niceMax * f));

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = containerRef.current?.getBoundingClientRect();
    if (!box || !box.width) return;
    const ratio = (e.clientX - box.left) / box.width;
    const idx = Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1))));
    setHover(idx);
  };

  const active = hover !== null ? points[hover] : null;
  const tipX = active ? (active.x / WIDTH) * 100 : 0;
  const tipLeft = tipX > 65 ? 'auto' : `${tipX}%`;
  const tipRight = tipX > 65 ? `${100 - tipX}%` : 'auto';

  return (
    <div className="rounded-[22px] bg-card border border-border/60 shadow-2xs p-5 sm:p-6 h-full flex flex-col text-foreground">
      <h2 className="text-[15px] font-semibold text-foreground">Lead Throughput</h2>
      <p className="text-xs text-muted-foreground mt-0.5">
        New leads opened vs. units booked over the last 8 weeks.
      </p>

      <div
        ref={containerRef}
        className="relative mt-5 flex-1 min-h-[160px] select-none"
        onPointerMove={handleMove}
        onPointerLeave={() => setHover(null)}
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="w-full h-full overflow-visible"
          preserveAspectRatio="none"
        >
          {/* y-axis gridlines + labels */}
          {yTicks.map((t) => {
            const y = PAD_TOP + innerH - (t / niceMax) * innerH;
            return (
              <g key={t}>
                <line
                  x1={PAD_LEFT}
                  x2={WIDTH - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  className="stroke-border"
                  strokeDasharray="3 4"
                />
                <text x={0} y={y + 3} fontSize={10} className="fill-muted-foreground">
                  {t}
                </text>
              </g>
            );
          })}

          {/* hover guide line */}
          {active && (
            <line
              x1={active.x}
              x2={active.x}
              y1={PAD_TOP}
              y2={PAD_TOP + innerH}
              className="stroke-border"
              strokeWidth={1}
            />
          )}

          {/* opened: dotted */}
          <motion.path
            d={pathFor('yOpened')}
            fill="none"
            className="stroke-muted-foreground"
            strokeWidth={2}
            strokeDasharray="4 4"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1] }}
          />

          {/* completed: solid */}
          <motion.path
            d={pathFor('yCompleted')}
            fill="none"
            className="stroke-foreground"
            strokeWidth={2.4}
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1], delay: 0.1 }}
          />

          {/* hover dots */}
          {active && (
            <>
              <circle cx={active.x} cy={active.yOpened} r={4} className="fill-card stroke-muted-foreground" strokeWidth={2} />
              <circle cx={active.x} cy={active.yCompleted} r={4} className="fill-card stroke-foreground" strokeWidth={2} />
            </>
          )}
        </svg>

        {/* tooltip */}
        {active && (
          <div
            className="absolute -top-2 -translate-y-full rounded-xl bg-popover text-popover-foreground border border-border px-3.5 py-2.5 text-xs shadow-xl pointer-events-none"
            style={{ left: tipLeft, right: tipRight }}
          >
            <p className="font-semibold mb-1.5">{active.label}</p>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Opened</span>
              <span className="font-bold">{active.opened}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">Completed</span>
              <span className="font-bold">{active.completed}</span>
            </div>
          </div>
        )}
      </div>

      {/* x-axis labels */}
      <div className="flex justify-between mt-1.5 px-[2px]">
        {data.map((d) => (
          <span key={d.label} className="text-[10px] text-muted-foreground">
            {d.label}
          </span>
        ))}
      </div>

      {/* legend */}
      <div className="flex items-center gap-4 mt-4">
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="h-2 w-2 rounded-[2px] bg-muted-foreground" /> Opened
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="h-2 w-2 rounded-[2px] bg-foreground" /> Completed
        </span>
      </div>
    </div>
  );
}
