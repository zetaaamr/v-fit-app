import { AlertCircle } from 'lucide-react';
import styles from './EmptyState.module.css';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  description?: string;
  retry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'An unexpected error occurred. Please try again.',
  retry,
}: ErrorStateProps) {
  return (
    <div className={styles.wrapper} role="alert">
      <div
        className={styles.iconWrapper}
        aria-hidden="true"
        style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}
      >
        <AlertCircle size={24} />
      </div>
      <p className={styles.title}>{title}</p>
      <p className={styles.description}>{description}</p>
      {retry && (
        <Button variant="secondary" size="md" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}
