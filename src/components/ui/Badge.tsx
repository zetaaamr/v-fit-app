import React from 'react';
import styles from './Badge.module.css';
import { cn } from '@/lib/utils';

export type BadgeVariant = 'default' | 'accent' | 'success' | 'outline';

export interface BadgeProps {
  variant?: BadgeVariant;
  label: string;
  icon?: React.ReactNode;
  className?: string;
}

export function Badge({ variant = 'default', label, icon, className }: BadgeProps) {
  return (
    <span className={cn(styles.badge, styles[variant], className)}>
      {icon && <span aria-hidden="true">{icon}</span>}
      {label}
    </span>
  );
}
