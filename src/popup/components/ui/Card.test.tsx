import { render } from '@testing-library/react';
import { Card } from './Card';

const host = (el: React.ReactElement) => render(el).container.querySelector('forge-card') as HTMLElement;

describe('Card', () => {
  it('uses Forge default padding when no padding prop is given', () => {
    const el = host(<Card>x</Card>);
    expect(el).not.toHaveAttribute('no-padding');
    expect(el.style.getPropertyValue('--forge-card-padding')).toBe('');
  });

  it.each([
    ['sm', '16px'],
    ['md', '24px'],
    ['lg', '32px'],
  ] as const)('padding=%s sets --forge-card-padding inside the card (%s)', (size, value) => {
    const el = host(<Card padding={size}>x</Card>);
    expect(el).not.toHaveAttribute('no-padding');
    expect(el.style.getPropertyValue('--forge-card-padding')).toBe(value);
  });

  it('noPadding still removes padding', () => {
    expect(host(<Card noPadding>x</Card>)).toHaveAttribute('no-padding');
  });

  it('applies backgroundColor to the card surface via --forge-card-background', () => {
    const el = host(<Card padding="sm" style={{ backgroundColor: 'rgb(250, 230, 230)' }}>x</Card>);
    expect(el.style.getPropertyValue('--forge-card-background')).toBe('rgb(250, 230, 230)');
    expect(el.style.backgroundColor).toBe('');
  });
});
