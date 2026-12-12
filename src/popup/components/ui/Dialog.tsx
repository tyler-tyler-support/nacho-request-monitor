import React, { useEffect, useRef } from 'react';
import { useForgeEvent } from './useForgeEvent';

export interface DialogProps {
  open: boolean;
  label: string;
  onClose: () => void;
  children: React.ReactNode;
}

type ForgeDialogEl = HTMLElement & { open?: boolean };

/** Forge `<forge-dialog>`; `onClose` fires on Esc/backdrop/close so the parent can reset `open`. */
export const Dialog: React.FC<DialogProps> = ({ open, label, onClose, children }) => {
  const ref = useRef<ForgeDialogEl>(null);
  useEffect(() => {
    if (ref.current) ref.current.open = open;
  }, [open]);
  useForgeEvent(ref, 'forge-dialog-close', () => onClose());
  return React.createElement(
    'forge-dialog',
    { ref, label, ...(open ? { open: '' } : {}) },
    <div className="p-4">
      <h2 className="text-lg font-semibold mb-4">{label}</h2>
      {children}
    </div>
  );
};
