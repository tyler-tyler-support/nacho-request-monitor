import React from 'react';

export interface TabItem {
  value: string;
  label: React.ReactNode;
  /** Optional trailing count/text shown next to the label. */
  count?: number;
  disabled?: boolean;
}

export interface TabsProps {
  value: string;
  onValueChange: (value: string) => void;
  items: TabItem[];
  vertical?: boolean;
  className?: string;
}

/** Forge `<forge-tab-bar>` / `<forge-tab>`. Selection is driven by click so it works with or without upgraded elements. */
export const Tabs: React.FC<TabsProps> = ({ value, onValueChange, items, vertical, className }) =>
  React.createElement(
    'forge-tab-bar',
    {
      // Forge keeps its last selection when `active-tab-name` is removed; remounting while no
      // tab matches (e.g. Settings/Roadmap are selected elsewhere) clears the stale indicator.
      key: items.some((i) => i.value === value) ? 'matched' : 'unmatched',
      role: 'tablist',
      class: className,
      ...(items.some((i) => i.value === value) ? { 'active-tab-name': value } : {}),
      ...(vertical ? { vertical: '' } : {}),
    },
    items.map((item) =>
      React.createElement(
        'forge-tab',
        {
          key: item.value,
          role: 'tab',
          name: item.value,
          'aria-selected': item.value === value,
          ...(item.value === value ? { selected: '' } : {}),
          ...(item.disabled ? { disabled: '' } : {}),
          onClick: () => !item.disabled && onValueChange(item.value),
        },
        item.label,
        item.count !== undefined ? <span className="ml-2 text-xs opacity-70">{item.count}</span> : null
      )
    )
  );
