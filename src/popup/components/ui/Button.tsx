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

/** Forge `<forge-button>` wrapping a native button (Forge's required structure). */
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', type = 'button', children, ...props }, ref) => {
    const { variant: forgeVariant, theme } = FORGE_MAP[variant];
    return React.createElement(
      'forge-button',
      {
        variant: forgeVariant,
        theme,
        ...(size === 'sm' || size === 'icon' ? { dense: '' } : {}),
        class: cn(className),
      },
      <button ref={ref} type={type} {...props}>
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export { Button };
