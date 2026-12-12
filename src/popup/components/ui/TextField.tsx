import React, { useId } from 'react';

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  /** Class applied to the forge-text-field host (layout, width). */
  hostClassName?: string;
}

/** Forge `<forge-text-field>` wrapping a native input (keeps native semantics and events). */
export const TextField = React.forwardRef<HTMLInputElement, TextFieldProps>(
  ({ label, hostClassName, className, id, ...props }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;
    return React.createElement(
      'forge-text-field',
      { variant: 'outlined', dense: '', class: hostClassName },
      label ? (
        <label slot="label" htmlFor={inputId}>
          {label}
        </label>
      ) : null,
      <input ref={ref} id={inputId} className={className} {...props} />
    );
  }
);
TextField.displayName = 'TextField';
