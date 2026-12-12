import React from 'react';

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  /** Accessible name (required: icon-only buttons have no text). */
  label: string;
  variant?: 'standard' | 'tonal' | 'outlined' | 'filled' | 'raised';
  theme?: 'primary' | 'secondary' | 'tertiary' | 'success' | 'warning' | 'error' | 'info';
  dense?: boolean;
}

/** Forge `<forge-icon-button>`; the host is the button (see Button). Children are the icon (e.g. a lucide SVG). */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, variant = 'standard', theme = 'primary', dense = true, type = 'button', disabled, onClick, children, ...props }, ref) =>
    React.createElement(
      'forge-icon-button',
      {
        ref,
        variant,
        theme,
        type,
        role: 'button',
        'aria-label': label,
        title: label,
        ...(dense ? { dense: '' } : {}),
        ...(disabled ? { disabled: '', 'aria-disabled': 'true' } : {}),
        onClick: disabled ? undefined : onClick,
        ...props,
      },
      children
    )
);
IconButton.displayName = 'IconButton';
