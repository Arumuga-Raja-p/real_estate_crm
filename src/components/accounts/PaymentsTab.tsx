'use client';

import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { ClientPayment, SiteTotals } from '@/lib/types/site-accounts';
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

interface PaymentsTabProps {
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

export function PaymentsTab({ siteId, currentUserId, isAdmin }: PaymentsTabProps) {
  const [payments, setPayments] = useState<ClientPayment[]>([]);
  const [totals, setTotals] = useState<SiteTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [paymentDate, setPaymentDate] = useState<string>(todayIso());
  const [particular, setParticular] = useState('');
  const [amount, setAmount] = useState('');

  const [editingRow, setEditingRow] = useState<ClientPayment | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [paymentsRows, siteTotals] = await Promise.all([
        siteAccountsService.getClientPayments(siteId),
        siteAccountsService.getSiteTotals(siteId),
      ]);
      setPayments(paymentsRows);
      setTotals(siteTotals);
    } catch {
      toast.error('Failed to load client payments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  const resetForm = () => {
    setPaymentDate(todayIso());
    setParticular('');
    setAmount('');
    setEditingRow(null);
  };

  const openAddDialog = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEditDialog = (row: ClientPayment) => {
    setEditingRow(row);
    setPaymentDate(row.payment_date);
    setParticular(row.particular || '');
    setAmount(String(row.amount));
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const amountValue = Number(amount);
    if (Number.isNaN(amountValue) || amountValue <= 0) {
      toast.error('Enter a valid amount.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingRow) {
        await siteAccountsService.updateClientPayment(editingRow.id, {
          particular: particular.trim() || null,
          amount: amountValue,
          payment_date: paymentDate,
        });
        toast.success('Payment updated.');
      } else {
        await siteAccountsService.addClientPayment({
          site_id: siteId,
          payment_date: paymentDate,
          particular: particular.trim() || null,
          amount: amountValue,
          entered_by: currentUserId,
          notes: null,
        });
        toast.success('Payment added.');
      }
      resetForm();
      setDialogOpen(false);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : editingRow ? 'Failed to update payment.' : 'Failed to add payment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (row: ClientPayment) => {
    if (!confirm(`Delete the payment "${row.particular || formatCurrency(row.amount)}"? This cannot be undone.`)) return;
    setDeletingId(row.id);
    try {
      await siteAccountsService.deleteClientPayment(row.id);
      toast.success('Payment deleted.');
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete payment.');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return <p className="p-6 text-xs text-muted-foreground">Loading client payments...</p>;
  }

  const totalSpent = totals ? totals.totalLabour + totals.totalMaterial + totals.totalExpenses : 0;
  const profitLoss = totals ? totals.profitLoss : 0;

  return (
    <div className="space-y-5">
      <Card className="shadow-2xs">
        <CardHeader className="pb-3 border-b border-border/60">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">
            Summary
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                Total Received
              </p>
              <p className="text-lg font-semibold text-foreground">
                {formatCurrency(totals?.totalReceived ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                Total Spent
              </p>
              <p className="text-lg font-semibold text-foreground">
                {formatCurrency(totalSpent)}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                Profit / Loss
              </p>
              <p
                className={`text-lg font-semibold ${
                  profitLoss >= 0 ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {formatCurrency(profitLoss)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-2xs">
        <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">
            Client Payments
          </CardTitle>
          <Button
            size="sm"
            onClick={openAddDialog}
            className="h-8 text-xs font-medium flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Payment
          </Button>
        </CardHeader>
        <CardContent className="p-4">
          {payments.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">No client payments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border/60">
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Particular</th>
                    <th className="py-2 pr-3 font-medium text-right">Amount</th>
                    <th className="py-2 pr-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((row) => (
                    <tr key={row.id} className="border-b border-border/40 last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {format(new Date(row.payment_date), 'dd MMM yyyy')}
                      </td>
                      <td className="py-2 pr-3">{row.particular || '—'}</td>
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
                              aria-label="Edit payment"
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
                              aria-label="Delete payment"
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
                    <td colSpan={2} className="py-2 pr-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Total
                    </td>
                    <td className="py-2 pr-3 text-right font-semibold text-foreground">
                      {formatCurrency(totals?.totalReceived ?? 0)}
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
            <DialogTitle>{editingRow ? 'Edit Client Payment' : 'Add Client Payment'}</DialogTitle>
            <DialogDescription>
              {editingRow
                ? 'Update this client payment record.'
                : 'Record a payment received from the client for this site.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Payment Date</Label>
              <DatePicker
                value={paymentDate}
                onChange={(value) => setPaymentDate(value || todayIso())}
                aria-label="Payment date"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="paymentParticular" className="text-xs font-semibold">Particular</Label>
              <Input
                id="paymentParticular"
                value={particular}
                onChange={(e) => setParticular(e.target.value)}
                placeholder="e.g. Installment 3"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="paymentAmount" className="text-xs font-semibold">Amount *</Label>
              <Input
                id="paymentAmount"
                type="number"
                step="0.01"
                min="0"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 50000"
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={submitting} className="text-xs font-semibold">
                {submitting ? (editingRow ? 'Saving...' : 'Adding...') : editingRow ? 'Save Changes' : 'Add Payment'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
