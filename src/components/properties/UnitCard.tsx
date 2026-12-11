'use client';

import React from 'react';
import { PropertyUnit } from '@/lib/types/crm';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckCircle, XCircle, Pencil, Sparkles, Trash2 } from 'lucide-react';

interface UnitCardProps {
  unit: PropertyUnit;
  /** Omitted for users who may not edit inventory. */
  onEdit?: (unit: PropertyUnit) => void;
  /** Omitted for users who may not delete inventory. Only offered for unbooked units. */
  onDelete?: (unit: PropertyUnit) => void;
  onBook: (unit: PropertyUnit) => void;
}

/** Standalone-property card — villas, row houses, resale listings: each unit is its own listing, not part of a floor. */
export function UnitCard({ unit, onEdit, onDelete, onBook }: UnitCardProps) {
  const isBooked = unit.status === 'Booked';

  return (
    <Card
      className={`relative overflow-hidden transition-all duration-150 bg-card border ${
        isBooked ? 'border-border/60 bg-muted/20 opacity-80' : 'border-border hover:border-primary/50 hover:shadow-2xs'
      }`}
    >
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <h4 className="font-bold text-sm text-foreground">{unit.unit_number}</h4>
            <p className="text-[11px] text-muted-foreground truncate max-w-[170px]">
              {unit.building?.project?.name || unit.building?.name || 'Listing'}
            </p>
          </div>

          <Badge
            variant={isBooked ? 'secondary' : 'outline'}
            className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 ${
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

        <div className="grid grid-cols-2 gap-2 text-xs py-2 px-2.5 rounded-md bg-muted/40 border border-border/50">
          <div>
            <span className="text-muted-foreground block text-[10px] uppercase font-medium">Type</span>
            <span className="font-semibold text-foreground">{unit.type}</span>
          </div>
          <div>
            <span className="text-muted-foreground block text-[10px] uppercase font-medium">Area</span>
            <span className="font-semibold text-foreground">{unit.area_sqft.toLocaleString('en-IN')} sqft</span>
          </div>
        </div>

        <div className="pt-2 border-t border-border/60 flex items-center justify-between">
          <div>
            <span className="text-[9px] uppercase text-muted-foreground font-semibold block">Price</span>
            <span className="text-sm font-bold text-foreground">₹{unit.price.toLocaleString('en-IN')}</span>
          </div>

          {isBooked ? (
            <span className="text-[11px] text-muted-foreground font-medium italic">Locked</span>
          ) : (
            <div className="flex items-center gap-1.5">
              {onEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onEdit(unit)}
                  className="h-7 px-2 text-xs border-border bg-background hover:bg-muted flex items-center gap-1"
                  title="Edit unit details"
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
              <Button
                size="sm"
                onClick={() => onBook(unit)}
                className="h-7 px-2.5 text-xs font-medium shadow-2xs flex items-center gap-1"
              >
                <Sparkles className="h-3 w-3" />
                Book
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
