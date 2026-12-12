import React from 'react';

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  /** Accessible name (required: icon-only buttons have no text). */
  label: string;
  variant?: 'standard' | 'tonal' | 'outlined' | 'filled' | 'raised';
  theme?: 'primary' | 'secondary' | 'tertiary' | 'success' | 'warning' | 'error' | 'info';
  dense?: boolean;
}

/** Forge `<forge-icon-button>` wrapping a native button; children are the icon (e.g. a lucide SVG). */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, variant = 'standard', theme = 'primary', dense = true, type = 'button', children, ...props }, ref) =>
    React.createElement(
      'forge-icon-button',
      { variant, theme, ...(dense ? { dense: '' } : {}) },
      <button ref={ref} type={type} aria-label={label} title={label} {...props}>
        {children}
      </button>
    )
);
IconButton.displayName = 'IconButton';
