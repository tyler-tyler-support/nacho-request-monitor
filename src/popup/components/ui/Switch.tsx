import React, { useEffect, useRef } from 'react';
import { useForgeEvent } from './useForgeEvent';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  className?: string;
}

type ForgeSwitchEl = HTMLElement & { on?: boolean };

/** Forge `<forge-switch>`. */
export const Switch: React.FC<SwitchProps> = ({
  checked, onCheckedChange, disabled, id, className, 'aria-label': ariaLabel,
}) => {
  const ref = useRef<ForgeSwitchEl>(null);
  useEffect(() => {
    if (ref.current) ref.current.on = checked;
  }, [checked]);
  useForgeEvent(ref, 'change', () => {
    onCheckedChange(Boolean(ref.current?.on));
  });
  return React.createElement('forge-switch', {
    ref,
    id,
    class: className,
    'aria-label': ariaLabel,
    ...(checked ? { on: '' } : {}),
    ...(disabled ? { disabled: '' } : {}),
  });
};
