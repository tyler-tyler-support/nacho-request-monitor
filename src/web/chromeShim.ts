/**
 * Minimal in-browser stand-in for the `chrome.*` APIs the popup uses, so the
 * popup can run as a normal web page (no extension install). Storage is backed
 * by localStorage and pre-seeded with demo data. Never overrides a real chrome.storage.
 */
type Area = 'local' | 'sync';
type Store = Record<string, unknown>;
type Listener = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, area: string) => void;

export interface ShimOptions {
  seed?: Partial<Record<Area, Store>>;
  activeTabUrl?: string;
}

const noopEvent = () => ({ addListener: () => {}, removeListener: () => {}, hasListener: () => false });

// Supports both `fn(cb)` and `await fn()` call styles, like MV3 chrome APIs.
const respond = <T>(value: T, cb?: (v: T) => void): Promise<T> => {
  if (typeof cb === 'function') cb(value);
  return Promise.resolve(value);
};

export function installChromeShim(target: any = globalThis, options: ShimOptions = {}): void {
  if (target.chrome?.storage) return;

  const listeners = new Set<Listener>();
  const key = (area: Area) => `nacho-web:${area}`;
  const read = (area: Area): Store => {
    try {
      return JSON.parse(localStorage.getItem(key(area)) || 'null') ?? {};
    } catch {
      return {};
    }
  };
  const write = (area: Area, data: Store) => localStorage.setItem(key(area), JSON.stringify(data));

  (['local', 'sync'] as Area[]).forEach((area) => {
    if (localStorage.getItem(key(area)) === null) write(area, options.seed?.[area] ?? {});
  });

  const emit = (area: Area, changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => {
    if (Object.keys(changes).length) listeners.forEach((l) => l(changes, area));
  };

  const makeArea = (area: Area) => ({
    get: (keys?: string | string[] | Store | null, cb?: (r: Store) => void) => {
      const data = read(area);
      let result: Store;
      if (keys == null) result = data;
      else if (typeof keys === 'string') result = keys in data ? { [keys]: data[keys] } : {};
      else if (Array.isArray(keys)) result = Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, data[k]]));
      else result = Object.fromEntries(Object.entries(keys).map(([k, d]) => [k, k in data ? data[k] : d]));
      return respond(result, cb);
    },
    set: (items: Store, cb?: () => void) => {
      const data = read(area);
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      Object.entries(items).forEach(([k, v]) => {
        changes[k] = { oldValue: data[k], newValue: v };
        data[k] = v;
      });
      write(area, data);
      emit(area, changes);
      return respond(undefined, cb);
    },
    remove: (keys: string | string[], cb?: () => void) => {
      const data = read(area);
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      [].concat(keys as never).forEach((k: string) => {
        if (k in data) changes[k] = { oldValue: data[k] };
        delete data[k];
      });
      write(area, data);
      emit(area, changes);
      return respond(undefined, cb);
    },
    clear: (cb?: () => void) => {
      const data = read(area);
      write(area, {});
      emit(area, Object.fromEntries(Object.entries(data).map(([k, v]) => [k, { oldValue: v }])));
      return respond(undefined, cb);
    },
  });

  const activeTab = { id: 1, active: true, windowId: 1, url: options.activeTabUrl ?? 'https://demo.data.socrata.com/', title: 'Demo' };

  target.chrome = {
    storage: {
      local: makeArea('local'),
      sync: makeArea('sync'),
      onChanged: {
        addListener: (l: Listener) => listeners.add(l),
        removeListener: (l: Listener) => listeners.delete(l),
        hasListener: (l: Listener) => listeners.has(l),
      },
    },
    tabs: {
      query: (_q: unknown, cb?: (t: unknown[]) => void) => respond([activeTab], cb),
      create: (props: { url?: string }) => {
        if (props?.url && typeof target.open === 'function') target.open(props.url, '_blank');
        return Promise.resolve(activeTab);
      },
      onUpdated: noopEvent(),
      onRemoved: noopEvent(),
      onCreated: noopEvent(),
      onActivated: noopEvent(),
    },
    windows: { onFocusChanged: noopEvent() },
    cookies: {
      getAll: (_d: unknown, cb?: (c: unknown[]) => void) => respond([], cb),
      remove: (_d: unknown, cb?: () => void) => respond(undefined, cb),
    },
    alarms: {
      create: () => {},
      clear: (_n?: string, cb?: (ok: boolean) => void) => respond(true, cb),
    },
    runtime: {
      sendMessage: () => Promise.resolve(undefined),
      getURL: (p: string) => p,
      onMessage: noopEvent(),
    },
  };
}
