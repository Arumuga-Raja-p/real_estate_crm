'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ConstructionSite, SiteTotals } from '@/lib/types/site-accounts';
import { UserRole } from '@/lib/types/crm';

interface SiteCardProps {
  site: ConstructionSite;
  totals: SiteTotals;
  role: UserRole;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function SiteCard({ site, totals, role }: SiteCardProps) {
  const totalSpent = totals.totalLabour + totals.totalMaterial + totals.totalExpenses;
  // Security: totalReceived/profitLoss come from client_payments, which RLS
  // blocks site_supervisor from reading (returns 0 rows silently, not an
  // error). Never show these fields to a supervisor — a fabricated "0" would
  // look like real financial data.
  const showFinancials = role !== 'site_supervisor';

  return (
    <Link href={`/accounts/${site.id}`} className="block">
      <Card className="h-full transition-shadow hover:shadow-md">
        <CardHeader className="flex flex-row items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="text-base font-bold truncate">{site.name}</CardTitle>
            {site.location && (
              <p className="text-xs text-muted-foreground truncate mt-0.5">{site.location}</p>
            )}
          </div>
          <Badge
            variant={site.status === 'Active' ? 'default' : 'secondary'}
            className="text-[10px] uppercase shrink-0"
          >
            {site.status}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Total Spent</span>
            <span className="font-semibold text-foreground">{formatCurrency(totalSpent)}</span>
          </div>
          {showFinancials && (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Total Received</span>
                <span className="font-semibold text-foreground">{formatCurrency(totals.totalReceived)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Profit / Loss</span>
                <span
                  className={`font-semibold ${
                    totals.profitLoss >= 0 ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {formatCurrency(totals.profitLoss)}
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
