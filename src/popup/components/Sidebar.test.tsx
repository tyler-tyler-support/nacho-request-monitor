import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Sidebar } from './Sidebar';

jest.mock('./StatusMonitor', () => ({ StatusMonitor: () => <div>status</div> }));
jest.mock('./CookieFooter', () => ({ CookieFooter: () => <div>cookies</div> }));

const setup = (compact: boolean, onTabChange = jest.fn()) => {
  const utils = render(<Sidebar activeTab="requests" onTabChange={onTabChange} compact={compact} />);
  return { ...utils, onTabChange };
};

describe('Sidebar compact mode (800px popup, 64px wide)', () => {
  // A text forge-button has a 64px minimum width and overflows the 48px compact column (#40),
  // so icon-only actions must use forge-icon-button with an accessible name.
  it.each(['Settings', 'Roadmap', 'Import JSON'])('renders %s as an icon button with an accessible name', (name) => {
    const { container } = setup(true);
    const btn = screen.getByRole('button', { name });
    expect(btn.closest('forge-icon-button')).not.toBeNull();
    expect(container.querySelector('nav')).toContainElement(btn);
  });

  it('does not render any text forge-button inside the compact nav', () => {
    const { container } = setup(true);
    expect(container.querySelector('nav forge-button')).toBeNull();
  });

  it('stacks each icon button on its own centered row', () => {
    setup(true);
    for (const name of ['Settings', 'Roadmap', 'Import JSON']) {
      const row = screen.getByRole('button', { name }).closest('forge-icon-button')!.parentElement!;
      expect(row).toHaveClass('flex', 'justify-center');
    }
  });

  it('still navigates when Settings or Roadmap is clicked', async () => {
    const { onTabChange } = setup(true);
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(onTabChange).toHaveBeenCalledWith('settings');
    await userEvent.click(screen.getByRole('button', { name: 'Roadmap' }));
    expect(onTabChange).toHaveBeenCalledWith('roadmap');
  });

  it('opens the file picker from the Import JSON icon button', async () => {
    const { container } = setup(true);
    const input = container.querySelector('#sidebar-import-file') as HTMLInputElement;
    const click = jest.spyOn(input, 'click');
    await userEvent.click(screen.getByRole('button', { name: 'Import JSON' }));
    expect(click).toHaveBeenCalled();
  });
});

describe('Sidebar full mode', () => {
  it('keeps labelled text buttons', () => {
    const { container } = setup(false);
    const nav = container.querySelector('nav') as HTMLElement;
    expect(within(nav).getByRole('button', { name: 'Settings' }).closest('forge-button')).not.toBeNull();
    expect(within(nav).getByRole('button', { name: 'Import JSON' }).closest('forge-button')).not.toBeNull();
    expect(container.querySelector('nav forge-icon-button')).toBeNull();
  });
});
