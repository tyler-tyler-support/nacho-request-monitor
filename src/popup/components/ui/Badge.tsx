import React from 'react';
import { cn } from '@shared/utils/cn';

export type BadgeVariant =
  | 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'error';

const FORGE_THEME: Record<BadgeVariant, string> = {
  default: 'default',
  secondary: 'secondary',
  destructive: 'danger',
  outline: 'default',
  success: 'success',
  warning: 'warning',
  error: 'danger',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLElement> {
  variant?: BadgeVariant;
}

/** Forge `<forge-badge>`. */
function Badge({ className, variant = 'default', children, ...props }: BadgeProps) {
  return React.createElement(
    'forge-badge',
    { theme: FORGE_THEME[variant], class: cn(className), ...props },
    children
  );
}

export { Badge };
