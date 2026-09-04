import React from 'react';
import styles from './Section.module.css';
import { cn } from '@/lib/utils';

export type SectionSpacing = 'none' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export interface SectionProps {
  children: React.ReactNode;
  spacing?: SectionSpacing;
  className?: string;
  id?: string;
  as?: 'section' | 'div' | 'article';
}

const spacingMap: Record<SectionSpacing, string> = {
  none: styles.spaceNone,
  sm:   styles.spaceSm,
  md:   styles.spaceMd,
  lg:   styles.spaceLg,
  xl:   styles.spaceXl,
  '2xl': styles.space2xl,
};

export function Section({
  children,
  spacing = 'lg',
  className,
  id,
  as: Tag = 'section',
}: SectionProps) {
  return (
    <Tag id={id} className={cn(styles.section, spacingMap[spacing], className)}>
      {children}
    </Tag>
  );
}
