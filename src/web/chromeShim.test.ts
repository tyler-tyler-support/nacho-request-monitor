import { installChromeShim } from './chromeShim';

const makeTarget = (): any => ({});

describe('installChromeShim', () => {
  beforeEach(() => localStorage.clear());

  it('does nothing when real chrome.storage exists', () => {
    const real = { storage: { local: {} } };
    const target: any = { chrome: real };
    installChromeShim(target);
    expect(target.chrome).toBe(real);
  });

  it('installs chrome.storage.local with promise and callback forms', async () => {
    const target = makeTarget();
    installChromeShim(target, { seed: {} });
    await target.chrome.storage.local.set({ a: 1 });
    expect(await target.chrome.storage.local.get('a')).toEqual({ a: 1 });
    const viaCb = await new Promise((resolve) => target.chrome.storage.local.get(['a'], resolve));
    expect(viaCb).toEqual({ a: 1 });
  });

  it('returns everything when get() is called with null', async () => {
    const target = makeTarget();
    installChromeShim(target, { seed: { local: { x: 1, y: 2 } } });
    expect(await target.chrome.storage.local.get(null)).toEqual({ x: 1, y: 2 });
  });

  it('applies defaults passed as an object to get()', async () => {
    const target = makeTarget();
    installChromeShim(target, { seed: {} });
    expect(await target.chrome.storage.sync.get({ retentionDays: 7 })).toEqual({ retentionDays: 7 });
  });

  it('fires onChanged listeners with old/new values', async () => {
    const target = makeTarget();
    installChromeShim(target, { seed: { local: { k: 1 } } });
    const listener = jest.fn();
    target.chrome.storage.onChanged.addListener(listener);
    await target.chrome.storage.local.set({ k: 2 });
    expect(listener).toHaveBeenCalledWith({ k: { oldValue: 1, newValue: 2 } }, 'local');
    target.chrome.storage.onChanged.removeListener(listener);
    await target.chrome.storage.local.set({ k: 3 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('supports remove and clear', async () => {
    const target = makeTarget();
    installChromeShim(target, { seed: { local: { a: 1, b: 2 } } });
    await target.chrome.storage.local.remove('a');
    expect(await target.chrome.storage.local.get(null)).toEqual({ b: 2 });
    await target.chrome.storage.local.clear();
    expect(await target.chrome.storage.local.get(null)).toEqual({});
  });

  it('persists to localStorage and does not re-seed existing data', async () => {
    const first = makeTarget();
    installChromeShim(first, { seed: { local: { a: 1 } } });
    await first.chrome.storage.local.set({ a: 5 });
    const second = makeTarget();
    installChromeShim(second, { seed: { local: { a: 1 } } });
    expect(await second.chrome.storage.local.get('a')).toEqual({ a: 5 });
  });

  it('stubs tabs.query with an active tab on the seeded hostname', async () => {
    const target = makeTarget();
    installChromeShim(target, { seed: {}, activeTabUrl: 'https://demo.data.socrata.com/' });
    const tabs = await target.chrome.tabs.query({ active: true, currentWindow: true });
    expect(tabs[0].url).toBe('https://demo.data.socrata.com/');
  });

  it('stubs the remaining APIs the popup touches without throwing', async () => {
    const target = makeTarget();
    installChromeShim(target, { seed: {} });
    const c = target.chrome;
    expect(await c.cookies.getAll({})).toEqual([]);
    expect(() => c.tabs.onUpdated.addListener(() => {})).not.toThrow();
    expect(() => c.windows.onFocusChanged.addListener(() => {})).not.toThrow();
    expect(() => c.alarms.create('x', { periodInMinutes: 1 })).not.toThrow();
    expect(() => c.runtime.sendMessage({ type: 'refreshSocrataCases' })).not.toThrow();
    expect(c.runtime.getURL('a.png')).toBe('a.png');
  });
});
