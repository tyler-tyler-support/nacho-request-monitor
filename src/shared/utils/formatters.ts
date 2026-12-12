import { format } from 'date-fns';

/**
 * Format timestamp as local date/time
 */
export function formatLocalDateTime(timestamp: number): string {
  return format(new Date(timestamp), 'M/d, h:mm a');
}

/**
 * Format duration in milliseconds as human-readable string
 */
export function formatDuration(duration: number | null): string {
  if (duration === null) return '—';

  if (duration >= 1000) {
    return `${Math.round(duration / 1000)}s`;
  }

  return `${Math.round(duration)}ms`;
}

/**
 * Get status category for filtering
 */
export function getStatusCategory(status: number): '2xx' | '3xx' | '4xx' | '5xx' {
  if (status >= 200 && status < 300) return '2xx';
  if (status >= 300 && status < 400) return '3xx';
  if (status >= 400 && status < 500) return '4xx';
  return '5xx';
}

/**
 * Get color class based on duration relative to average
 */
export function getDurationColorClass(
  duration: number | null,
  avgDuration: number | null,
): string {
  if (duration === null || avgDuration === null) return '';

  const ratio = duration / avgDuration;

  if (ratio >= 2) return 'duration-very-slow';
  if (ratio >= 1.5) return 'duration-slow';
  if (ratio <= 0.5) return 'duration-fast';
  if (ratio <= 0.75) return 'duration-good';

  return '';
}
