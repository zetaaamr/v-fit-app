import React from 'react';
import { cn } from '@/lib/utils';

type HeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
type HeadingSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
type HeadingWeight = 'regular' | 'medium' | 'semibold' | 'bold';

export interface HeadingProps {
  as?: HeadingLevel;
  size?: HeadingSize;
  weight?: HeadingWeight;
  className?: string;
  children: React.ReactNode;
  id?: string;
}

const sizeMap: Record<HeadingSize, React.CSSProperties> = {
  sm:  { fontSize: 'var(--text-xl)',  letterSpacing: 'var(--tracking-snug)' },
  md:  { fontSize: 'var(--text-2xl)', letterSpacing: 'var(--tracking-snug)' },
  lg:  { fontSize: 'var(--text-3xl)', letterSpacing: 'var(--tracking-tight)' },
  xl:  { fontSize: 'var(--text-4xl)', letterSpacing: 'var(--tracking-tight)' },
  '2xl': { fontSize: 'var(--text-5xl)', letterSpacing: 'var(--tracking-tight)' },
  '3xl': { fontSize: 'var(--text-6xl)', letterSpacing: 'var(--tracking-tight)' },
  '4xl': { fontSize: 'var(--text-7xl)', letterSpacing: 'var(--tracking-tight)' },
};

const weightMap: Record<HeadingWeight, React.CSSProperties> = {
  regular:  { fontWeight: 'var(--weight-regular)' },
  medium:   { fontWeight: 'var(--weight-medium)' },
  semibold: { fontWeight: 'var(--weight-semibold)' },
  bold:     { fontWeight: 'var(--weight-bold)' },
};

export function Heading({
  as: Tag = 'h2',
  size = 'lg',
  weight = 'bold',
  className,
  children,
  id,
}: HeadingProps) {
  const style: React.CSSProperties = {
    fontFamily: 'var(--font-display)',
    lineHeight: 'var(--leading-tight)',
    color: 'var(--color-text-primary)',
    ...sizeMap[size],
    ...weightMap[weight],
  };

  return (
    <Tag className={cn(className)} style={style} id={id}>
      {children}
    </Tag>
  );
}
