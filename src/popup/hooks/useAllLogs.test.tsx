import { renderHook, waitFor, act } from '@testing-library/react';
import { useAllLogs } from './useAllLogs';

const entry = (status: number, duration: number | null, domain = 'a.example.gov') => ({
  url: `https://${domain}/x`, method: 'GET', status, ts: 1, requestId: `r-${status}`, domain, duration,
  sessionCookie: null, csrfToken: null, apiVersion: 'v2.0', resourceType: 'view', operation: 'read', format: 'json', errorCategory: null,
});

let listeners: Array<() => void>;
let storage: Record<string, unknown>;

beforeEach(() => {
  listeners = [];
  storage = {};
  (global as any).chrome = {
    storage: {
      local: { get: jest.fn(async () => storage) },
      onChanged: {
        addListener: jest.fn((l: () => void) => listeners.push(l)),
        removeListener: jest.fn((l: () => void) => (listeners = listeners.filter((x) => x !== l))),
      },
    },
  };
});

describe('useAllLogs', () => {
  it('combines the logs of every hostname and ignores other storage keys', async () => {
    storage = { 'logs:a.example.gov': [entry(200, 100), entry(500, 300)], 'logs:b.example.gov': [entry(404, null, 'b.example.gov')], theme: 'dark', 'logs:bad': 'nope' };
    const { result } = renderHook(() => useAllLogs());
    await waitFor(() => expect(result.current.stats.total).toBe(3));
    expect(result.current.logs).toHaveLength(3);
    expect(result.current.stats.byStatus).toEqual({ '2xx': 1, '3xx': 0, '4xx': 1, '5xx': 1 });
  });

  it('averages only the requests that have a duration', async () => {
    storage = { 'logs:a.example.gov': [entry(200, 100), entry(500, 301), entry(404, null)] };
    const { result } = renderHook(() => useAllLogs());
    await waitFor(() => expect(result.current.stats.total).toBe(3));
    expect(result.current.stats.avgDuration).toBe(201); // (100 + 301) / 2 rounded
  });

  it('is empty with no logs', async () => {
    const { result } = renderHook(() => useAllLogs());
    await waitFor(() => expect(chrome.storage.local.get).toHaveBeenCalled());
    expect(result.current.stats).toEqual({ total: 0, byStatus: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 }, avgDuration: 0 });
  });

  it('reloads when storage changes and stops listening on unmount', async () => {
    const { result, unmount } = renderHook(() => useAllLogs());
    await waitFor(() => expect(listeners).toHaveLength(1));
    storage = { 'logs:a.example.gov': [entry(500, 50)] };
    await act(async () => listeners[0]());
    await waitFor(() => expect(result.current.stats.total).toBe(1));
    unmount();
    expect(listeners).toHaveLength(0);
  });
});
