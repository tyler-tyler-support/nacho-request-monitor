import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CookieFooter } from './CookieFooter';

type Log = { ts: number; sessionCookie: string | null; csrfToken: string | null };
let storage: Record<string, unknown>;
let setMock: jest.Mock;
let cookiesAll: jest.Mock;
let cookiesRemove: jest.Mock;
let tabsQuery: jest.Mock;

const mockChrome = () => {
  setMock = jest.fn(async (items: Record<string, unknown>) => Object.assign(storage, items));
  cookiesAll = jest.fn(async () => []);
  cookiesRemove = jest.fn(async () => undefined);
  tabsQuery = jest.fn(async () => [{ url: 'https://demo.data.socrata.com/page' }]);
  (global as any).chrome = {
    storage: {
      local: {
        get: jest.fn(async (keys: string | string[] | null) => {
          if (keys === null) return storage;
          return Object.fromEntries((keys as string[]).filter((k) => k in storage).map((k) => [k, storage[k]]));
        }),
        set: setMock,
      },
    },
    cookies: { getAll: cookiesAll, remove: cookiesRemove },
    tabs: { query: tabsQuery },
  };
};

const logs = (...rows: Log[]) => rows.map((r) => ({ ...r }));

beforeEach(() => {
  storage = {};
  mockChrome();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: jest.fn(async () => undefined) } });
});

describe('CookieFooter (full)', () => {
  it('shows dashes and disabled copy buttons until a cookie has been captured', async () => {
    render(<CookieFooter />);
    expect(await screen.findAllByText('—')).toHaveLength(2);
    expect(screen.getByTitle('No session cookie found')).toBeDisabled();
    expect(screen.getByTitle('No CSRF token found')).toBeDisabled();
  });

  it('shows the most recently captured session and CSRF values across all hostnames', async () => {
    storage = {
      'logs:a.example.gov': logs({ ts: 100, sessionCookie: 'old-session', csrfToken: 'old-csrf' }),
      'logs:b.example.gov': logs({ ts: 300, sessionCookie: 'new-session', csrfToken: null }, { ts: 200, sessionCookie: null, csrfToken: 'newest-csrf' }),
    };
    render(<CookieFooter />);
    expect(await screen.findByText('new-session')).toBeInTheDocument();
    expect(screen.getByText('newest-csrf')).toBeInTheDocument();
    expect(screen.queryByText('old-session')).not.toBeInTheDocument();
  });

  it('copies a value to the clipboard', async () => {
    storage = { 'logs:a.example.gov': logs({ ts: 1, sessionCookie: 'sess-1', csrfToken: 'csrf-1' }) };
    render(<CookieFooter />);
    await userEvent.click(await screen.findByRole('button', { name: /Session:/ }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('sess-1');
  });

  it('marks a changed value as new, and clears the mark once copied', async () => {
    storage = {
      lastSeenSession: 'previous-session',
      'logs:a.example.gov': logs({ ts: 1, sessionCookie: 'rotated-session', csrfToken: null }),
    };
    const { container } = render(<CookieFooter />);
    await screen.findByText('rotated-session');
    expect(container.querySelector('.bg-primary\\/10')).not.toBeNull();
    // not recorded as seen until the user copies it
    expect(setMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Session:/ }));
    await waitFor(() => expect(container.querySelector('.bg-primary\\/10')).toBeNull());
    expect(setMock).toHaveBeenCalledWith({ lastSeenSession: 'rotated-session' });
  });

  it('keeps a changed value marked across polls until it is copied (#105)', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      storage = {
        lastSeenSession: 'previous-session',
        lastSeenCsrf: 'previous-csrf',
        'logs:a.example.gov': logs({ ts: 1, sessionCookie: 'rotated-session', csrfToken: 'rotated-csrf' }),
      };
      const { container } = render(<CookieFooter />);
      await screen.findByText('rotated-session');
      expect(container.querySelectorAll('.bg-primary\\/10')).toHaveLength(2);
      await act(async () => { jest.advanceTimersByTime(11_000); });
      expect(container.querySelectorAll('.bg-primary\\/10')).toHaveLength(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('records the first value seen as the baseline without flagging it (#105)', async () => {
    storage = { 'logs:a.example.gov': logs({ ts: 1, sessionCookie: 'first-session', csrfToken: 'first-csrf' }) };
    const { container } = render(<CookieFooter />);
    await screen.findByText('first-session');
    expect(container.querySelector('.bg-primary\\/10')).toBeNull();
    await waitFor(() => expect(storage).toMatchObject({ lastSeenSession: 'first-session', lastSeenCsrf: 'first-csrf' }));
  });

  it('flags a value that rotates after the baseline was recorded (#105)', async () => {
    storage = { 'logs:a.example.gov': logs({ ts: 1, sessionCookie: 'first-session', csrfToken: null }) };
    const first = render(<CookieFooter />);
    await waitFor(() => expect(storage.lastSeenSession).toBe('first-session'));
    first.unmount();
    storage['logs:a.example.gov'] = logs({ ts: 2, sessionCookie: 'second-session', csrfToken: null });
    const { container } = render(<CookieFooter />);
    await screen.findByText('second-session');
    expect(container.querySelector('.bg-primary\\/10')).not.toBeNull();
  });
});

describe('CookieFooter clear cookies', () => {
  it('removes every cookie on the active tab hostname, with a URL built from its secure flag, domain and path', async () => {
    cookiesAll.mockResolvedValue([
      { name: 'a', domain: '.socrata.com', path: '/', secure: true },
      { name: 'b', domain: 'demo.data.socrata.com', path: '/app', secure: false },
    ]);
    render(<CookieFooter />);
    await userEvent.click(await screen.findByRole('button', { name: /Clear Cookies/ }));

    expect(cookiesAll).toHaveBeenCalledWith({ domain: 'demo.data.socrata.com' });
    expect(cookiesRemove).toHaveBeenCalledWith({ url: 'https://.socrata.com/', name: 'a' });
    expect(cookiesRemove).toHaveBeenCalledWith({ url: 'http://demo.data.socrata.com/app', name: 'b' });
    expect(await screen.findByText('Cookies Cleared')).toBeInTheDocument();
  });

  it('says so when there is nothing to clear', async () => {
    render(<CookieFooter />);
    await userEvent.click(await screen.findByRole('button', { name: /Clear Cookies/ }));
    expect(await screen.findByText('No Cookies Found')).toBeInTheDocument();
    expect(cookiesRemove).not.toHaveBeenCalled();
  });

  it('does nothing when the active tab has no URL', async () => {
    tabsQuery.mockResolvedValue([{}]);
    render(<CookieFooter />);
    await userEvent.click(await screen.findByRole('button', { name: /Clear Cookies/ }));
    expect(cookiesAll).not.toHaveBeenCalled();
  });
});

describe('CookieFooter (compact, popup sidebar)', () => {
  it('uses labelled icon buttons that are disabled without cookies', async () => {
    render(<CookieFooter compact />);
    expect(await screen.findByRole('button', { name: 'No session cookie found' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'No CSRF token found' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Clear cookies for current tab' })).toBeEnabled();
  });

  it('copies the session value from its icon button', async () => {
    storage = { 'logs:a.example.gov': logs({ ts: 1, sessionCookie: 'compact-sess', csrfToken: 'compact-csrf' }) };
    render(<CookieFooter compact />);
    await userEvent.click(await screen.findByRole('button', { name: /^Session: compact-sess/ }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('compact-sess');
  });
});
