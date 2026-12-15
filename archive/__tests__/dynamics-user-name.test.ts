/**
 * @jest-environment jsdom
 */
// #3: the Dynamics helper must never invent a user name. If the signed-in user can't be detected the
// helper returns null (callers already handle that), instead of caching a hard-coded personal name.

const store: Record<string, unknown> = {};

const loadHelper = () => {
  jest.resetModules();
  (global as any).chrome = {
    storage: {
      local: {
        get: jest.fn(async (key: string) => (key in store ? { [key]: store[key] } : {})),
        set: jest.fn(async (items: Record<string, unknown>) => Object.assign(store, items)),
      },
      sync: { get: jest.fn(async () => ({})), set: jest.fn(async () => undefined) },
      onChanged: { addListener: jest.fn() },
    },
    runtime: { sendMessage: jest.fn(), getURL: (p: string) => p, onMessage: { addListener: jest.fn() } },
  };
  return jest.requireActual('../content-scripts/dynamics-helper.js') as {
    getCurrentUserName: () => Promise<string | null>;
    resetUserNameCache: () => void;
  };
};

const detect = async (helper: ReturnType<typeof loadHelper>) => {
  const p = helper.getCurrentUserName();
  await jest.advanceTimersByTimeAsync(600);
  return p;
};

describe('Dynamics helper current user name', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    Object.keys(store).forEach((k) => delete store[k]);
    document.body.innerHTML = '';
  });
  afterEach(() => jest.useRealTimers());

  it('uses the display name shown in the CRM account control', async () => {
    document.body.innerHTML = '<div id="mectrl_currentAccount_primary">Alex Demo</div>';
    const helper = loadHelper();
    expect(await detect(helper)).toBe('Alex Demo');
    expect(store.currentUserName).toBe('Alex Demo');
  });

  it('derives the name from the account email when no display name is present', async () => {
    document.body.innerHTML = '<div id="mectrl_currentAccount_secondary">sam.sample@example.com</div>';
    const helper = loadHelper();
    expect(await detect(helper)).toBe('Sam Sample');
  });

  it('prefers a name persisted from an earlier page load', async () => {
    store.currentUserName = 'Stored Person';
    const helper = loadHelper();
    expect(await detect(helper)).toBe('Stored Person');
  });

  it('returns null and stores nothing when the user cannot be detected (no hard-coded fallback)', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const helper = loadHelper();
    expect(await detect(helper)).toBeNull();
    expect(store.currentUserName).toBeUndefined();
    warn.mockRestore();
  });
});
