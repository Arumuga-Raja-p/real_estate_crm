'use client';

import React, { useState } from 'react';
import { ProjectSummary } from '@/lib/crm-service';
import { PropertyUnit } from '@/lib/types/crm';
import { priceRange, projectStatusLine } from '@/lib/inventory-format';

/** Drawn stand-in for a project with no photo yet: never a stock photo. */
export function ProjectPhotoPlaceholder({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-primary/10 text-primary">
      <svg
        width={compact ? 64 : 112}
        height={compact ? 52 : 90}
        viewBox="0 0 120 96"
        fill="none"
        stroke="currentColor"
        strokeWidth={compact ? 3 : 2.5}
        aria-hidden="true"
      >
        <path d="M8 92h104" />
        <rect x="22" y="22" width="34" height="70" />
        <rect x="64" y="40" width="34" height="52" />
        {!compact && (
          <path d="M30 34h6M42 34h6M30 46h6M42 46h6M30 58h6M42 58h6M30 70h6M42 70h6M72 52h6M84 52h6M72 64h6M84 64h6M72 76h6M84 76h6" />
        )}
      </svg>
      {!compact && <span className="text-xs font-medium">No photo yet</span>}
    </div>
  );
}

/**
 * A project's photo from its image URL. Falls back to the drawn placeholder
 * when there is no URL or the link does not load.
 */
export function ProjectPhoto({ src, compact = false, alt = '' }: { src?: string | null; compact?: boolean; alt?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) return <ProjectPhotoPlaceholder compact={compact} />;
  return (
    // Image URLs can point at any host, so a plain img rather than next/image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className="h-full w-full object-cover"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
    />
  );
}

interface ProjectGalleryCardProps {
  project: ProjectSummary;
  units: PropertyUnit[];
  onOpen: () => void;
  /** Only passed in admin manage mode. */
  onEdit?: () => void;
}

export function ProjectGalleryCard({ project, units, onOpen, onEdit }: ProjectGalleryCardProps) {
  const available = units.filter((u) => u.status === 'Available');
  const range = priceRange(available);
  const pill = units.length === 0 ? 'No units yet' : available.length === 0 ? 'Sold out' : `${available.length} of ${units.length} left`;
  const types = Array.from(new Set(units.map((u) => u.type))).sort();
  const place = [project.location, project.city].filter(Boolean).join(', ');

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl ring-1 ring-black/[0.03] dark:ring-white/[0.06] bg-card shadow-card hover:shadow-card-hover transition-all duration-300 hover:-translate-y-0.5">
      <div className="relative aspect-[3/2] overflow-hidden">
        <ProjectPhoto src={project.featured_image} />
        <span className="absolute left-3.5 bottom-3.5 rounded-full bg-card px-3 py-1 text-xs font-semibold text-foreground tabular-nums shadow-md">
          {pill}
        </span>
      </div>

      <div className="flex flex-col gap-1 px-4.5 pt-4 pb-4.5">
        <h3 className="text-lg font-bold leading-snug text-foreground">{project.name}</h3>
        {place && <p className="text-sm text-muted-foreground">{place}</p>}
        <p className="text-sm text-muted-foreground">{projectStatusLine(project)}</p>
        <p className="mt-1 mb-1.5 text-sm font-semibold text-foreground tabular-nums">
          {units.length === 0 ? 'Prices once units are added' : range ?? 'Every unit is booked'}
        </p>
        {types.map((type) => {
          const all = units.filter((u) => u.type === type);
          const left = all.filter((u) => u.status === 'Available').length;
          return (
            <div key={type} className="grid grid-cols-[5.25rem_1fr_4rem] items-center gap-2.5 text-[13px] tabular-nums">
              <span className="font-semibold text-foreground">{type}</span>
              <span className="h-2 overflow-hidden rounded bg-muted-foreground/20">
                <span className="block h-full bg-primary" style={{ width: `${Math.round((left / all.length) * 100)}%` }} />
              </span>
              <span className="text-right text-muted-foreground">{left} left</span>
            </div>
          );
        })}
      </div>

      {/* The whole card opens the project; Edit sits above it. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${project.name}`}
        className="absolute inset-0 z-[1] rounded-2xl cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      />
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="absolute top-3 right-3 z-[2] min-h-9 rounded-full bg-card px-3.5 text-sm font-semibold text-foreground shadow-[0_3px_0_0_rgba(0,0,0,0.06),0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 hover:bg-accent active:translate-y-[1px] transition-all cursor-pointer"
        >
          Edit
        </button>
      )}
    </article>
  );
}
