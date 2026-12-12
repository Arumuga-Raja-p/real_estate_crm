'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { crmService } from '@/lib/crm-service';
import { Profile } from '@/lib/types/crm';
import { Badge } from '@/components/ui/badge';
import {
  Search,
  Shield,
  UserCheck,
  Menu,
  LayoutDashboard,
  Users,
  CalendarDays,
  Building2,
  CheckCircle2,
  BarChart3,
  User,
  ArrowRight,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { ThemeToggle } from './ThemeToggle';
import { TodayBriefDrawer } from './TodayBriefDrawer';

interface AppHeaderProps {
  title?: string;
  subtitle?: string;
  actionButton?: React.ReactNode;
  onMenuClick?: () => void;
}

export function AppHeader({ title, subtitle, actionButton, onMenuClick }: AppHeaderProps) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [briefOpen, setBriefOpen] = useState(false);
  const [briefCounts, setBriefCounts] = useState({ followups: 0, leads: 0 });

  useEffect(() => {
    const loadCounts = async () => {
      try {
        const data = await crmService.getTodayBrief();
        setBriefCounts({
          followups: data.todayFollowUps.length,
          leads: data.todayLeads.length,
        });
      } catch {
        // ignore background header count error
      }
    };
    void loadCounts();
    window.addEventListener('crm-brief-updated', loadCounts);
    window.addEventListener('crm-user-changed', loadCounts);
    return () => {
      window.removeEventListener('crm-brief-updated', loadCounts);
      window.removeEventListener('crm-user-changed', loadCounts);
    };
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => setCurrentUser(crmService.getCurrentUser()));
    const handleUserChange = () => setCurrentUser(crmService.getCurrentUser());
    window.addEventListener('crm-user-changed', handleUserChange);
    return () => window.removeEventListener('crm-user-changed', handleUserChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const quickRoutes = [
    { href: '/', label: 'Dashboard Overview', desc: 'KPIs, throughput & follow-ups', icon: LayoutDashboard },
    { href: '/leads', label: 'Leads & Pipeline', desc: 'Manage 7-stage buyer pipeline', icon: Users },
    { href: '/calendar', label: 'Calendar & Follow-Ups', desc: 'Scheduled calls & site visits', icon: CalendarDays },
    { href: '/properties', label: 'Inventory & Units', desc: 'Browse available & booked units', icon: Building2 },
    { href: '/bookings', label: 'Bookings Log', desc: 'Confirmed unit reservations', icon: CheckCircle2 },
    ...(currentUser?.role === 'admin'
      ? [
          { href: '/reports', label: 'Analytics & Reports', desc: 'Revenue & team performance', icon: BarChart3 },
          { href: '/team', label: 'Team Management', desc: 'Manage sales reps & roles', icon: Shield },
        ]
      : []),
    { href: '/profile', label: 'Profile & Settings', desc: 'Account preferences', icon: User },
  ].filter(
    (item) =>
      item.label.toLowerCase().includes(cmdQuery.toLowerCase()) ||
      item.desc.toLowerCase().includes(cmdQuery.toLowerCase())
  );

  return (
    <>
    <header className="min-h-16 sm:min-h-20 bg-background/80 backdrop-blur-md shadow-[0_4px_20px_-6px_rgba(16,24,40,0.06)] dark:shadow-[0_4px_20px_-6px_rgba(0,0,0,0.4)] sticky top-0 z-30 px-4 py-3 sm:px-6 lg:px-8 sm:py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      {/* Top row: menu + title + mobile actions */}
      <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
        {/* Hamburger (mobile / tablet only) */}
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted transition cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>
        {title ? (
          <div className="min-w-0 flex-1">
            <h1 className="text-lg sm:text-2xl 2xl:text-3xl font-bold tracking-tight text-foreground leading-tight truncate">
              {title}
            </h1>
            {subtitle && <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 sm:mt-1 max-w-xl leading-snug line-clamp-2">{subtitle}</p>}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
            <span className="font-semibold text-foreground">EstateFlow</span>
            <span>/</span>
            <span className="text-foreground truncate">Workspace</span>
          </div>
        )}
        {/* Mobile theme toggle next to title */}
        <div className="sm:hidden shrink-0">
          <ThemeToggle />
        </div>
      </div>

      {/* Right: Search, Role, Actions — wraps below title on mobile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0 flex-wrap sm:flex-nowrap sm:justify-end">
        {/* Global Search / Command Palette Trigger */}
        <button
          type="button"
          onClick={() => {
            setCmdQuery('');
            setCmdOpen(true);
          }}
          className="relative hidden lg:flex items-center w-48 xl:w-64 2xl:w-80 h-10 rounded-full pl-9 pr-3 text-sm bg-muted/70 hover:bg-accent/70 text-muted-foreground transition-colors shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)] cursor-pointer text-left"
        >
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-primary" />
          <span className="flex-1 truncate">Quick jump, search CRM...</span>
          <kbd className="pointer-events-none h-5 select-none items-center gap-1 rounded-full bg-card px-2 font-mono text-[10px] font-medium text-muted-foreground flex shadow-2xs">
            ⌘K
          </kbd>
        </button>

        {/* Global Today's Brief Pill */}
        <button
          type="button"
          onClick={() => setBriefOpen(true)}
          className="hidden sm:inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-600 text-white text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_3px_0_0_#047857,0_6px_14px_-3px_rgba(16,185,129,0.35)] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-[0_1px_0_0_#047857] transition-all cursor-pointer whitespace-nowrap"
          title="Open Today's Follow-Ups & New Leads"
        >
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
          </span>
          <span>
            Today: {briefCounts.followups} Follow-up{briefCounts.followups === 1 ? '' : 's'} · {briefCounts.leads} Lead{briefCounts.leads === 1 ? '' : 's'}
          </span>
        </button>

        {/* Active Role & Profile Indicator */}
        {currentUser && (
          <Link
            href="/profile"
            className="flex items-center gap-1.5 hover:opacity-85 transition cursor-pointer min-w-0"
            title="Manage Profile & Settings"
          >
            {currentUser.avatar_url && (
              <img
                src={currentUser.avatar_url}
                alt={currentUser.full_name}
                className="h-6 w-6 rounded-full object-cover border border-border shrink-0"
              />
            )}
            <Badge
              variant={currentUser.role === 'admin' ? 'default' : 'secondary'}
              className={`rounded-full text-[10px] font-semibold py-1 px-2 sm:px-3 flex items-center gap-1 uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                currentUser.role === 'admin'
                  ? 'bg-primary hover:bg-primary/90 text-primary-foreground'
                  : 'bg-muted text-foreground border-border'
              }`}
            >
              {currentUser.role === 'admin' ? (
                <Shield className="h-3 w-3" />
              ) : (
                <UserCheck className="h-3 w-3" />
              )}
              <span className="hidden sm:inline">
                {currentUser.role === 'admin' ? 'Admin Access' : 'Sales Rep'}
              </span>
              <span className="sm:hidden">
                {currentUser.role === 'admin' ? 'Admin' : 'Sales'}
              </span>
            </Badge>
          </Link>
        )}

        {/* Dark / Light Mode Toggle (tablet/desktop; mobile sits next to title) */}
        <div className="hidden sm:block shrink-0">
          <ThemeToggle />
        </div>

        {actionButton && (
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap min-w-0 [&>*]:max-w-full">
            {actionButton}
          </div>
        )}
      </div>
    </header>

    {/* Interactive Command Palette */}
    <AnimatePresence>
      {cmdOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => setCmdOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-start justify-center pt-[14vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-card shadow-2xl ring-1 ring-black/[0.06] dark:ring-white/[0.1] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border/50">
              <Search className="h-4 w-4 text-primary shrink-0" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to page or workflow..."
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-muted text-muted-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {quickRoutes.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No matching pages found.</p>
              ) : (
                quickRoutes.map((route) => {
                  const Icon = route.icon;
                  return (
                    <button
                      key={route.href}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        router.push(route.href);
                      }}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl hover:bg-accent/80 transition-colors text-left group cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/12 text-primary shrink-0">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{route.label}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{route.desc}</p>
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    <TodayBriefDrawer open={briefOpen} onClose={() => setBriefOpen(false)} />
    </>
  );
}
