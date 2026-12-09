'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Building2,
  Users,
  LayoutDashboard,
  CheckCircle2,
  Shield,
  UserCheck,
  ChevronsUpDown,
  User,
  LogOut,
  X,
  CalendarDays,
  BarChart3,
  Wallet,
} from 'lucide-react';
import { crmService } from '@/lib/crm-service';
import { Profile } from '@/lib/types/crm';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';

interface AppSidebarProps {
  open?: boolean;
  onClose?: () => void;
}

export function AppSidebar({ open = false, onClose }: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);

  useEffect(() => {
    void Promise.resolve().then(() => setCurrentUser(crmService.getCurrentUser()));

    const handleUserChange = () => {
      setCurrentUser(crmService.getCurrentUser());
    };
    window.addEventListener('crm-user-changed', handleUserChange);
    return () => window.removeEventListener('crm-user-changed', handleUserChange);
  }, []);

  const handleSignOut = async () => {
    await crmService.signOut();
    toast.success('Signed out.');
    router.push('/login');
  };

  const navItems = [
    { href: '/', label: 'Overview', icon: LayoutDashboard },
    { href: '/leads', label: 'Leads & Pipeline', icon: Users, badge: '7 Stages' },
    { href: '/calendar', label: 'Calendar', icon: CalendarDays },
    { href: '/properties', label: 'Inventory & Units', icon: Building2 },
    { href: '/bookings', label: 'Bookings Log', icon: CheckCircle2 },
    { href: '/accounts', label: 'Site Accounts', icon: Wallet },
    ...(currentUser?.role === 'admin'
      ? [
          { href: '/reports', label: 'Reports', icon: BarChart3 },
          { href: '/team', label: 'Team Management', icon: Shield },
        ]
      : []),
  ];

  return (
    <aside
      className={`
        bg-sidebar flex-col shrink-0 select-none shadow-[4px_0_24px_-6px_rgba(16,24,40,0.06)] dark:shadow-[4px_0_24px_-6px_rgba(0,0,0,0.45)]
        w-64 xl:w-72 lg:flex lg:sticky lg:top-0 lg:h-screen
        ${open
          ? 'flex fixed inset-y-0 left-0 z-50 h-screen w-[85vw] max-w-72 shadow-2xl animate-in slide-in-from-left duration-200'
          : 'hidden'}
      `}
    >
      {/* Workspace / Brand Header */}
      <div className="h-16 sm:h-20 flex items-center justify-between px-4 sm:px-5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground font-bold shadow-glow-primary-sm">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm tracking-tight text-foreground">
                EstateFlow
              </span>
              <Badge variant="secondary" className="rounded-full text-[9px] font-semibold px-1.5 py-0 h-4 bg-primary/15 text-primary">
                CRM
              </Badge>
            </div>
            <span className="text-[11px] text-muted-foreground">
              Sales & Bookings Hub
            </span>
          </div>
        </div>
        {/* Mobile close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className="lg:hidden flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-7">
        {/* Main Nav */}
        <div>
          <div className="px-3 mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Platform
          </div>
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`relative flex items-center justify-between px-4 py-3 text-sm font-medium rounded-full transition-colors ${
                    isActive
                      ? 'text-primary-foreground font-semibold'
                      : 'text-muted-foreground hover:text-foreground hover:bg-accent/70'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="activeNavPill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-primary to-primary/90 shadow-glow-primary-sm"
                    />
                  )}
                  <div className="relative z-10 flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${isActive ? 'text-primary-foreground' : 'text-muted-foreground'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={`relative z-10 text-[10px] font-normal ${isActive ? 'text-primary-foreground/80' : 'text-muted-foreground/80'}`}>
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <Separator />
      </div>

      {/* User Profile & Role Switcher Footer */}
      {currentUser && (
        <div className="p-4 border-t border-border/60 bg-background">
          <div className="flex items-center justify-between p-2 rounded-3xl border border-border/70 bg-card hover:border-foreground/20 transition-colors">
            {/* Direct Link to Profile */}
            <Link
              href="/profile"
              className="flex items-center gap-2.5 min-w-0 flex-1 p-1 rounded-2xl hover:bg-muted transition text-left cursor-pointer group"
              title="Click to view and edit profile"
            >
              <div className="relative shrink-0">
                {currentUser.avatar_url ? (
                  <img
                    src={currentUser.avatar_url}
                    alt={currentUser.full_name}
                    className="h-8 w-8 rounded-full object-cover border border-border group-hover:ring-2 group-hover:ring-foreground/20 transition"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-foreground font-bold text-xs border border-border transition">
                    {currentUser.role === 'admin' ? (
                      <Shield className="h-4 w-4 text-foreground" />
                    ) : (
                      <UserCheck className="h-4 w-4 text-foreground" />
                    )}
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-background" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-foreground truncate transition-colors">
                  {currentUser.full_name}
                </div>
                <div className="text-[10px] text-muted-foreground truncate">
                  {currentUser.email}
                </div>
              </div>
            </Link>

            {/* Role Switcher Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger
                className="p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer shrink-0"
                title="Switch Role or Account"
              >
                <ChevronsUpDown className="h-4 w-4" />
                <span className="sr-only">Toggle user menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="end" className="w-64 mb-2">
                <Link href="/profile">
                  <DropdownMenuItem className="cursor-pointer text-xs font-medium py-2">
                      <User className="h-3.5 w-3.5 mr-2 text-foreground" />
                    View & Edit Profile
                  </DropdownMenuItem>
                </Link>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                  className="cursor-pointer text-xs font-medium py-2 text-destructive"
                >
                  <LogOut className="h-3.5 w-3.5 mr-2" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      )}
    </aside>
  );
}
