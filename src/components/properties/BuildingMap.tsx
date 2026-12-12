'use client';

import React, { useRef } from 'react';
import { Plus } from 'lucide-react';
import { Building, PropertyUnit } from '@/lib/types/crm';
import { PropertyCategory } from '@/lib/property-category';
import { formatMoneyShort, shortUnitNumber } from '@/lib/inventory-format';
import { useWheelScrollX } from '@/lib/use-wheel-scroll-x';

export type MapKind = 'elevation' | 'site' | 'houses';

export function mapKindFor(category: PropertyCategory): MapKind {
  if (category === 'apartment') return 'elevation';
  if (category === 'plot' || category === 'commercial') return 'site';
  return 'houses';
}

export function towerWordFor(category: PropertyCategory): string {
  const kind = mapKindFor(category);
  return kind === 'elevation' ? 'tower' : kind === 'site' ? 'block' : 'phase';
}

interface BuildingMapProps {
  category: PropertyCategory;
  /** Towers / blocks / phases to draw (already narrowed by the picker). */
  buildings: Building[];
  /** Every unit of those buildings; filters only dim, never hide. */
  units: PropertyUnit[];
  isMatch: (unit: PropertyUnit) => boolean;
  selectedUnitId: string | null;
  onSelectUnit: (unit: PropertyUnit) => void;
  /** Admin manage mode: shows "+" slots and the add-tower column. */
  manage: boolean;
  onAddUnit: (building: Building, floor?: number) => void;
  onAddTower: () => void;
}

const HATCH =
  'bg-[repeating-linear-gradient(135deg,var(--muted)_0_5px,var(--border)_5px_7px)] text-muted-foreground';

function UnitTile({
  unit,
  kind,
  match,
  selected,
  onSelect,
}: {
  unit: PropertyUnit;
  kind: MapKind;
  match: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const booked = unit.status === 'Booked';
  const size =
    kind === 'elevation' ? 'h-9 w-14' : kind === 'site' ? 'h-11 w-14' : 'h-12 w-16 rounded-t-xl';
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${unit.unit_number}, ${unit.type}, ${booked ? 'booked' : `available, ${formatMoneyShort(unit.price)}`}`}
      title={`${unit.unit_number} · ${unit.type} · ${booked ? 'Booked' : formatMoneyShort(unit.price)}`}
      className={`${size} shrink-0 rounded-md text-[11px] font-semibold tabular-nums transition-[opacity,outline-color] cursor-pointer outline-2 outline-offset-2 ${
        selected ? 'outline-foreground' : 'outline-transparent'
      } ${booked ? HATCH : 'bg-primary text-primary-foreground hover:brightness-110'} ${
        match ? 'opacity-100' : 'opacity-25'
      }`}
    >
      {shortUnitNumber(unit.unit_number)}
    </button>
  );
}

function AddSlot({ kind, label, onClick }: { kind: MapKind; label: string; onClick: () => void }) {
  const size = kind === 'elevation' ? 'h-9 w-14' : kind === 'site' ? 'h-11 w-14' : 'h-12 w-16 rounded-t-xl';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`${size} shrink-0 rounded-md border border-dashed border-primary text-primary flex items-center justify-center hover:bg-primary/10 cursor-pointer`}
    >
      <Plus className="h-4 w-4" />
    </button>
  );
}

/**
 * The project's inventory drawn the way it is built: apartment towers as an
 * elevation (floors stacked, units as windows), plots as a site plan per
 * block, villas and resale homes as a row of houses per phase.
 */
export function BuildingMap({
  category,
  buildings,
  units,
  isMatch,
  selectedUnitId,
  onSelectUnit,
  manage,
  onAddUnit,
  onAddTower,
}: BuildingMapProps) {
  const kind = mapKindFor(category);
  const towerWord = towerWordFor(category);
  const scrollRef = useRef<HTMLDivElement>(null);
  useWheelScrollX(scrollRef);

  return (
    <div>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground mb-4">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-3.5 rounded-sm bg-primary" />
          Available
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`h-2.5 w-3.5 rounded-sm ${HATCH}`} />
          Booked
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm outline-2 outline-offset-1 outline-foreground" />
          Selected
        </span>
      </div>

      <div ref={scrollRef} className="overflow-x-auto pb-2">
        <div className={`flex gap-8 min-w-max p-1 ${kind === 'elevation' ? 'items-end' : 'items-start'}`}>
          {buildings.map((building) => {
            const bUnits = units.filter((u) => u.building_id === building.id);
            const left = bUnits.filter((u) => u.status === 'Available').length;
            const sorted = [...bUnits].sort((a, b) =>
              a.unit_number.localeCompare(b.unit_number, undefined, { numeric: true })
            );

            let body: React.ReactNode;
            if (kind === 'elevation') {
              const top = Math.max(building.total_floors, ...bUnits.map((u) => u.floor), 1);
              const floors = Array.from({ length: top }, (_, i) => top - i);
              body = (
                <div className="flex flex-col gap-1.5 rounded-t-md border border-b-0 border-t-4 border-border border-t-foreground bg-muted/40 px-2.5 pt-3 pb-2.5">
                  {floors.map((floor, index) => {
                    const row = sorted.filter((u) => u.floor === floor);
                    if (row.length === 0 && !manage) {
                      // Collapse a run of empty floors into one line.
                      const prevEmpty =
                        index > 0 && !sorted.some((u) => u.floor === floors[index - 1]);
                      if (prevEmpty) return null;
                      let low = floor;
                      while (low > 1 && !sorted.some((u) => u.floor === low - 1)) low -= 1;
                      return (
                        <div key={floor} className="flex items-center gap-1.5 h-7">
                          <span className="w-6" />
                          <span className="text-[11px] text-muted-foreground/80 tabular-nums">
                            {low === floor ? `Floor ${floor}` : `Floors ${floor} to ${low}`}: no units
                          </span>
                        </div>
                      );
                    }
                    return (
                      <div key={floor} className="flex items-center gap-1.5">
                        <span className="w-6 text-right text-[11px] text-muted-foreground tabular-nums">{floor}</span>
                        {row.map((u) => (
                          <UnitTile
                            key={u.id}
                            unit={u}
                            kind={kind}
                            match={isMatch(u)}
                            selected={selectedUnitId === u.id}
                            onSelect={() => onSelectUnit(u)}
                          />
                        ))}
                        {manage && (
                          <AddSlot
                            kind={kind}
                            label={`Add a unit on floor ${floor} of ${building.name}`}
                            onClick={() => onAddUnit(building, floor)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            } else {
              body = (
                <div
                  className={`flex flex-wrap gap-1.5 max-w-[34rem] border border-border bg-muted/40 p-3 ${
                    kind === 'site' ? 'rounded-xl border-dashed' : 'rounded-t-xl border-b-0'
                  }`}
                >
                  {sorted.map((u) => (
                    <UnitTile
                      key={u.id}
                      unit={u}
                      kind={kind}
                      match={isMatch(u)}
                      selected={selectedUnitId === u.id}
                      onSelect={() => onSelectUnit(u)}
                    />
                  ))}
                  {manage && (
                    <AddSlot kind={kind} label={`Add to ${building.name}`} onClick={() => onAddUnit(building)} />
                  )}
                  {sorted.length === 0 && !manage && (
                    <span className="text-xs text-muted-foreground px-1 py-3">Nothing added here yet</span>
                  )}
                </div>
              );
            }

            return (
              <div key={building.id} className="flex flex-col">
                {body}
                {kind !== 'site' && <div className="h-[3px] -mx-2.5 rounded-sm bg-foreground" />}
                <p className="mt-2 text-center text-sm font-semibold text-foreground">{building.name}</p>
                <p className="text-center text-xs text-muted-foreground tabular-nums">
                  {bUnits.length ? `${left} of ${bUnits.length} left` : 'No units yet'}
                </p>
              </div>
            );
          })}

          {manage && (
            <button
              type="button"
              onClick={onAddTower}
              className="self-stretch min-w-32 mb-12 rounded-xl border border-dashed border-primary px-4 py-3 text-sm font-semibold text-primary hover:bg-primary/10 cursor-pointer"
            >
              + Add {towerWord}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
