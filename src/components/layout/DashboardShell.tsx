'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { motion } from 'motion/react';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { crmService } from '@/lib/crm-service';

interface DashboardShellProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  actionButton?: React.ReactNode;
}

export function DashboardShell({
  children,
  title,
  subtitle,
  actionButton,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const pathname = usePathname();

  // Load the real Supabase Auth session once per page; components that need
  // the current user listen for the 'crm-user-changed' event this dispatches.
  React.useEffect(() => {
    void crmService.refreshCurrentUser();
  }, []);

  // Auto-close the mobile drawer whenever the route changes
  React.useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  // Prevent background scrolling while the mobile drawer is open
  React.useEffect(() => {
    if (!sidebarOpen) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = original;
    };
  }, [sidebarOpen]);

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar (desktop static + mobile drawer) */}
      <AppSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Mobile drawer scrim */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden cursor-pointer"
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <AppHeader
          title={title}
          subtitle={subtitle}
          actionButton={actionButton}
          onMenuClick={() => setSidebarOpen(true)}
        />
        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1 px-4 py-4 sm:px-6 sm:py-6 lg:px-5 lg:py-5 max-w-7xl w-full mx-auto space-y-6 overflow-x-clip"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}
