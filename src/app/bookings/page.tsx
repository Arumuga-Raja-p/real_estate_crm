'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Booking } from '@/lib/types/crm';
import { crmService } from '@/lib/crm-service';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { BookingModal } from '@/components/bookings/BookingModal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Count } from '@/components/dashboard/Count';
import { EmptyState } from '@/components/common/EmptyState';
import { KpiRowSkeleton, TableBlockSkeleton } from '@/components/common/MotionPrimitives';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  CheckCircle2,
  Plus,
  Building,
  User,
  IndianRupee,
  ShieldCheck,
  Ban,
} from 'lucide-react';
import Link from 'next/link';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export default function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadInitialBookings = async () => {
      const list = await crmService.getBookings();
      setBookings(list);
      setIsLoading(false);
    };
    void loadInitialBookings();
  }, []);

  const loadBookings = async () => {
    const list = await crmService.getBookings();
    setBookings(list);
  };

  const confirmedBookings = bookings.filter((b) => b.status !== 'Cancelled');

  const totalClosedValue = confirmedBookings.reduce(
    (sum, b) => sum + (b.unit?.price || b.booking_amount),
    0
  );
  const totalTokensCollected = confirmedBookings.reduce((sum, b) => sum + b.booking_amount, 0);

  const handleCancelBooking = async () => {
    if (!cancelTarget) return;
    setIsCancelling(true);
    try {
      await crmService.cancelBooking({
        bookingId: cancelTarget.id,
        reason: cancelReason.trim() || undefined,
      });
      toast.success('Booking cancelled. The unit is available again.');
      setCancelTarget(null);
      setCancelReason('');
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel booking.');
    } finally {
      setIsCancelling(false);
    }
  };

  const headerActions = (
    <Button
      onClick={() => setIsBookingModalOpen(true)}
      size="sm"
      className="h-8 text-xs font-semibold flex items-center gap-1.5 shadow-2xs whitespace-nowrap"
    >
      <Plus className="h-3.5 w-3.5" />
      New Booking
    </Button>
  );

  return (
    <DashboardShell
      title="Bookings & Reservations"
      subtitle="Complete transaction audit log of units secured with token advances."
      actionButton={headerActions}
    >
      {isLoading ? (
        <div className="space-y-5 sm:space-y-6">
          <KpiRowSkeleton count={3} />
          <TableBlockSkeleton />
        </div>
      ) : (
      <div className="space-y-5 sm:space-y-6">
        {/* Metric Cards */}
        <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.02 }}
            whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
          >
          <Card className="shadow-2xs rounded-[20px]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total Closed Deals
              </CardTitle>
              <CheckCircle2 className="h-4 w-4 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-foreground">
                <Count value={confirmedBookings.length} format={(n) => `${Math.round(n)} Units`} duration={1.1} delay={0.15} />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Zero double-booking conflicts guaranteed
              </p>
            </CardContent>
          </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.1 }}
            whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
          >
          <Card className="shadow-2xs rounded-[20px]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Total Inventory Value
              </CardTitle>
              <IndianRupee className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-foreground">
                <Count value={totalClosedValue} format={(n) => `₹${Math.round(n).toLocaleString('en-IN')}`} duration={1.1} delay={0.2} />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Aggregate property value reserved
              </p>
            </CardContent>
          </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EXPO, delay: 0.18 }}
            whileHover={{ y: -3, transition: { duration: 0.35, ease: EXPO } }}
          >
          <Card className="shadow-2xs rounded-[20px]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Secured Token Advances
              </CardTitle>
              <IndianRupee className="h-4 w-4 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-success">
                <Count value={totalTokensCollected} format={(n) => `₹${Math.round(n).toLocaleString('en-IN')}`} duration={1.1} delay={0.25} />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Total non-refundable booking tokens
              </p>
            </CardContent>
          </Card>
          </motion.div>
        </div>

        {/* Bookings Table */}
        <div className="rounded-lg border border-border bg-card shadow-2xs overflow-x-auto">
          {bookings.length === 0 ? (
            <div className="min-w-[280px]">
              <EmptyState
                icon={ShieldCheck}
                title="No units booked yet"
                description='Use the "New Booking" button or pick an available unit from the inventory tab.'
                action={
                  <Button size="sm" onClick={() => setIsBookingModalOpen(true)} className="h-8 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    New Booking
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="min-w-[760px]">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="font-semibold text-foreground text-xs">Booking ID</TableHead>
                  <TableHead className="font-semibold text-foreground text-xs">Customer / Lead</TableHead>
                  <TableHead className="font-semibold text-foreground text-xs">Property Unit</TableHead>
                  <TableHead className="font-semibold text-foreground text-xs">Price</TableHead>
                  <TableHead className="font-semibold text-foreground text-xs">Token Paid</TableHead>
                  <TableHead className="font-semibold text-foreground text-xs">Closing Agent</TableHead>
                  <TableHead className="font-semibold text-foreground text-xs">Status</TableHead>
                  <TableHead className="font-semibold text-foreground text-xs text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bookings.map((booking) => (
                  <TableRow
                    key={booking.id}
                    className={`hover:bg-muted/30 ${booking.status === 'Cancelled' ? 'opacity-60' : ''}`}
                  >
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {booking.id.replace('booking-', '#BK-')}
                      </span>
                      <span className="text-[10px] block">
                        {new Date(booking.booking_date).toLocaleDateString()}
                      </span>
                    </TableCell>

                    <TableCell>
                      {booking.lead ? (
                        <Link
                          href={`/leads/${booking.lead.id}`}
                          className="font-semibold text-foreground hover:text-primary text-xs block"
                        >
                          {booking.lead.first_name} {booking.lead.last_name}
                          <span className="text-[11px] text-muted-foreground font-normal block">
                            {booking.lead.phone}
                          </span>
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">Prospect</span>
                      )}
                    </TableCell>

                    <TableCell>
                      <div className="flex items-center gap-1.5 text-xs">
                        <Building className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <div>
                          <span className="font-bold text-foreground">
                            {booking.unit?.unit_number || 'Unit'}
                          </span>{' '}
                          <span className="text-muted-foreground">
                            ({booking.unit?.type})
                          </span>
                          <span className="text-[11px] text-muted-foreground block truncate max-w-[150px]">
                            {booking.unit?.building?.name || 'Main Tower'}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="text-xs font-semibold text-foreground">
                      ₹{booking.unit?.price.toLocaleString('en-IN') || '—'}
                    </TableCell>

                    <TableCell className="text-xs font-bold text-success">
                      ₹{booking.booking_amount.toLocaleString('en-IN')}
                    </TableCell>

                    <TableCell className="text-xs text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <User className="h-3 w-3 text-muted-foreground" />
                        <span>
                          {booking.booked_by_profile?.full_name?.split(' ')[0] || 'Sales Rep'}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-bold uppercase ${
                          booking.status === 'Cancelled'
                            ? 'bg-destructive/10 text-destructive border-destructive/30'
                            : 'bg-success/10 text-success border-success/30'
                        }`}
                      >
                        {booking.status}
                      </Badge>
                    </TableCell>

                    <TableCell className="text-right">
                      {booking.status === 'Confirmed' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setCancelReason('');
                            setCancelTarget(booking);
                          }}
                          className="h-7 px-2.5 text-[11px] border-destructive/30 text-destructive hover:bg-destructive/10 flex items-center gap-1 ml-auto"
                          title="Cancel this booking and release the unit"
                        >
                          <Ban className="h-3 w-3" />
                          Cancel
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Cancel Booking Confirmation */}
      <Dialog
        open={!!cancelTarget}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
            setCancelReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-[460px] w-[calc(100vw-2rem)] p-4 sm:p-6 bg-card text-card-foreground border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
              <Ban className="h-4 w-4 text-destructive" />
              Cancel this booking?
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {cancelTarget && (
                <>
                  Unit <strong className="text-foreground">{cancelTarget.unit?.unit_number || 'Unit'}</strong> booked for{' '}
                  <strong className="text-foreground">
                    {cancelTarget.lead
                      ? `${cancelTarget.lead.first_name} ${cancelTarget.lead.last_name}`
                      : 'this client'}
                  </strong>{' '}
                  will go back to <strong className="text-foreground">Available</strong> inventory and the client will move
                  back to the <strong className="text-foreground">Negotiation</strong> stage.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5 pt-1">
            <Label htmlFor="cancelReason" className="text-xs font-semibold text-foreground">
              Reason (optional)
            </Label>
            <Textarea
              id="cancelReason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={2}
              placeholder="e.g. Booked the wrong unit / client changed their mind / payment failed..."
              className="text-sm"
            />
            <p className="text-[11px] text-muted-foreground">
              This cancellation is recorded in the client&apos;s activity timeline.
            </p>
          </div>

          <DialogFooter className="pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCancelTarget(null);
                setCancelReason('');
              }}
              disabled={isCancelling}
            >
              Keep Booking
            </Button>
            <Button
              type="button"
              onClick={handleCancelBooking}
              disabled={isCancelling}
              variant="destructive"
            >
              {isCancelling ? 'Cancelling...' : 'Yes, Cancel Booking'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => setIsBookingModalOpen(false)}
        onBookingSuccess={() => loadBookings()}
      />
    </DashboardShell>
  );
}
