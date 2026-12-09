'use client';

import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { MaterialPurchase } from '@/lib/types/site-accounts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { DatePicker } from '@/components/common/DatePicker';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';

interface MaterialTabProps {
  siteId: string;
  currentUserId: string;
}

function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function MaterialTab({ siteId, currentUserId }: MaterialTabProps) {
  const [purchases, setPurchases] = useState<MaterialPurchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [purchaseDate, setPurchaseDate] = useState<string>(todayIso());
  const [item, setItem] = useState('');
  const [quantity, setQuantity] = useState('');
  const [supplier, setSupplier] = useState('');
  const [amount, setAmount] = useState('');

  const loadPurchases = async () => {
    setLoading(true);
    try {
      const rows = await siteAccountsService.getMaterialPurchases(siteId);
      setPurchases(rows);
    } catch {
      toast.error('Failed to load material purchases.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPurchases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  const resetForm = () => {
    setPurchaseDate(todayIso());
    setItem('');
    setQuantity('');
    setSupplier('');
    setAmount('');
  };

  const totalAmount = purchases.reduce((acc, row) => acc + row.amount, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const amountValue = Number(amount);
    if (!item.trim()) {
      toast.error('Enter an item name.');
      return;
    }
    if (Number.isNaN(amountValue) || amountValue <= 0) {
      toast.error('Enter a valid amount.');
      return;
    }

    setSubmitting(true);
    try {
      await siteAccountsService.addMaterialPurchase({
        site_id: siteId,
        purchase_date: purchaseDate,
        item: item.trim(),
        quantity: quantity.trim() || null,
        supplier: supplier.trim() || null,
        amount: amountValue,
        entered_by: currentUserId,
        notes: null,
      });
      toast.success('Purchase added.');
      resetForm();
      setDialogOpen(false);
      await loadPurchases();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add purchase.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p className="p-6 text-xs text-muted-foreground">Loading material purchases...</p>;
  }

  return (
    <div className="space-y-5">
      <Card className="shadow-2xs">
        <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">
            Material Purchases
          </CardTitle>
          <Button
            size="sm"
            onClick={() => setDialogOpen(true)}
            className="h-8 text-xs font-medium flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Purchase
          </Button>
        </CardHeader>
        <CardContent className="p-4">
          {purchases.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">No material purchases recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border/60">
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Item</th>
                    <th className="py-2 pr-3 font-medium">Quantity</th>
                    <th className="py-2 pr-3 font-medium">Supplier</th>
                    <th className="py-2 pr-3 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((row) => (
                    <tr key={row.id} className="border-b border-border/40 last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {format(new Date(row.purchase_date), 'dd MMM yyyy')}
                      </td>
                      <td className="py-2 pr-3">{row.item}</td>
                      <td className="py-2 pr-3 text-muted-foreground">{row.quantity || '—'}</td>
                      <td className="py-2 pr-3 text-muted-foreground">{row.supplier || '—'}</td>
                      <td className="py-2 pr-3 text-right font-medium text-foreground">
                        {formatCurrency(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border/60">
                    <td colSpan={4} className="py-2 pr-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Total
                    </td>
                    <td className="py-2 pr-3 text-right font-semibold text-foreground">
                      {formatCurrency(totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Material Purchase</DialogTitle>
            <DialogDescription>
              Record a material purchase for this site.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Purchase Date</Label>
              <DatePicker
                value={purchaseDate}
                onChange={(value) => setPurchaseDate(value || todayIso())}
                aria-label="Purchase date"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="materialItem" className="text-xs font-semibold">Item *</Label>
              <Input
                id="materialItem"
                required
                value={item}
                onChange={(e) => setItem(e.target.value)}
                placeholder="e.g. Cement"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="materialQuantity" className="text-xs font-semibold">Quantity</Label>
              <Input
                id="materialQuantity"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 50 bags"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="materialSupplier" className="text-xs font-semibold">Supplier</Label>
              <Input
                id="materialSupplier"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="e.g. ABC Hardware"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="materialAmount" className="text-xs font-semibold">Amount *</Label>
              <Input
                id="materialAmount"
                type="number"
                step="0.01"
                min="0"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 15000"
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={submitting} className="text-xs font-semibold">
                {submitting ? 'Adding...' : 'Add Purchase'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
