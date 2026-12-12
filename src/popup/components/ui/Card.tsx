import React from 'react';

export type CardPadding = 'sm' | 'md' | 'lg';

const PADDING: Record<CardPadding, string> = { sm: '16px', md: '24px', lg: '32px' };

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  noPadding?: boolean;
  /**
   * Padding *inside* the card border (via `--forge-card-padding`). Use this instead of
   * Tailwind `p-*` classes, which pad the `<forge-card>` host — outside its border.
   */
  padding?: CardPadding;
}

/** Forge `<forge-card>`. */
export const Card: React.FC<CardProps> = ({ noPadding, padding, className, style, children, ...props }) => {
  // The visible surface is inside the host, so a host background would show *behind* it.
  const { backgroundColor, ...rest } = style ?? {};
  const merged = {
    ...rest,
    ...(padding ? { '--forge-card-padding': PADDING[padding] } : {}),
    ...(backgroundColor ? { '--forge-card-background': backgroundColor } : {}),
  };
  return React.createElement(
    'forge-card',
    {
      ...(noPadding ? { 'no-padding': '' } : {}),
      class: className,
      style: Object.keys(merged).length ? merged : undefined,
      ...props,
    },
    children
  );
};
