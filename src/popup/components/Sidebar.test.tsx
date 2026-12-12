import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fireEvent, waitFor } from '@testing-library/react';
import { Sidebar } from './Sidebar';
import { buildJsonExport } from '@shared/utils/logExport';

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

describe('Sidebar Import JSON (#12)', () => {
  const importFile = (container: HTMLElement, text: string) => {
    const input = container.querySelector('#sidebar-import-file') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [{ text: async () => text, name: 'logs.json' }] } });
  };
  let setMock: jest.Mock;
  let alertMock: jest.SpyInstance;

  beforeEach(() => {
    setMock = jest.fn(async () => undefined);
    (global as any).chrome = { ...(global as any).chrome, storage: { ...(global as any).chrome?.storage, local: { set: setMock, get: jest.fn() } } };
    alertMock = jest.spyOn(window, 'alert').mockImplementation(() => undefined);
    Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, reload: jest.fn() } });
  });
  afterEach(() => jest.restoreAllMocks());

  it('imports a file produced by the log export, storing each logs:<host> key', async () => {
    const entry = { url: 'https://h.example.gov/a', method: 'GET', status: 500, ts: 1, requestId: 'r', domain: 'h.example.gov', duration: 1, sessionCookie: null, csrfToken: null, apiVersion: 'v2.0', resourceType: 'data', operation: 'read', format: 'json', errorCategory: 'server' } as const;
    const { container } = setup(false);
    importFile(container, buildJsonExport({ 'h.example.gov': [entry], 'i.example.gov': [entry] }, { includeCookies: false }));
    await waitFor(() => expect(setMock).toHaveBeenCalledTimes(2));
    expect(setMock).toHaveBeenCalledWith({ 'logs:h.example.gov': [entry] });
    expect(alertMock).toHaveBeenCalledWith('Imported 2 log collections successfully!');
  });

  it('rejects a JSON file that is not a log export instead of reporting success', async () => {
    const { container } = setup(false);
    importFile(container, '[1,2]');
    await waitFor(() => expect(alertMock).toHaveBeenCalled());
    expect(alertMock.mock.calls[0][0]).toMatch(/^Error importing data/);
    expect(setMock).not.toHaveBeenCalled();
  });

  it('ignores non-log keys and reports only what was imported', async () => {
    const { container } = setup(false);
    importFile(container, JSON.stringify({ theme: 'dark', 'logs:only.example.gov': [] }));
    await waitFor(() => expect(alertMock).toHaveBeenCalledWith('Imported 1 log collections successfully!'));
    expect(setMock).toHaveBeenCalledTimes(1);
  });
});
