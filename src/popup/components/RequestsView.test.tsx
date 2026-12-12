import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { RequestsView } from './RequestsView';
import logsReducer from '../store/slices/logsSlice';
import type { LogEntry, SortColumn } from '@shared/types';

// Mock chrome.storage
global.chrome = {
  storage: {
    local: {
      get: jest.fn((_keys, callback) => {
        callback?.({});
        return Promise.resolve({});
      }),
      set: jest.fn(),
    },
  },
} as any;

const mockLogs: LogEntry[] = [
  {
    url: 'https://example.com/api/success-1',
    method: 'GET',
    status: 200,
    ts: Date.now(),
    requestId: 'req-success-1',
    domain: 'example.com',
    duration: 100,
    sessionCookie: 'session1',
    csrfToken: 'csrf1',
    apiVersion: 'v3',
    resourceType: 'query',
    operation: 'read',
    format: 'json',
    errorCategory: null,
  },
  {
    url: 'https://example.com/api/success-2',
    method: 'GET',
    status: 200,
    ts: Date.now(),
    requestId: 'req-success-2',
    domain: 'example.com',
    duration: 150,
    sessionCookie: 'session2',
    csrfToken: 'csrf2',
    apiVersion: 'v3',
    resourceType: 'query',
    operation: 'read',
    format: 'json',
    errorCategory: null,
  },
  {
    url: 'https://example.com/api/error-1',
    method: 'GET',
    status: 404,
    ts: Date.now(),
    requestId: 'req-error-1',
    domain: 'example.com',
    duration: 50,
    sessionCookie: 'session3',
    csrfToken: 'csrf3',
    apiVersion: 'v3',
    resourceType: 'query',
    operation: 'read',
    format: 'json',
    errorCategory: 'client',
  },
  {
    url: 'https://example.com/api/error-2',
    method: 'GET',
    status: 500,
    ts: Date.now(),
    requestId: 'req-error-2',
    domain: 'example.com',
    duration: 200,
    sessionCookie: 'session4',
    csrfToken: 'csrf4',
    apiVersion: 'v3',
    resourceType: 'query',
    operation: 'read',
    format: 'json',
    errorCategory: 'server',
  },
];

const createTestStore = () => {
  return configureStore({
    reducer: {
      logs: logsReducer,
    },
    preloadedState: {
      logs: {
        currentDomain: 'example.com',
        logs: mockLogs,
        availableDomains: ['example.com'],
        sortConfig: { column: 'time' as SortColumn, direction: 'desc' as 'asc' | 'desc' },
        filters: {
          statuses: { '2xx': true, '3xx': true, '4xx': true, '5xx': true },
          methods: { GET: true, POST: true, PUT: true, DELETE: true, PATCH: true },
          urlPattern: '',
        },
      },
    },
  });
};

describe('RequestsView filtering', () => {
  it('should show only errors when Errors tab is selected', () => {
    const store = createTestStore();
    render(
      <Provider store={store}>
        <RequestsView logs={mockLogs} />
      </Provider>
    );

    // Errors tab should be selected by default
    expect(screen.getByText('Errors')).toBeInTheDocument();

    // Should see error request IDs but NOT success request IDs
    expect(screen.getByText(/req-error-1/)).toBeInTheDocument();
    expect(screen.getByText(/req-error-2/)).toBeInTheDocument();
    expect(screen.queryByText(/req-success-1/)).not.toBeInTheDocument();
    expect(screen.queryByText(/req-success-2/)).not.toBeInTheDocument();
  });

  it('should show only success when Success tab is selected', () => {
    const store = createTestStore();
    render(
      <Provider store={store}>
        <RequestsView logs={mockLogs} />
      </Provider>
    );

    // Click Success tab
    const successButton = screen.getByText(/Success/);
    fireEvent.click(successButton);

    // Should see success request IDs but NOT error request IDs
    expect(screen.getByText(/req-success-1/)).toBeInTheDocument();
    expect(screen.getByText(/req-success-2/)).toBeInTheDocument();
    expect(screen.queryByText(/req-error-1/)).not.toBeInTheDocument();
    expect(screen.queryByText(/req-error-2/)).not.toBeInTheDocument();
  });

  it('should switch between Errors and Success tabs correctly', () => {
    const store = createTestStore();
    render(
      <Provider store={store}>
        <RequestsView logs={mockLogs} />
      </Provider>
    );

    // Start on Errors tab - should see errors only
    expect(screen.getByText(/req-error-1/)).toBeInTheDocument();
    expect(screen.queryByText(/req-success-1/)).not.toBeInTheDocument();

    // Switch to Success tab
    fireEvent.click(screen.getByText(/Success/));
    expect(screen.getByText(/req-success-1/)).toBeInTheDocument();
    expect(screen.queryByText(/req-error-1/)).not.toBeInTheDocument();

    // Switch back to Errors tab
    fireEvent.click(screen.getByText('Errors'));
    expect(screen.getByText(/req-error-1/)).toBeInTheDocument();
    expect(screen.queryByText(/req-success-1/)).not.toBeInTheDocument();
  });
});
