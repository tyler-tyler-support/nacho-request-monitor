import { render } from '@testing-library/react';
import { Tabs } from './Tabs';

const items = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];

describe('Tabs selection reset', () => {
  it('remounts the tab bar when the value stops matching any tab, so Forge drops its stale selection', () => {
    const { container, rerender } = render(<Tabs value="a" onValueChange={() => {}} items={items} />);
    const before = container.querySelector('forge-tab-bar');
    rerender(<Tabs value="settings" onValueChange={() => {}} items={items} />);
    const after = container.querySelector('forge-tab-bar');
    expect(after).not.toBe(before);
    expect(container.querySelectorAll('forge-tab[selected]')).toHaveLength(0);
  });

  it('keeps the same tab bar while switching between matching values', () => {
    const { container, rerender } = render(<Tabs value="a" onValueChange={() => {}} items={items} />);
    const before = container.querySelector('forge-tab-bar');
    rerender(<Tabs value="b" onValueChange={() => {}} items={items} />);
    expect(container.querySelector('forge-tab-bar')).toBe(before);
  });
});
