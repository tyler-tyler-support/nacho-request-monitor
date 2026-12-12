import React, { useId } from 'react';

export interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hostClassName?: string;
}

/** Forge `<forge-field>` wrapping a native select (keeps native semantics, keyboard and tests). */
export const SelectField = React.forwardRef<HTMLSelectElement, SelectFieldProps>(
  ({ label, hostClassName, className, id, children, ...props }, ref) => {
    const autoId = useId();
    const selectId = id ?? autoId;
    return React.createElement(
      'forge-field',
      { variant: 'outlined', dense: '', 'popover-icon': '', class: hostClassName },
      label ? (
        <label slot="label" htmlFor={selectId}>
          {label}
        </label>
      ) : null,
      <select ref={ref} id={selectId} className={`appearance-none ${className ?? ''}`.trim()} {...props}>
        {children}
      </select>
    );
  }
);
SelectField.displayName = 'SelectField';
