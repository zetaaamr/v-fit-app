/* ==========================================================================
   V-FIT — Utility Functions
   Generic, reusable helpers. No business-specific logic here.
   ========================================================================== */

/**
 * Formats a price (in integer units) to a locale-aware currency string.
 * Example: formatPrice(1290000) → "Rp 1.290.000"
 */
export function formatPrice(
  amount: number,
  locale = 'id-ID',
  currency = 'IDR'
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Combines multiple class name strings, filtering out falsy values.
 * Lightweight alternative to clsx for V-FIT's CSS Module usage.
 *
 * Example: cn(styles.button, isActive && styles.active, className)
 */
export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * Returns a truncated string with an ellipsis if it exceeds maxLength.
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength).trimEnd() + '…';
}

/**
 * Converts a camelCase or snake_case string to a human-readable label.
 * Example: "preferredFit" → "Preferred Fit"
 */
export function toLabel(str: string): string {
  return str
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^\s/, '')
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Returns a pluralized label based on count.
 * Example: pluralize(1, 'item') → "1 item", pluralize(3, 'item') → "3 items"
 */
export function pluralize(count: number, singular: string, plural?: string): string {
  const pluralForm = plural ?? `${singular}s`;
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/**
 * Safely gets a nested property value without throwing.
 */
export function safeGet<T>(fn: () => T, fallback: T): T {
  try {
    return fn() ?? fallback;
  } catch {
    return fallback;
  }
}
