import { configureStore } from '@reduxjs/toolkit';
import logsReducer, {
  setLogs,
  setCurrentDomain,
  setSortConfig,
  setFilters,
  setDisplaySince,
  selectDisplaySince,
  selectFilteredAndSortedLogs,
  selectLogStats,
} from './logsSlice';
import type { LogEntry, SortColumn, FilterState } from '@shared/types';

describe('logsSlice', () => {
  const mockLogs: LogEntry[] = [
    {
      url: 'https://data.seattle.gov/api/views/abc123',
      method: 'GET',
      status: 404,
      ts: 1609459200000,
      requestId: 'req-1',
      domain: 'data.seattle.gov',
      duration: 150,
      sessionCookie: null,
      csrfToken: null,
      apiVersion: 'v3',
      resourceType: 'view',
      operation: 'read',
      format: null,
      errorCategory: 'client',
    },
    {
      url: 'https://data.seattle.gov/api/views/def456',
      method: 'POST',
      status: 500,
      ts: 1609459300000,
      requestId: 'req-2',
      domain: 'data.seattle.gov',
      duration: 200,
      sessionCookie: null,
      csrfToken: null,
      apiVersion: 'v3',
      resourceType: 'view',
      operation: 'create',
      format: null,
      errorCategory: 'server',
    },
    {
      url: 'https://data.seattle.gov/resource/xyz789.json',
      method: 'GET',
      status: 429,
      ts: 1609459400000,
      requestId: 'req-3',
      domain: 'data.seattle.gov',
      duration: 50,
      sessionCookie: null,
      csrfToken: null,
      apiVersion: 'v2.0',
      resourceType: 'data',
      operation: 'read',
      format: 'json',
      errorCategory: 'rate-limit',
    },
  ];

  describe('displaySince (Clear Display / Restore Logs)', () => {
    it('defaults to null (show everything stored)', () => {
      const state = logsReducer(undefined, { type: 'init' });
      expect(selectDisplaySince({ logs: state })).toBeNull();
    });

    it('handles setDisplaySince and does not touch the filters', () => {
      const before = logsReducer(undefined, { type: 'init' });
      const state = logsReducer(before, setDisplaySince(123));
      expect(selectDisplaySince({ logs: state })).toBe(123);
      expect(state.filters).toEqual(before.filters);
      expect(selectDisplaySince({ logs: logsReducer(state, setDisplaySince(null)) })).toBeNull();
    });

    it('resets when the current domain changes', () => {
      let state = logsReducer(undefined, setCurrentDomain('a.example.com'));
      state = logsReducer(state, setDisplaySince(123));
      state = logsReducer(state, setCurrentDomain('b.example.com'));
      expect(selectDisplaySince({ logs: state })).toBeNull();
    });
  });

  describe('reducer', () => {
    it('handles setLogs', () => {
      const state = logsReducer(undefined, setLogs(mockLogs));
      expect(state.logs).toEqual(mockLogs);
    });

    it('handles setCurrentDomain', () => {
      const state = logsReducer(undefined, setCurrentDomain('data.seattle.gov'));
      expect(state.currentDomain).toBe('data.seattle.gov');
    });

    it('handles setSortConfig', () => {
      const sortConfig = { column: 'status' as SortColumn, direction: 'asc' as const };
      const state = logsReducer(undefined, setSortConfig(sortConfig));
      expect(state.sortConfig).toEqual(sortConfig);
    });

    it('handles setFilters', () => {
      const filters: FilterState = {
        statuses: { '2xx': true, '3xx': true, '4xx': false, '5xx': true },
        methods: { GET: true, POST: false, PUT: true, DELETE: true, PATCH: true },
        urlPattern: 'test',
      };
      const state = logsReducer(undefined, setFilters(filters));
      expect(state.filters).toEqual(filters);
    });
  });

  describe('selectors', () => {
    const createTestStore = (logs: LogEntry[]) =>
      configureStore({
        reducer: { logs: logsReducer },
        preloadedState: {
          logs: {
            logs,
            currentDomain: 'data.seattle.gov',
            availableDomains: ['data.seattle.gov'],
            sortConfig: { column: 'time' as SortColumn, direction: 'desc' as const },
            filters: {
              statuses: { '2xx': true, '3xx': true, '4xx': true, '5xx': true },
              methods: { GET: true, POST: true, PUT: true, DELETE: true, PATCH: true },
              urlPattern: '',
            },
          },
        },
      });

    describe('selectFilteredAndSortedLogs', () => {
      it('filters by status', () => {
        const store = createTestStore(mockLogs);
        store.dispatch(
          setFilters({
            statuses: { '2xx': false, '3xx': false, '4xx': true, '5xx': false },
            methods: { GET: true, POST: true, PUT: true, DELETE: true, PATCH: true },
            urlPattern: '',
          })
        );

        const filtered = selectFilteredAndSortedLogs(store.getState());
        expect(filtered).toHaveLength(2); // Both 404 and 429 are 4xx
        expect(filtered.every(log => log.status >= 400 && log.status < 500)).toBe(true);
      });

      it('filters by method', () => {
        const store = createTestStore(mockLogs);
        store.dispatch(
          setFilters({
            statuses: { '2xx': true, '3xx': true, '4xx': true, '5xx': true },
            methods: { GET: false, POST: true, PUT: true, DELETE: true, PATCH: true },
            urlPattern: '',
          })
        );

        const filtered = selectFilteredAndSortedLogs(store.getState());
        expect(filtered).toHaveLength(1);
        expect(filtered[0].method).toBe('POST');
      });

      it('filters by URL pattern', () => {
        const store = createTestStore(mockLogs);
        store.dispatch(
          setFilters({
            statuses: { '2xx': true, '3xx': true, '4xx': true, '5xx': true },
            methods: { GET: true, POST: true, PUT: true, DELETE: true, PATCH: true },
            urlPattern: 'resource',
          })
        );

        const filtered = selectFilteredAndSortedLogs(store.getState());
        expect(filtered).toHaveLength(1);
        expect(filtered[0].url).toContain('resource');
      });

      it('sorts by status ascending', () => {
        const store = createTestStore(mockLogs);
        store.dispatch(setSortConfig({ column: 'status', direction: 'asc' }));

        const sorted = selectFilteredAndSortedLogs(store.getState());
        expect(sorted[0].status).toBe(404);
        expect(sorted[1].status).toBe(429);
        expect(sorted[2].status).toBe(500);
      });

      it('sorts by status descending', () => {
        const store = createTestStore(mockLogs);
        store.dispatch(setSortConfig({ column: 'status', direction: 'desc' }));

        const sorted = selectFilteredAndSortedLogs(store.getState());
        expect(sorted[0].status).toBe(500);
        expect(sorted[1].status).toBe(429);
        expect(sorted[2].status).toBe(404);
      });

      it('sorts by time descending (default)', () => {
        const store = createTestStore(mockLogs);
        store.dispatch(setSortConfig({ column: 'time', direction: 'desc' }));

        const sorted = selectFilteredAndSortedLogs(store.getState());
        expect(sorted[0].ts).toBe(1609459400000);
        expect(sorted[1].ts).toBe(1609459300000);
        expect(sorted[2].ts).toBe(1609459200000);
      });

      it('sorts by duration', () => {
        const store = createTestStore(mockLogs);
        store.dispatch(setSortConfig({ column: 'duration', direction: 'asc' }));

        const sorted = selectFilteredAndSortedLogs(store.getState());
        expect(sorted[0].duration).toBe(50);
        expect(sorted[1].duration).toBe(150);
        expect(sorted[2].duration).toBe(200);
      });
    });

    describe('selectLogStats', () => {
      it('calculates log statistics', () => {
        const store = createTestStore(mockLogs);
        const stats = selectLogStats(store.getState());

        expect(stats.total).toBe(3);
        expect(stats.byStatus['4xx']).toBe(2); // 404 and 429
        expect(stats.byStatus['5xx']).toBe(1);
        expect(stats.avgDuration).toBe(133.33); // (150 + 200 + 50) / 3
      });

      it('handles empty logs', () => {
        const store = createTestStore([]);
        const stats = selectLogStats(store.getState());

        expect(stats.total).toBe(0);
        expect(stats.avgDuration).toBe(0);
      });
    });
  });
});
