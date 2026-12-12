import React from 'react';
import { cn } from '@shared/utils/cn';

export type ButtonVariant = 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
export type ButtonSize = 'default' | 'sm' | 'lg' | 'icon';

// shadcn-style variant names → Forge variant + theme
const FORGE_MAP: Record<ButtonVariant, { variant: string; theme: string }> = {
  default: { variant: 'filled', theme: 'primary' },
  destructive: { variant: 'filled', theme: 'error' },
  outline: { variant: 'outlined', theme: 'primary' },
  secondary: { variant: 'tonal', theme: 'secondary' },
  ghost: { variant: 'text', theme: 'primary' },
  link: { variant: 'link', theme: 'primary' },
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/**
 * Forge `<forge-button>`. In Forge v3 the host *is* the button (role, tabindex, Enter/Space
 * handling), so there is no inner native button: nesting one gave two tab stops and an axe
 * `nested-interactive` violation (#75). Props land on the host.
 */
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', type = 'button', disabled, onClick, children, ...props }, ref) => {
    const { variant: forgeVariant, theme } = FORGE_MAP[variant];
    return React.createElement(
      'forge-button',
      {
        ref,
        variant: forgeVariant,
        theme,
        type,
        role: 'button',
        ...(size === 'sm' || size === 'icon' ? { dense: '' } : {}),
        ...(disabled ? { disabled: '', 'aria-disabled': 'true' } : {}),
        class: cn(className),
        // A disabled host still receives clicks; swallow them here.
        onClick: disabled ? undefined : onClick,
        ...props,
      },
      children
    );
  }
);
Button.displayName = 'Button';

export { Button };
