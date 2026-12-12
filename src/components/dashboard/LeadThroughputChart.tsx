'use client';

import React, { useMemo, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';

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
  const [range, setRange] = useState<'4W' | '8W'>('8W');
  const [flipLeft, setFlipLeft] = useState(false);
  const [flipBottom, setFlipBottom] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 420, damping: 32, mass: 0.5 });
  const smoothY = useSpring(mouseY, { stiffness: 420, damping: 32, mass: 0.5 });

  const visibleData = useMemo(
    () => (range === '4W' ? data.slice(-4) : data),
    [data, range]
  );

  const max = Math.max(...visibleData.map((d) => Math.max(d.opened, d.completed)), 1);
  const niceMax = Math.ceil(max / 15) * 15 || 15;
  const innerW = WIDTH - PAD_LEFT - PAD_RIGHT;
  const innerH = HEIGHT - PAD_TOP - PAD_BOTTOM;

  const points = useMemo(
    () =>
      visibleData.map((d, i) => ({
        x: PAD_LEFT + (visibleData.length > 1 ? (i / (visibleData.length - 1)) * innerW : innerW / 2),
        yOpened: PAD_TOP + innerH - (d.opened / niceMax) * innerH,
        yCompleted: PAD_TOP + innerH - (d.completed / niceMax) * innerH,
        ...d,
      })),
    [visibleData, innerW, innerH, niceMax]
  );

  const smoothPathFor = (key: 'yOpened' | 'yCompleted') => {
    if (points.length === 0) return '';
    if (points.length === 1) return `M${points[0].x.toFixed(1)} ${points[0][key].toFixed(1)}`;
    let d = `M${points[0].x.toFixed(1)} ${points[0][key].toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C${cx} ${p0[key].toFixed(1)}, ${cx} ${p1[key].toFixed(1)}, ${p1.x.toFixed(1)} ${p1[key].toFixed(1)}`;
    }
    return d;
  };

  const areaPathFor = (key: 'yOpened' | 'yCompleted') => {
    if (points.length === 0) return '';
    const baseline = PAD_TOP + innerH;
    return `${smoothPathFor(key)} L${points[points.length - 1].x.toFixed(1)} ${baseline} L${points[0].x.toFixed(1)} ${baseline} Z`;
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(niceMax * f));

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = containerRef.current?.getBoundingClientRect();
    if (!box || !box.width || points.length === 0) return;
    const relX = Math.max(0, Math.min(box.width, e.clientX - box.left));
    const relY = Math.max(0, Math.min(box.height, e.clientY - box.top));
    mouseX.set(relX);
    mouseY.set(relY);
    setFlipLeft(relX > box.width * 0.68);
    setFlipBottom(relY < 75);

    const svgX = (relX / box.width) * WIDTH;
    const clampedX = Math.max(PAD_LEFT, Math.min(WIDTH - PAD_RIGHT, svgX));
    const ratio = (clampedX - PAD_LEFT) / innerW;
    const idx = Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1))));
    setHover(idx);
  };

  const active = hover !== null ? points[hover] : null;

  return (
    <div className="rounded-[22px] bg-card ring-1 ring-black/[0.03] dark:ring-white/[0.06] shadow-card hover:shadow-card-hover transition-shadow duration-300 p-5 sm:p-6 h-full flex flex-col text-foreground">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-foreground">Lead Throughput</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            New leads opened vs. units booked over the last {range === '4W' ? '4' : '8'} weeks.
          </p>
        </div>
        <div className="flex items-center rounded-full bg-muted/80 p-0.5 shrink-0">
          {(['4W', '8W'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setHover(null);
                setRange(r);
              }}
              className={`relative px-2.5 py-1 text-[11px] font-semibold rounded-full transition-colors cursor-pointer ${
                range === r ? 'text-white' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {range === r && (
                <motion.span
                  layoutId="throughputRangePill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-emerald-500 shadow-xs"
                />
              )}
              <span className="relative z-10">{r}</span>
            </button>
          ))}
        </div>
      </div>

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
          <defs>
            <linearGradient id="emeraldAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
            </linearGradient>
          </defs>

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

          {/* completed area fill */}
          <motion.path
            key={`area-${range}`}
            d={areaPathFor('yCompleted')}
            fill="url(#emeraldAreaFill)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
          />

          {/* opened: dotted */}
          <motion.path
            key={`opened-${range}`}
            d={smoothPathFor('yOpened')}
            fill="none"
            className="stroke-muted-foreground/70"
            strokeWidth={2}
            strokeDasharray="4 4"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.0, ease: [0.65, 0, 0.35, 1] }}
          />

          {/* completed: solid emerald */}
          <motion.path
            key={`completed-${range}`}
            d={smoothPathFor('yCompleted')}
            fill="none"
            stroke="#10b981"
            strokeWidth={2.75}
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.0, ease: [0.65, 0, 0.35, 1], delay: 0.1 }}
          />

          {/* hover dots */}
          {active && (
            <>
              <circle cx={active.x} cy={active.yOpened} r={4} className="fill-card stroke-muted-foreground" strokeWidth={2} />
              <circle cx={active.x} cy={active.yCompleted} r={8} fill="#10b981" fillOpacity="0.22" />
              <circle cx={active.x} cy={active.yCompleted} r={4.5} className="fill-card" stroke="#10b981" strokeWidth={2.5} />
            </>
          )}
        </svg>

        {/* smooth mouse-following tooltip */}
        {active && (
          <motion.div
            style={{ x: smoothX, y: smoothY }}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.15 }}
            className="absolute top-0 left-0 z-20 pointer-events-none"
          >
            <div
              className={`rounded-2xl bg-popover/95 backdrop-blur-md text-popover-foreground ring-1 ring-black/[0.06] dark:ring-white/[0.1] px-3.5 py-2.5 text-xs shadow-xl whitespace-nowrap transition-transform duration-150 ${
                flipLeft ? '-translate-x-[calc(100%+14px)]' : 'translate-x-[14px]'
              } ${
                flipBottom ? 'translate-y-[14px]' : '-translate-y-[calc(100%+10px)]'
              }`}
            >
              <p className="font-semibold mb-1.5 text-emerald-600 dark:text-emerald-400">{active.label}</p>
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Opened</span>
                <span className="font-bold">{active.opened}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Booked</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{active.completed}</span>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* x-axis labels */}
      <div className="flex justify-between mt-1.5 px-[2px]">
        {visibleData.map((d) => (
          <span key={d.label} className="text-[10px] text-muted-foreground">
            {d.label}
          </span>
        ))}
      </div>

      {/* legend */}
      <div className="flex items-center gap-4 mt-4">
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-muted-foreground/70" /> Opened
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Units Booked
        </span>
      </div>
    </div>
  );
}
