import React from 'react';
import { cn } from '@/lib/utils';

type TextSize = 'xs' | 'sm' | 'base' | 'lg' | 'xl';
type TextWeight = 'regular' | 'medium' | 'semibold' | 'bold';
type TextColor = 'primary' | 'secondary' | 'accent' | 'inverse' | 'success';
type TextAs = 'p' | 'span' | 'div' | 'label' | 'li' | 'strong' | 'em';

export interface TextProps {
  as?: TextAs;
  size?: TextSize;
  weight?: TextWeight;
  color?: TextColor;
  className?: string;
  children: React.ReactNode;
  id?: string;
  htmlFor?: string;
}

const sizeMap: Record<TextSize, React.CSSProperties> = {
  xs:   { fontSize: 'var(--text-xs)' },
  sm:   { fontSize: 'var(--text-sm)' },
  base: { fontSize: 'var(--text-base)' },
  lg:   { fontSize: 'var(--text-lg)' },
  xl:   { fontSize: 'var(--text-xl)' },
};

const weightMap: Record<TextWeight, React.CSSProperties> = {
  regular:  { fontWeight: 'var(--weight-regular)' },
  medium:   { fontWeight: 'var(--weight-medium)' },
  semibold: { fontWeight: 'var(--weight-semibold)' },
  bold:     { fontWeight: 'var(--weight-bold)' },
};

const colorMap: Record<TextColor, React.CSSProperties> = {
  primary:  { color: 'var(--color-text-primary)' },
  secondary: { color: 'var(--color-text-secondary)' },
  accent:   { color: 'var(--color-accent)' },
  inverse:  { color: 'var(--color-bg)' },
  success:  { color: 'var(--color-success)' },
};

export function Text({
  as: Tag = 'p',
  size = 'base',
  weight = 'regular',
  color = 'primary',
  className,
  children,
  ...rest
}: TextProps) {
  const style: React.CSSProperties = {
    fontFamily: 'var(--font-body)',
    lineHeight: 'var(--leading-normal)',
    ...sizeMap[size],
    ...weightMap[weight],
    ...colorMap[color],
  };

  return (
    <Tag className={cn(className)} style={style} {...rest}>
      {children}
    </Tag>
  );
}
