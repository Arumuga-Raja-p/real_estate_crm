import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className = '' }: EmptyStateProps) {
  return (
    <div className={`p-8 sm:p-12 text-center space-y-3 ${className}`}>
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-muted shadow-card">
        <Icon className="h-6 w-6 text-muted-foreground" />
      </div>
      <p className="text-sm text-foreground font-semibold">{title}</p>
      {description && (
        <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">{description}</p>
      )}
      {action && <div className="pt-1 flex items-center justify-center">{action}</div>}
    </div>
  );
}
