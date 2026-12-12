import React from 'react';

interface AlertProps {
  variant?: 'default' | 'warning' | 'error' | 'success';
  children: React.ReactNode;
}

const THEME = { default: 'info', warning: 'warning', error: 'error', success: 'success' } as const;

/** Forge `<forge-inline-message>`. */
export const Alert: React.FC<AlertProps> = ({ variant = 'default', children }) =>
  React.createElement('forge-inline-message', { theme: THEME[variant], role: 'alert' }, children);

export const AlertTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h5 className="font-semibold mb-1">{children}</h5>
);

export const AlertDescription: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-sm opacity-90">{children}</div>
);
