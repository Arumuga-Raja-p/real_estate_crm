'use client';

import React from 'react';
import { X } from 'lucide-react';
import { PropertyUnit } from '@/lib/types/crm';
import { Button } from '@/components/ui/button';
import { formatMoneyShort } from '@/lib/inventory-format';
import { MapKind } from '@/components/properties/BuildingMap';

interface UnitSidePanelProps {
  unit: PropertyUnit | null;
  /** Every unit in the project, for the "what's left" summary. */
  projectUnits: PropertyUnit[];
  buildingName: string;
  kind: MapKind;
  onClose: () => void;
  onBook: (unit: PropertyUnit) => void;
  /** Only passed in admin manage mode. */
  onEdit?: (unit: PropertyUnit) => void;
  onDelete?: (unit: PropertyUnit) => void;
}

/**
 * Right-hand panel of the project view. With no unit picked it says what is
 * left by type; with one picked it shows the price and Book this unit. Below
 * the lg breakpoint a picked unit opens as a bottom sheet instead.
 */
export function UnitSidePanel({
  unit,
  projectUnits,
  buildingName,
  kind,
  onClose,
  onBook,
  onEdit,
  onDelete,
}: UnitSidePanelProps) {
  if (!unit) {
    const types = Array.from(new Set(projectUnits.map((u) => u.type))).sort();
    return (
      <aside
        aria-label="What's left"
        className="hidden lg:block rounded-2xl ring-1 ring-black/[0.03] dark:ring-white/[0.06] bg-card p-5 shadow-card"
      >
        <h2 className="text-base font-semibold text-foreground">What&apos;s left here</h2>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">Pick a unit on the map to see its price and book it.</p>
        {types.length === 0 && <p className="text-sm text-muted-foreground">No units yet.</p>}
        {types.map((type) => {
          const all = projectUnits.filter((u) => u.type === type);
          const left = all.filter((u) => u.status === 'Available');
          return (
            <div key={type} className="flex justify-between gap-3 border-t border-border py-2.5 text-sm tabular-nums">
              <span>
                <strong className="font-semibold">{type}</strong>{' '}
                <span className="text-muted-foreground">
                  {left.length} of {all.length} left
                </span>
              </span>
              <span>{left.length ? `from ${formatMoneyShort(Math.min(...left.map((u) => u.price)))}` : 'Sold out'}</span>
            </div>
          );
        })}
      </aside>
    );
  }

  const booked = unit.status === 'Booked';
  const levelLabel = kind === 'elevation' ? 'Floor' : kind === 'site' ? 'Block' : 'Phase';
  const levelValue = kind === 'elevation' ? String(unit.floor) : buildingName;

  return (
    <aside
      role="dialog"
      aria-label={`Unit ${unit.unit_number}`}
      className="fixed inset-x-0 bottom-0 z-40 max-h-[80dvh] overflow-y-auto rounded-t-3xl border border-border bg-card p-5 pb-6 shadow-[0_-12px_32px_rgba(0,0,0,0.16)] lg:static lg:z-auto lg:max-h-none lg:rounded-2xl lg:shadow-card"
    >
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border lg:hidden" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-3xl font-bold leading-tight text-foreground tabular-nums">{unit.unit_number}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {kind === 'elevation' ? `Floor ${unit.floor}, ` : ''}
            {buildingName}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              booked ? 'bg-muted text-muted-foreground' : 'bg-primary/12 text-primary'
            }`}
          >
            {booked ? 'Booked' : 'Available'}
          </span>
          <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Close unit details">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <p className="mt-5 text-2xl font-semibold text-foreground tabular-nums">₹{unit.price.toLocaleString('en-IN')}</p>
      {unit.area_sqft > 0 && (
        <p className="text-xs text-muted-foreground tabular-nums">
          ₹{Math.round(unit.price / unit.area_sqft).toLocaleString('en-IN')} per sqft
        </p>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-3.5 border-y border-border py-4 tabular-nums">
        <div>
          <dt className="text-xs text-muted-foreground">Type</dt>
          <dd className="font-semibold">{unit.type}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Area</dt>
          <dd className="font-semibold">{unit.area_sqft.toLocaleString('en-IN')} sqft</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{levelLabel}</dt>
          <dd className="font-semibold">{levelValue}</dd>
        </div>
      </dl>

      {booked ? (
        <p className="mt-4 text-sm text-muted-foreground">
          This unit is booked. Cancel the booking from the Bookings page to free it.
        </p>
      ) : (
        <Button onClick={() => onBook(unit)} className="mt-4 h-12 w-full text-[15px] font-semibold">
          Book this unit
        </Button>
      )}

      {!booked && (onEdit || onDelete) && (
        <div className="mt-3 flex gap-2">
          {onEdit && (
            <Button variant="outline" className="h-11 flex-1" onClick={() => onEdit(unit)}>
              Edit unit
            </Button>
          )}
          {onDelete && (
            <Button
              variant="outline"
              className="h-11 flex-1 text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={() => onDelete(unit)}
            >
              Delete unit
            </Button>
          )}
        </div>
      )}
    </aside>
  );
}
