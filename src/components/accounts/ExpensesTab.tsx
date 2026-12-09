'use client';

import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { SiteExpense } from '@/lib/types/site-accounts';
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

interface ExpensesTabProps {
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

export function ExpensesTab({ siteId, currentUserId }: ExpensesTabProps) {
  const [expenses, setExpenses] = useState<SiteExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [expenseDate, setExpenseDate] = useState<string>(todayIso());
  const [particular, setParticular] = useState('');
  const [amount, setAmount] = useState('');

  const loadExpenses = async () => {
    setLoading(true);
    try {
      const rows = await siteAccountsService.getSiteExpenses(siteId);
      setExpenses(rows);
    } catch {
      toast.error('Failed to load site expenses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpenses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  const resetForm = () => {
    setExpenseDate(todayIso());
    setParticular('');
    setAmount('');
  };

  const totalAmount = expenses.reduce((acc, row) => acc + row.amount, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const amountValue = Number(amount);
    if (!particular.trim()) {
      toast.error('Enter a particular.');
      return;
    }
    if (Number.isNaN(amountValue) || amountValue <= 0) {
      toast.error('Enter a valid amount.');
      return;
    }

    setSubmitting(true);
    try {
      await siteAccountsService.addSiteExpense({
        site_id: siteId,
        expense_date: expenseDate,
        particular: particular.trim(),
        amount: amountValue,
        entered_by: currentUserId,
        notes: null,
      });
      toast.success('Expense added.');
      resetForm();
      setDialogOpen(false);
      await loadExpenses();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add expense.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <p className="p-6 text-xs text-muted-foreground">Loading site expenses...</p>;
  }

  return (
    <div className="space-y-5">
      <Card className="shadow-2xs">
        <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">
            Site Expenses
          </CardTitle>
          <Button
            size="sm"
            onClick={() => setDialogOpen(true)}
            className="h-8 text-xs font-medium flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Expense
          </Button>
        </CardHeader>
        <CardContent className="p-4">
          {expenses.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">No site expenses recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border/60">
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Particular</th>
                    <th className="py-2 pr-3 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((row) => (
                    <tr key={row.id} className="border-b border-border/40 last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {format(new Date(row.expense_date), 'dd MMM yyyy')}
                      </td>
                      <td className="py-2 pr-3">{row.particular}</td>
                      <td className="py-2 pr-3 text-right font-medium text-foreground">
                        {formatCurrency(row.amount)}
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
            <DialogTitle>Add Site Expense</DialogTitle>
            <DialogDescription>
              Record a miscellaneous expense for this site.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Expense Date</Label>
              <DatePicker
                value={expenseDate}
                onChange={(value) => setExpenseDate(value || todayIso())}
                aria-label="Expense date"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="expenseParticular" className="text-xs font-semibold">Particular *</Label>
              <Input
                id="expenseParticular"
                required
                value={particular}
                onChange={(e) => setParticular(e.target.value)}
                placeholder="e.g. Transport"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="expenseAmount" className="text-xs font-semibold">Amount *</Label>
              <Input
                id="expenseAmount"
                type="number"
                step="0.01"
                min="0"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 2500"
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={submitting} className="text-xs font-semibold">
                {submitting ? 'Adding...' : 'Add Expense'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
