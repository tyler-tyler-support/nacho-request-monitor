import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import logsReducer from '../store/slices/logsSlice';
import { useLogs } from './useLogs';

const makeChrome = (storage: Record<string, unknown>, tabs: { url: string }[]) => {
  const event = () => ({ addListener: jest.fn(), removeListener: jest.fn() });
  (global as any).chrome = {
    storage: {
      local: {
        get: jest.fn(async (key?: string | null) => (key ? { [key]: storage[key] } : storage)),
        set: jest.fn(async () => undefined),
      },
      onChanged: event(),
    },
    tabs: {
      query: jest.fn(async () => tabs),
      onRemoved: event(),
      onUpdated: event(),
      onCreated: event(),
      onActivated: event(),
    },
    windows: { onFocusChanged: event() },
  };
};

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const store = configureStore({ reducer: { logs: logsReducer } });
  return <Provider store={store}>{children}</Provider>;
};

const log = { url: 'https://demo.data.socrata.com/api/x', method: 'GET', status: 500, ts: 1, requestId: 'r', domain: 'demo.data.socrata.com', duration: 10 };

describe('useLogs loaded flag (#41)', () => {
  it('starts not loaded, then reports loaded with no domain when nothing matches the open tabs', async () => {
    makeChrome({}, [{ url: 'https://example.com/' }]);
    const { result } = renderHook(() => useLogs(), { wrapper });
    expect(result.current.loaded).toBe(false);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.currentDomain).toBeFalsy();
  });

  it('reports loaded with the current domain when the active tab has logs', async () => {
    makeChrome({ 'logs:demo.data.socrata.com': [log] }, [{ url: 'https://demo.data.socrata.com/' }]);
    const { result } = renderHook(() => useLogs(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.currentDomain).toBe('demo.data.socrata.com');
  });

  it('still reports loaded if reading storage fails', async () => {
    makeChrome({}, []);
    (global as any).chrome.storage.local.get = jest.fn(async () => {
      throw new Error('storage unavailable');
    });
    const { result } = renderHook(() => useLogs(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
  });
});

describe('useLogs marks the host as seen (#13)', () => {
  const seenCalls = () => (chrome.storage.local.set as jest.Mock).mock.calls.map((c) => c[0]).filter((o) => Object.keys(o).some((k) => k.startsWith('lastSeen:')));

  it('records lastSeen for the host it shows, so the toolbar badge clears', async () => {
    makeChrome({ 'logs:demo.data.socrata.com': [log] }, [{ url: 'https://demo.data.socrata.com/' }]);
    const before = Date.now();
    const { result } = renderHook(() => useLogs(), { wrapper });
    await waitFor(() => expect(result.current.currentDomain).toBe('demo.data.socrata.com'));
    await waitFor(() => expect(seenCalls().length).toBeGreaterThan(0));
    const value = seenCalls()[0]['lastSeen:demo.data.socrata.com'];
    expect(value).toBeGreaterThanOrEqual(before);
    expect(value).toBeLessThanOrEqual(Date.now());
  });

  it('does not record anything when no host is shown', async () => {
    makeChrome({}, [{ url: 'https://example.com/' }]);
    const { result } = renderHook(() => useLogs(), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(seenCalls()).toEqual([]);
  });

  it('keeps marking the host seen while new logs arrive with the popup open', async () => {
    makeChrome({ 'logs:demo.data.socrata.com': [log] }, [{ url: 'https://demo.data.socrata.com/' }]);
    const { result } = renderHook(() => useLogs(), { wrapper });
    await waitFor(() => expect(result.current.currentDomain).toBe('demo.data.socrata.com'));
    await waitFor(() => expect(seenCalls().length).toBe(1));

    const onChanged = (chrome.storage.onChanged.addListener as jest.Mock).mock.calls.map((c) => c[0]).pop();
    await onChanged({ 'logs:demo.data.socrata.com': { newValue: [log, log] } });
    await waitFor(() => expect(seenCalls().length).toBe(2));
  });
});
