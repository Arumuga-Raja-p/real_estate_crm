'use client';

import { useEffect } from 'react';
import { motion, useMotionValue, useTransform, animate, useReducedMotion } from 'motion/react';

interface CountProps {
  value: number;
  format: (n: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}

export function Count({ value, format, duration = 1, delay = 0, className }: CountProps) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));

  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] });
    return () => controls.stop();
  }, [value, duration, delay, reduce, mv]);

  return <motion.span className={className}>{text}</motion.span>;
}
