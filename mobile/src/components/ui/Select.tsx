import React from 'react';
import { ChevronDown } from 'lucide-react';
import styles from './Select.module.css';
import { cn } from '@/lib/utils';

export type SelectOption = {
  value: string;
  label: string;
};

export interface SelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label: string;
  options: SelectOption[];
  error?: string;
  id: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, options, error, id, className, ...rest }, ref) => {
    return (
      <div className={styles.fieldWrapper}>
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
        <div className={styles.selectWrapper}>
          <select
            ref={ref}
            id={id}
            className={cn(styles.select, error && styles.error, className)}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            {...rest}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
        </div>
        {error && (
          <span id={`${id}-error`} className={styles.errorMessage} role="alert">
            {error}
          </span>
        )}
      </div>
    );
  }
);

Select.displayName = 'Select';
