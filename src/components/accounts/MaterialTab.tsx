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
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface MaterialTabProps {
  siteId: string;
  currentUserId: string;
  isAdmin: boolean;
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

export function MaterialTab({ siteId, currentUserId, isAdmin }: MaterialTabProps) {
  const [purchases, setPurchases] = useState<MaterialPurchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [purchaseDate, setPurchaseDate] = useState<string>(todayIso());
  const [item, setItem] = useState('');
  const [quantity, setQuantity] = useState('');
  const [supplier, setSupplier] = useState('');
  const [amount, setAmount] = useState('');

  // Edit dialog state: when set, the dialog form above operates in edit
  // mode and submits via updateMaterialPurchase instead of addMaterialPurchase.
  const [editingRow, setEditingRow] = useState<MaterialPurchase | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
    setEditingRow(null);
  };

  const totalAmount = purchases.reduce((acc, row) => acc + row.amount, 0);

  const openAddDialog = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEditDialog = (row: MaterialPurchase) => {
    setEditingRow(row);
    setPurchaseDate(row.purchase_date);
    setItem(row.item);
    setQuantity(row.quantity || '');
    setSupplier(row.supplier || '');
    setAmount(String(row.amount));
    setDialogOpen(true);
  };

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
      if (editingRow) {
        await siteAccountsService.updateMaterialPurchase(editingRow.id, {
          item: item.trim(),
          quantity: quantity.trim() || null,
          supplier: supplier.trim() || null,
          amount: amountValue,
        });
        toast.success('Purchase updated.');
      } else {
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
      }
      resetForm();
      setDialogOpen(false);
      await loadPurchases();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : editingRow ? 'Failed to update purchase.' : 'Failed to add purchase.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (row: MaterialPurchase) => {
    if (!confirm(`Delete the purchase "${row.item}"? This cannot be undone.`)) return;
    setDeletingId(row.id);
    try {
      await siteAccountsService.deleteMaterialPurchase(row.id);
      toast.success('Purchase deleted.');
      await loadPurchases();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete purchase.');
    } finally {
      setDeletingId(null);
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
            onClick={openAddDialog}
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
                    <th className="py-2 pr-3 font-medium text-right">Actions</th>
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
                      <td className="py-2 pr-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* RLS only lets the author or an admin update a row */}
                          {(isAdmin || row.entered_by === currentUserId) && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditDialog(row)}
                              className="h-7 w-7 p-0"
                              aria-label="Edit purchase"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {isAdmin && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={deletingId === row.id}
                              onClick={() => handleDelete(row)}
                              className="h-7 w-7 p-0 text-red-600 hover:text-red-700"
                              aria-label="Delete purchase"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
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
                    <td className="py-2 pr-3" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingRow ? 'Edit Material Purchase' : 'Add Material Purchase'}</DialogTitle>
            <DialogDescription>
              {editingRow
                ? 'Update this material purchase record.'
                : 'Record a material purchase for this site.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Purchase Date</Label>
              {editingRow ? (
                <p className="text-xs text-muted-foreground px-2.5 h-9 flex items-center rounded-md border border-input bg-muted/30">
                  {format(new Date(purchaseDate), 'dd MMM yyyy')} (not editable)
                </p>
              ) : (
                <DatePicker
                  value={purchaseDate}
                  onChange={(value) => setPurchaseDate(value || todayIso())}
                  aria-label="Purchase date"
                />
              )}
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
                {submitting ? (editingRow ? 'Saving...' : 'Adding...') : editingRow ? 'Save Changes' : 'Add Purchase'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
