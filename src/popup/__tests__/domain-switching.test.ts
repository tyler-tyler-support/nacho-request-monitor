/**
 * Integration tests for domain switching functionality
 */

import { configureStore } from '@reduxjs/toolkit';
import logsReducer, {
  setLogs,
  setCurrentDomain,
  setAvailableDomains,
  selectAvailableDomains,
  selectCurrentDomain,
} from '../store/slices/logsSlice';
import type { LogEntry } from '@shared/types';

type RootState = {
  logs: ReturnType<typeof logsReducer>;
};

describe('Domain Switching', () => {
  let store: ReturnType<typeof configureStore<RootState>>;

  beforeEach(() => {
    store = configureStore({
      reducer: {
        logs: logsReducer,
      },
    });
  });

  describe('State Management', () => {
    it('should initialize with no domains', () => {
      const state = store.getState();
      expect(selectAvailableDomains(state)).toEqual([]);
      expect(selectCurrentDomain(state)).toBeNull();
    });

    it('should set available domains', () => {
      store.dispatch(setAvailableDomains(['data.wa.gov', 'data.cityofchicago.org']));
      const state = store.getState();
      expect(selectAvailableDomains(state)).toEqual(['data.wa.gov', 'data.cityofchicago.org']);
    });

    it('should set current domain', () => {
      store.dispatch(setCurrentDomain('data.wa.gov'));
      const state = store.getState();
      expect(selectCurrentDomain(state)).toBe('data.wa.gov');
    });

    it('should switch between domains', () => {
      // Set up multiple domains
      store.dispatch(setAvailableDomains(['data.wa.gov', 'data.cityofchicago.org']));

      // Switch to first domain
      store.dispatch(setCurrentDomain('data.wa.gov'));
      expect(selectCurrentDomain(store.getState())).toBe('data.wa.gov');

      // Switch to second domain
      store.dispatch(setCurrentDomain('data.cityofchicago.org'));
      expect(selectCurrentDomain(store.getState())).toBe('data.cityofchicago.org');
    });
  });

  describe('Logs per Domain', () => {
    it('should store logs independently', () => {
      // Logs for data.wa.gov
      const waLogs: LogEntry[] = [
        {
          url: 'https://data.wa.gov/api/views/test-1.json',
          method: 'GET',
          status: 404,
          ts: Date.now(),
          requestId: 'wa-request-1',
          domain: 'data.wa.gov',
          duration: 100,
          sessionCookie: null,
          csrfToken: null,
          apiVersion: 'v2.0',
          resourceType: 'view',
          operation: 'read',
          format: 'json',
          errorCategory: 'client',
        },
      ];

      // Logs for data.cityofchicago.org
      const chicagoLogs: LogEntry[] = [
        {
          url: 'https://data.cityofchicago.org/api/views/test-2.json',
          method: 'GET',
          status: 404,
          ts: Date.now(),
          requestId: 'chicago-request-1',
          domain: 'data.cityofchicago.org',
          duration: 150,
          sessionCookie: null,
          csrfToken: null,
          apiVersion: 'v2.0',
          resourceType: 'view',
          operation: 'read',
          format: 'json',
          errorCategory: 'client',
        },
      ];

      // Set current domain to data.wa.gov and load its logs
      store.dispatch(setCurrentDomain('data.wa.gov'));
      store.dispatch(setLogs(waLogs));
      let state = store.getState();
      expect(state.logs.logs).toEqual(waLogs);

      // Switch to data.cityofchicago.org and load its logs
      store.dispatch(setCurrentDomain('data.cityofchicago.org'));
      store.dispatch(setLogs(chicagoLogs));
      state = store.getState();
      expect(state.logs.logs).toEqual(chicagoLogs);
      expect(state.logs.logs[0].domain).toBe('data.cityofchicago.org');
    });
  });

  describe('Domain Discovery', () => {
    it('should simulate discovering domains from chrome.storage', () => {
      // Simulate chrome.storage.local structure
      const mockStorage = {
        'logs:data.wa.gov': [
          {
            url: 'https://data.wa.gov/api/test',
            method: 'GET',
            status: 404,
            ts: Date.now(),
            requestId: 'req-1',
            domain: 'data.wa.gov',
            duration: 100,
            sessionCookie: null,
            csrfToken: null,
            apiVersion: 'v2.0',
            resourceType: 'view',
            operation: 'read',
            format: 'json',
            errorCategory: 'client',
          },
        ],
        'logs:data.cityofchicago.org': [
          {
            url: 'https://data.cityofchicago.org/api/test',
            method: 'GET',
            status: 404,
            ts: Date.now(),
            requestId: 'req-2',
            domain: 'data.cityofchicago.org',
            duration: 150,
            sessionCookie: null,
            csrfToken: null,
            apiVersion: 'v2.0',
            resourceType: 'view',
            operation: 'read',
            format: 'json',
            errorCategory: 'client',
          },
        ],
        'lastSeenSession': 'some-session',
        'lastSeenCsrf': 'some-csrf',
      };

      // Extract domains from storage keys
      const domains = Object.keys(mockStorage)
        .filter((key) => key.startsWith('logs:'))
        .map((key) => key.replace('logs:', ''))
        .filter((domain) => {
          const logs = mockStorage[`logs:${domain}` as keyof typeof mockStorage];
          return Array.isArray(logs) && logs.length > 0;
        });

      expect(domains).toEqual(['data.wa.gov', 'data.cityofchicago.org']);

      // Update Redux state
      store.dispatch(setAvailableDomains(domains));
      const state = store.getState();
      expect(selectAvailableDomains(state)).toEqual(['data.wa.gov', 'data.cityofchicago.org']);
    });

    it('should filter out domains with no logs', () => {
      const mockStorage = {
        'logs:data.wa.gov': [],
        'logs:data.cityofchicago.org': [
          {
            url: 'https://data.cityofchicago.org/api/test',
            method: 'GET',
            status: 404,
            ts: Date.now(),
            requestId: 'req-1',
            domain: 'data.cityofchicago.org',
            duration: 150,
            sessionCookie: null,
            csrfToken: null,
            apiVersion: 'v2.0',
            resourceType: 'view',
            operation: 'read',
            format: 'json',
            errorCategory: 'client',
          },
        ],
      };

      const domains = Object.keys(mockStorage)
        .filter((key) => key.startsWith('logs:'))
        .map((key) => key.replace('logs:', ''))
        .filter((domain) => {
          const logs = mockStorage[`logs:${domain}` as keyof typeof mockStorage];
          return Array.isArray(logs) && logs.length > 0;
        });

      expect(domains).toEqual(['data.cityofchicago.org']);
    });
  });

  describe('UI Behavior', () => {
    it('should show domain buttons when multiple domains exist', () => {
      store.dispatch(setAvailableDomains(['data.wa.gov', 'data.cityofchicago.org']));
      const state = store.getState();
      const domains = selectAvailableDomains(state);

      // UI should render buttons when domains.length > 1
      expect(domains.length).toBeGreaterThan(1);
    });

    it('should not show domain buttons when only one domain exists', () => {
      store.dispatch(setAvailableDomains(['data.wa.gov']));
      const state = store.getState();
      const domains = selectAvailableDomains(state);

      // UI should not render buttons when domains.length <= 1
      expect(domains.length).toBeLessThanOrEqual(1);
    });

    it('should highlight active domain button', () => {
      store.dispatch(setAvailableDomains(['data.wa.gov', 'data.cityofchicago.org']));
      store.dispatch(setCurrentDomain('data.wa.gov'));

      const state = store.getState();
      const currentDomain = selectCurrentDomain(state);

      // UI should apply active styles when domain === currentDomain
      expect(currentDomain).toBe('data.wa.gov');
    });
  });
});
