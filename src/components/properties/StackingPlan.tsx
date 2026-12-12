'use client';

import React from 'react';
import { Building, PropertyUnit } from '@/lib/types/crm';
import { Badge } from '@/components/ui/badge';
import { Layers } from 'lucide-react';

interface StackingPlanProps {
  buildings: Building[];
  units: PropertyUnit[];
  selectedUnitId?: string | null;
  onSelectUnit: (unit: PropertyUnit) => void;
}

/**
 * Floor-by-floor "stacking plan" — the pattern developer sales offices and
 * tools like Yardi use for multi-floor inventory: rows are floors, cells are
 * units, colour says availability. Reading a flat card grid by floor is slow;
 * this makes "what's left on floor 7" a one-glance answer.
 */
export function StackingPlan({ buildings, units, selectedUnitId, onSelectUnit }: StackingPlanProps) {
  return (
    <div className="space-y-4">
      {buildings.map((building) => {
        const buildingUnits = units.filter((u) => u.building_id === building.id);
        if (buildingUnits.length === 0) return null;

        const floors = Array.from(new Set(buildingUnits.map((u) => u.floor))).sort((a, b) => b - a);
        const available = buildingUnits.filter((u) => u.status === 'Available').length;

        return (
          <div key={building.id} className="rounded-2xl bg-card shadow-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {building.project?.name ? `${building.project.name} — ${building.name}` : building.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{building.total_floors} floors</p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-[11px] shrink-0">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <span className="h-2 w-2 rounded-sm bg-success" /> Available
                </span>
                <span className="flex items-center gap-1 text-muted-foreground">
                  <span className="h-2 w-2 rounded-sm bg-muted-foreground/40" /> Booked
                </span>
                <Badge variant="outline" className="text-[10px] font-semibold">
                  {available}/{buildingUnits.length} open
                </Badge>
              </div>
            </div>

            <div className="p-3 space-y-1.5 overflow-x-auto">
              {floors.map((floor) => {
                const floorUnits = buildingUnits
                  .filter((u) => u.floor === floor)
                  .sort((a, b) => a.unit_number.localeCompare(b.unit_number));
                return (
                  <div key={floor} className="flex items-center gap-2 min-w-max">
                    <span className="w-14 shrink-0 text-right text-[11px] font-medium text-muted-foreground">
                      Flr {floor}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {floorUnits.map((unit) => {
                        const isBooked = unit.status === 'Booked';
                        const isSelected = selectedUnitId === unit.id;
                        return (
                          <button
                            key={unit.id}
                            type="button"
                            onClick={() => onSelectUnit(unit)}
                            title={`${unit.unit_number} — ${unit.type} — ₹${unit.price.toLocaleString('en-IN')}`}
                            className={`flex h-9 min-w-[52px] items-center justify-center rounded-lg border px-2 text-[11px] font-semibold transition cursor-pointer ${
                              isSelected
                                ? 'border-foreground bg-foreground text-background'
                                : isBooked
                                  ? 'border-border/60 bg-muted text-muted-foreground hover:border-border'
                                  : 'border-success/30 bg-success/10 text-success hover:border-success/60'
                            }`}
                          >
                            {unit.unit_number}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
