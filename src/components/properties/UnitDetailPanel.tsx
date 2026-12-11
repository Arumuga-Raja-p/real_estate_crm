'use client';

import React from 'react';
import { PropertyUnit } from '@/lib/types/crm';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, XCircle, Pencil, Sparkles, X, Trash2 } from 'lucide-react';

interface UnitDetailPanelProps {
  unit: PropertyUnit;
  onClose: () => void;
  /** Omitted for users who may not edit inventory. */
  onEdit?: (unit: PropertyUnit) => void;
  /** Omitted for users who may not delete inventory. Only offered for unbooked units. */
  onDelete?: (unit: PropertyUnit) => void;
  onBook: (unit: PropertyUnit) => void;
}

/** Master-detail companion to StackingPlan / PlotGrid: click a cell, see everything about it here. */
export function UnitDetailPanel({ unit, onClose, onEdit, onDelete, onBook }: UnitDetailPanelProps) {
  const isBooked = unit.status === 'Booked';

  return (
    <div className="rounded-2xl bg-card shadow-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-base font-bold text-foreground">{unit.unit_number}</h3>
          <Badge
            variant={isBooked ? 'secondary' : 'outline'}
            className={`text-[10px] font-bold uppercase tracking-wider ${
              isBooked ? 'bg-muted text-muted-foreground' : 'border-success/30 bg-success/10 text-success'
            }`}
          >
            {isBooked ? (
              <span className="flex items-center gap-1">
                <XCircle className="h-3 w-3" /> Booked
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <CheckCircle className="h-3 w-3 text-success" /> Available
              </span>
            )}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          {unit.building?.name || 'Main Tower'}
          {unit.floor > 1 ? ` • Floor ${unit.floor}` : ''}
        </p>
        <div className="flex items-center gap-4 mt-2 text-xs">
          <div>
            <span className="text-muted-foreground block text-[10px] uppercase font-medium">Type</span>
            <span className="font-semibold text-foreground">{unit.type}</span>
          </div>
          <div>
            <span className="text-muted-foreground block text-[10px] uppercase font-medium">Area</span>
            <span className="font-semibold text-foreground">{unit.area_sqft.toLocaleString('en-IN')} sqft</span>
          </div>
          <div>
            <span className="text-muted-foreground block text-[10px] uppercase font-medium">Price</span>
            <span className="font-bold text-foreground">₹{unit.price.toLocaleString('en-IN')}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {!isBooked && (
          <>
            {onEdit && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onEdit(unit)}
                className="h-8 px-2.5 text-xs flex items-center gap-1"
              >
                <Pencil className="h-3 w-3" />
                Edit
              </Button>
            )}
              {onDelete && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => onDelete(unit)}
                  aria-label={`Delete unit ${unit.unit_number}`}
                  title="Delete unit"
                  className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            <Button size="sm" onClick={() => onBook(unit)} className="h-8 px-3 text-xs font-medium flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              Book
            </Button>
          </>
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={onClose}
          aria-label="Close unit details"
          className="text-muted-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
