'use client';

import React from 'react';
import { Building, PropertyUnit } from '@/lib/types/crm';
import { Badge } from '@/components/ui/badge';
import { LandPlot } from 'lucide-react';

interface PlotGridProps {
  buildings: Building[];
  units: PropertyUnit[];
  selectedUnitId?: string | null;
  onSelectUnit: (unit: PropertyUnit) => void;
}

/**
 * Plots and land have no floors — the thing buyers care about is the site
 * layout. This lays plots out like a developer's site map: a flat grid of
 * numbered tiles per block/phase, colour-coded by availability.
 */
export function PlotGrid({ buildings, units, selectedUnitId, onSelectUnit }: PlotGridProps) {
  return (
    <div className="space-y-4">
      {buildings.map((building) => {
        const blockUnits = units
          .filter((u) => u.building_id === building.id)
          .sort((a, b) => a.unit_number.localeCompare(b.unit_number));
        if (blockUnits.length === 0) return null;

        const available = blockUnits.filter((u) => u.status === 'Available').length;

        return (
          <div key={building.id} className="rounded-2xl bg-card shadow-card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
              <div className="flex items-center gap-2 min-w-0">
                <LandPlot className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {building.project?.name ? `${building.project.name} — ${building.name}` : building.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{blockUnits.length} plots</p>
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] font-semibold shrink-0">
                {available}/{blockUnits.length} available
              </Badge>
            </div>

            <div className="p-4 grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5">
              {blockUnits.map((unit) => {
                const isBooked = unit.status === 'Booked';
                const isSelected = selectedUnitId === unit.id;
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => onSelectUnit(unit)}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-foreground bg-foreground text-background'
                        : isBooked
                          ? 'border-border/60 bg-muted text-muted-foreground hover:border-border'
                          : 'border-success/30 bg-success/10 text-success hover:border-success/60'
                    }`}
                  >
                    <span className="text-xs font-bold">{unit.unit_number}</span>
                    <span className={`text-[10px] ${isSelected ? 'text-background/80' : 'opacity-80'}`}>
                      {unit.area_sqft.toLocaleString('en-IN')} sqft
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
