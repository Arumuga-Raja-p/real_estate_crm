'use client';

import React from 'react';
import { motion } from 'motion/react';

export const EXPO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function StaggerGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.06,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.5, ease: EXPO_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// Skeletons moved to ./Skeletons (shimmer + content-shaped). Re-exported so
// existing imports keep working.
export { KpiRowSkeleton, CardGridSkeleton, DashboardSkeleton } from './Skeletons';
