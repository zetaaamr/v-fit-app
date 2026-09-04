import React from 'react';
import styles from './IconButton.module.css';
import { cn } from '@/lib/utils';

export type IconButtonVariant = 'ghost' | 'outline';
export type IconButtonSize = 'sm' | 'md' | 'lg';

interface IconButtonBaseProps {
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  icon: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

type AsButton = IconButtonBaseProps &
  React.ButtonHTMLAttributes<HTMLButtonElement> & { as?: 'button'; href?: never };

type AsAnchor = IconButtonBaseProps &
  React.AnchorHTMLAttributes<HTMLAnchorElement> & { as: 'a'; href: string };

export type IconButtonProps = AsButton | AsAnchor;

export const IconButton = React.forwardRef<HTMLButtonElement, AsButton>(
  ({ label, variant = 'ghost', size = 'md', icon, className, style, ...rest }, ref) => {
    const classes = cn(styles.iconButton, styles[variant], styles[size], className);

    return (
      <button
        ref={ref}
        aria-label={label}
        title={label}
        className={classes}
        style={style}
        {...rest}
      >
        {icon}
      </button>
    );
  }
);

IconButton.displayName = 'IconButton';

/** Anchor variant — separate component, same visual style */
export function IconButtonLink({
  label,
  variant = 'ghost',
  size = 'md',
  icon,
  className,
  style,
  href,
  ...rest
}: AsAnchor) {
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      className={cn(styles.iconButton, styles[variant], styles[size], className)}
      style={style}
      {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}
    >
      {icon}
    </a>
  );
}
