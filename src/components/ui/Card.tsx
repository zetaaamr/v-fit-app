import React from 'react';
import styles from './Card.module.css';
import { cn } from '@/lib/utils';

export type CardPadding = 'none' | 'sm' | 'md' | 'lg';
export type CardVariant = 'default' | 'noBorder' | 'elevated';

export interface CardProps {
  children: React.ReactNode;
  padding?: CardPadding;
  variant?: CardVariant;
  className?: string;
  as?: 'div' | 'article' | 'section' | 'li';
}

const paddingMap: Record<CardPadding, string> = {
  none: styles.padNone,
  sm:   styles.padSm,
  md:   styles.padMd,
  lg:   styles.padLg,
};

export function Card({
  children,
  padding = 'md',
  variant = 'default',
  className,
  as: Tag = 'div',
}: CardProps) {
  return (
    <Tag
      className={cn(
        styles.card,
        variant !== 'default' && styles[variant],
        paddingMap[padding],
        className
      )}
    >
      {children}
    </Tag>
  );
}
