'use client';

import React, { useEffect, useState } from 'react';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { LabourType } from '@/lib/types/site-accounts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';

interface LabourTypeManagerProps {
  siteId: string;
}

export function LabourTypeManager({ siteId }: LabourTypeManagerProps) {
  const [labourTypes, setLabourTypes] = useState<LabourType[]>([]);
  const [loading, setLoading] = useState(true);
  const [draftRates, setDraftRates] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState('');
  const [newRate, setNewRate] = useState('');
  const [creating, setCreating] = useState(false);

  const loadLabourTypes = async () => {
    setLoading(true);
    try {
      const types = await siteAccountsService.getLabourTypes(siteId);
      setLabourTypes(types);
      setDraftRates(
        types.reduce<Record<string, string>>((acc, t) => {
          acc[t.id] = String(t.daily_rate);
          return acc;
        }, {})
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLabourTypes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  const handleRateBlur = async (labourType: LabourType) => {
    const draft = draftRates[labourType.id];
    const rate = Number(draft);
    if (!draft || Number.isNaN(rate) || rate < 0) {
      toast.error('Enter a valid daily rate.');
      setDraftRates((prev) => ({ ...prev, [labourType.id]: String(labourType.daily_rate) }));
      return;
    }
    if (rate === labourType.daily_rate) return;

    try {
      await siteAccountsService.updateLabourTypeRate(labourType.id, rate);
      toast.success(`Updated rate for ${labourType.name}.`);
      loadLabourTypes();
    } catch {
      toast.error('Failed to update daily rate.');
      setDraftRates((prev) => ({ ...prev, [labourType.id]: String(labourType.daily_rate) }));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Number(newRate);
    if (!newName.trim() || Number.isNaN(rate) || rate < 0) {
      toast.error('Enter a labour type name and a valid daily rate.');
      return;
    }

    setCreating(true);
    try {
      await siteAccountsService.createLabourType(siteId, newName.trim(), rate);
      toast.success('Labour type added.');
      setNewName('');
      setNewRate('');
      loadLabourTypes();
    } catch {
      toast.error('Failed to add labour type.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Card className="shadow-2xs">
      <CardHeader className="pb-3 border-b border-border/60">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">
          Labour Types
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 space-y-4">
        {loading ? (
          <p className="text-xs text-muted-foreground">Loading labour types...</p>
        ) : labourTypes.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No labour types added yet.</p>
        ) : (
          <div className="space-y-2">
            {labourTypes.map((lt) => (
              <div
                key={lt.id}
                className="flex items-center justify-between gap-3 p-2 rounded-lg bg-muted/30"
              >
                <span className="text-xs font-medium text-foreground truncate">{lt.name}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs text-muted-foreground">₹</span>
                  <Input
                    type="number"
                    min="0"
                    className="h-8 w-24 text-xs"
                    value={draftRates[lt.id] ?? ''}
                    onChange={(e) =>
                      setDraftRates((prev) => ({ ...prev, [lt.id]: e.target.value }))
                    }
                    onBlur={() => handleRateBlur(lt)}
                  />
                  <span className="text-[11px] text-muted-foreground">/day</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleCreate} className="pt-3 border-t border-border/60 flex items-end gap-2 flex-wrap">
          <div className="space-y-1.5 flex-1 min-w-[140px]">
            <Label htmlFor="new-labour-type-name" className="text-xs">Name</Label>
            <Input
              id="new-labour-type-name"
              placeholder="e.g. Mason"
              className="h-8 text-xs"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5 w-28">
            <Label htmlFor="new-labour-type-rate" className="text-xs">Daily Rate (₹)</Label>
            <Input
              id="new-labour-type-rate"
              type="number"
              min="0"
              className="h-8 text-xs"
              value={newRate}
              onChange={(e) => setNewRate(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={creating || !newName.trim() || !newRate}
            className="h-8 text-xs font-medium flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
