import React from 'react';
import { cn } from '@shared/utils/cn';

export interface DisclosureProps {
  open: boolean;
  onToggle: () => void;
  /** Content of the clickable header row (left-aligned; chevron is added on the right or left). */
  header: React.ReactNode;
  children?: React.ReactNode;
  /** Place the chevron before the header content instead of after it. */
  chevronStart?: boolean;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
}

/**
 * Forge `<forge-expansion-panel>` + `<forge-open-icon>` driven by React state.
 * The header is a native full-width row (a `forge-button` centers its content, which
 * breaks title/description layouts); content is only mounted while open.
 */
export const Disclosure: React.FC<DisclosureProps> = ({
  open,
  onToggle,
  header,
  children,
  chevronStart = false,
  className,
  headerClassName,
  contentClassName,
}) => {
  const icon = React.createElement('forge-open-icon', {
    key: 'icon',
    ...(open ? { open: '' } : {}),
    ...(chevronStart ? { orientation: 'horizontal', rotation: 'half' } : {}),
    class: 'shrink-0 text-muted-foreground',
  });
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={cn(
          'flex w-full items-center gap-2 text-left bg-transparent border-0 cursor-pointer text-inherit',
          chevronStart ? '' : 'justify-between',
          headerClassName
        )}
      >
        {chevronStart && icon}
        <span className={cn('min-w-0', chevronStart ? 'flex flex-1 items-center gap-2' : 'flex-1')}>{header}</span>
        {!chevronStart && icon}
      </button>
      {children !== undefined &&
        React.createElement(
          'forge-expansion-panel',
          { ...(open ? { open: '' } : {}) },
          open ? <div className={contentClassName}>{children}</div> : null
        )}
    </div>
  );
};
