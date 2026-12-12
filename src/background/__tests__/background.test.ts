/**
 * Tests for the service worker. They load the real module (background.ts) against a fake `chrome`
 * and drive the listeners it registers, so what is tested is what ships.
 */

type Listener = (...args: any[]) => any;

let sync: Record<string, any>;
let local: Record<string, any>;
let tabs: Record<number, { url?: string }>;
const registered: Record<string, Listener[]> = {};

const chromeEvent = (name: string) => ({
  addListener: jest.fn((fn: Listener) => {
    (registered[name] ||= []).push(fn);
  }),
});

const pick = (store: Record<string, any>, keys?: string | string[] | Record<string, any> | null) => {
  if (keys == null) return { ...store };
  if (typeof keys === 'string') return keys in store ? { [keys]: store[keys] } : {};
  if (Array.isArray(keys)) return Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]]));
  return Object.fromEntries(Object.entries(keys).map(([k, d]) => [k, k in store ? store[k] : d]));
};

let mockChrome: any;
const buildChrome = () => {
  mockChrome = {
    storage: {
      sync: {
        get: jest.fn(async (keys?: any) => pick(sync, keys)),
        set: jest.fn(async (items: Record<string, any>) => void Object.assign(sync, items)),
      },
      local: {
        get: jest.fn(async (keys?: any) => pick(local, keys)),
        set: jest.fn(async (items: Record<string, any>) => void Object.assign(local, items)),
      },
      onChanged: chromeEvent('storage.onChanged'),
    },
    action: { setBadgeText: jest.fn(async () => undefined), setBadgeBackgroundColor: jest.fn(async () => undefined) },
    runtime: { onInstalled: chromeEvent('onInstalled'), onStartup: chromeEvent('onStartup'), onMessage: chromeEvent('onMessage') },
    alarms: { create: jest.fn(), clear: jest.fn(), onAlarm: chromeEvent('onAlarm') },
    tabs: {
      get: jest.fn(async (id: number) => {
        if (!(id in tabs)) throw new Error('No tab');
        return { id, ...tabs[id] };
      }),
      query: jest.fn(async () => []),
      onActivated: chromeEvent('tabs.onActivated'),
      onUpdated: chromeEvent('tabs.onUpdated'),
      onRemoved: chromeEvent('tabs.onRemoved'),
    },
    webRequest: {
      onBeforeRequest: chromeEvent('onBeforeRequest'),
      onBeforeSendHeaders: chromeEvent('onBeforeSendHeaders'),
      onCompleted: chromeEvent('onCompleted'),
    },
  };
  (global as any).chrome = mockChrome;
};

const loadWorker = () => {
  for (const k of Object.keys(registered)) delete registered[k];
  buildChrome();
  jest.isolateModules(() => {
    require('../background');
  });
};
// Some listeners start async work without returning it, so let pending promises settle after firing.
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const fire = async (name: string, ...args: any[]) => {
  await Promise.all((registered[name] || []).map((fn) => fn(...args)));
  await flush();
};

const HOST = 'demo.data.socrata.com';
const idHeader = (value = 'req-1') => [{ name: 'X-Socrata-RequestId', value }];
const completed = (over: Record<string, any> = {}) => ({
  tabId: 1,
  requestId: 'net-1',
  url: `https://${HOST}/api/views/abcd-1234/rows.json`,
  method: 'GET',
  statusCode: 500,
  responseHeaders: idHeader(),
  ...over,
});
const openTab = async (id = 1, url = `https://${HOST}/page`) => {
  tabs[id] = { url };
  await fire('tabs.onUpdated', id, { status: 'complete' }, { id, url });
};
const stored = () => (local[`logs:${HOST}`] as any[]) || [];

beforeEach(() => {
  sync = {};
  local = {};
  tabs = {};
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  loadWorker();
});
afterEach(() => jest.restoreAllMocks());

describe('Chrome API listeners', () => {
  it('registers every listener the worker depends on', () => {
    for (const name of ['onInstalled', 'onStartup', 'onMessage', 'onAlarm', 'tabs.onActivated', 'tabs.onUpdated', 'tabs.onRemoved', 'onBeforeRequest', 'onBeforeSendHeaders', 'onCompleted', 'storage.onChanged']) {
      expect(registered[name]?.length).toBeGreaterThan(0);
    }
  });
});

describe('install and startup', () => {
  it('writes the default settings and creates the daily purge alarm on install', async () => {
    await fire('onInstalled');
    expect(sync).toMatchObject({ retentionDays: 7, denylist: [], socrataCaseSettings: { enabled: false } });
    expect(mockChrome.alarms.create).toHaveBeenCalledWith('purgeOldLogs', { periodInMinutes: 1440 });
    expect(mockChrome.alarms.create).not.toHaveBeenCalledWith('refreshSocrataCases', expect.anything());
  });

  it('keeps settings the user already has', async () => {
    sync = { retentionDays: 30, denylist: ['x.example.gov'], socrataCaseSettings: { enabled: false, refreshInterval: 15 } };
    await fire('onInstalled');
    expect(sync.retentionDays).toBe(30);
    expect(sync.denylist).toEqual(['x.example.gov']);
  });

  it('also creates the case refresh alarm when the Socrata integration is enabled', async () => {
    sync = { socrataCaseSettings: { enabled: true, refreshInterval: 20 } };
    await fire('onInstalled');
    expect(mockChrome.alarms.create).toHaveBeenCalledWith('refreshSocrataCases', { periodInMinutes: 20, delayInMinutes: 1 });
  });

  it('recreates its alarms when the browser starts', async () => {
    sync = { socrataCaseSettings: { enabled: true, refreshInterval: 10 } };
    await fire('onStartup');
    expect(mockChrome.alarms.create).toHaveBeenCalledWith('purgeOldLogs', { periodInMinutes: 1440 });
    expect(mockChrome.alarms.create).toHaveBeenCalledWith('refreshSocrataCases', { periodInMinutes: 10 });
  });
});

describe('request capture (onCompleted)', () => {
  it('logs a same-host response that carries X-Socrata-RequestId, classified and timed', async () => {
    await openTab();
    await fire('onBeforeRequest', { requestId: 'net-1', tabId: 1 });
    await fire('onCompleted', completed());
    expect(stored()).toHaveLength(1);
    expect(stored()[0]).toMatchObject({
      requestId: 'req-1', status: 500, method: 'GET', domain: HOST, apiVersion: 'v2.0', resourceType: 'data', operation: 'read', format: 'json', errorCategory: 'server',
    });
    expect(typeof stored()[0].duration).toBe('number');
  });

  it('leaves the duration null when the start of the request was never seen', async () => {
    await openTab();
    await fire('onCompleted', completed());
    expect(stored()[0].duration).toBeNull();
  });

  it.each([
    ['without the X-Socrata-RequestId header', { responseHeaders: [{ name: 'Content-Type', value: 'application/json' }] }],
    ['with an empty request id', { responseHeaders: idHeader('  ') }],
    ['from a different host than the tab', { url: 'https://other.example.com/api/views/abcd-1234' }],
    ['for a background request (tabId -1)', { tabId: -1 }],
    ['for a tab the worker has not seen', { tabId: 99 }],
  ])('does not log a response %s', async (_label, over) => {
    await openTab();
    await fire('onCompleted', completed(over));
    expect(stored()).toEqual([]);
  });

  it('does not log hosts on the denylist (case-insensitive)', async () => {
    sync.denylist = [HOST.toUpperCase()];
    await openTab();
    await fire('onCompleted', completed());
    expect(stored()).toEqual([]);
  });

  it('attaches the session cookie and CSRF token seen on the request headers', async () => {
    await openTab();
    await fire('onBeforeSendHeaders', {
      tabId: 1,
      url: `https://${HOST}/api/x`,
      requestHeaders: [{ name: 'Cookie', value: '_frontend_session=SESS; socrata-csrf-token=CSRF; other=1' }],
    });
    await fire('onCompleted', completed());
    expect(stored()[0]).toMatchObject({ sessionCookie: 'SESS', csrfToken: 'CSRF' });
  });

  it('puts the newest entry first and drops entries older than the retention window', async () => {
    sync.retentionDays = 1;
    local[`logs:${HOST}`] = [{ ts: Date.now() - 3 * 86_400_000, requestId: 'ancient' }, { ts: Date.now() - 1000, requestId: 'recent' }];
    await openTab();
    await fire('onCompleted', completed({ responseHeaders: idHeader('fresh') }));
    expect(stored().map((e) => e.requestId)).toEqual(['fresh', 'recent']);
  });

  it('stops tracking a tab once it is closed', async () => {
    await openTab();
    await fire('tabs.onRemoved', 1);
    await fire('onCompleted', completed());
    expect(stored()).toEqual([]);
  });

  it('keeps the newest 100 entries when storage is full', async () => {
    await openTab();
    const quota = new Error('QUOTA_BYTES quota exceeded');
    mockChrome.storage.local.set.mockRejectedValueOnce(quota);
    local[`logs:${HOST}`] = Array.from({ length: 150 }, (_, i) => ({ ts: Date.now() - i, requestId: `old-${i}` }));
    await fire('onCompleted', completed());
    expect(stored()).toHaveLength(100);
    expect(stored()[0].requestId).toBe('req-1');
  });
});

describe('daily purge (onAlarm)', () => {
  it('removes expired entries from every host and leaves other keys alone', async () => {
    sync.retentionDays = 2;
    const now = Date.now();
    local = {
      'logs:a.example.gov': [{ ts: now - 1000, requestId: 'keep' }, { ts: now - 5 * 86_400_000, requestId: 'drop' }],
      'logs:b.example.gov': [{ ts: now - 9 * 86_400_000, requestId: 'drop-too' }],
      theme: 'dark',
    };
    await fire('onAlarm', { name: 'purgeOldLogs' });
    expect(local['logs:a.example.gov'].map((e: any) => e.requestId)).toEqual(['keep']);
    expect(local['logs:b.example.gov']).toEqual([]);
    expect(local.theme).toBe('dark');
  });

  it('ignores alarms it does not own', async () => {
    local = { 'logs:a.example.gov': [{ ts: 1, requestId: 'old' }] };
    await fire('onAlarm', { name: 'something-else' });
    expect(local['logs:a.example.gov']).toHaveLength(1);
  });
});

describe('toolbar badge (#13)', () => {
  const text = () => mockChrome.action.setBadgeText.mock.calls.map((c: any[]) => c[0]);

  it('shows the unseen error count for a tab when it finishes loading', async () => {
    local[`logs:${HOST}`] = [{ status: 500, ts: 10 }, { status: 404, ts: 20 }, { status: 200, ts: 30 }];
    await openTab();
    expect(text()).toContainEqual({ text: '2', tabId: 1 });
    expect(mockChrome.action.setBadgeBackgroundColor).toHaveBeenCalledWith({ color: '#dc2626', tabId: 1 });
  });

  it('refreshes when the logs or the seen-marker for the tab host change', async () => {
    await openTab();
    mockChrome.action.setBadgeText.mockClear();
    local[`logs:${HOST}`] = [{ status: 503, ts: 50 }];
    await fire('storage.onChanged', { [`logs:${HOST}`]: { newValue: [] } }, 'local');
    expect(text()).toContainEqual({ text: '1', tabId: 1 });

    local[`lastSeen:${HOST}`] = 60;
    await fire('storage.onChanged', { [`lastSeen:${HOST}`]: { newValue: 60 } }, 'local');
    expect(text().pop()).toEqual({ text: '', tabId: 1 });
  });

  it('clears the badge when the host is added to the denylist', async () => {
    local[`logs:${HOST}`] = [{ status: 500, ts: 10 }];
    await openTab();
    sync.denylist = [HOST];
    await fire('storage.onChanged', { denylist: { newValue: [HOST] } }, 'sync');
    expect(text().pop()).toEqual({ text: '', tabId: 1 });
  });
});

describe('messages', () => {
  it('ignores messages it does not handle', () => {
    const respond = jest.fn();
    const handled = registered.onMessage[0]({ type: 'unknown' }, {}, respond);
    expect(handled).toBe(false);
    expect(respond).not.toHaveBeenCalled();
  });
});
