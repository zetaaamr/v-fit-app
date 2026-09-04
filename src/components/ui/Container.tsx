import React from 'react';
import styles from './Container.module.css';
import { cn } from '@/lib/utils';

export type ContainerSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

export interface ContainerProps {
  children: React.ReactNode;
  size?: ContainerSize;
  className?: string;
  as?: 'div' | 'main' | 'section' | 'article' | 'header' | 'footer' | 'nav';
}

const sizeMap: Record<ContainerSize, string> = {
  sm:   styles.sm,
  md:   styles.md,
  lg:   styles.lg,
  xl:   styles.xl,
  '2xl': styles.xl2,
  full: styles.full,
};

export function Container({
  children,
  size = 'xl',
  className,
  as: Tag = 'div',
}: ContainerProps) {
  return (
    <Tag className={cn(styles.container, sizeMap[size], className)}>
      {children}
    </Tag>
  );
}
