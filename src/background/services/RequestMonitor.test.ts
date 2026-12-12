import { RequestMonitor } from './RequestMonitor';
import { MockStorageService } from '@shared/services/StorageService';
import type { LogEntry } from '@shared/types';

describe('RequestMonitor', () => {
  let monitor: RequestMonitor;
  let mockStorage: MockStorageService;

  beforeEach(() => {
    mockStorage = new MockStorageService();
    monitor = new RequestMonitor(mockStorage);
  });

  describe('shouldLogRequest', () => {
    it('logs requests with non-200 status and X-Socrata-RequestId header', () => {
      const details = {
        url: 'https://data.seattle.gov/api/views/abc123',
        method: 'GET',
        statusCode: 404,
        responseHeaders: [
          { name: 'X-Socrata-RequestId', value: 'req-123' },
        ],
        timeStamp: Date.now(),
      };

      expect(monitor.shouldLogRequest(details)).toBe(true);
    });

    it('ignores 200 status codes', () => {
      const details = {
        url: 'https://data.seattle.gov/api/views/abc123',
        method: 'GET',
        statusCode: 200,
        responseHeaders: [
          { name: 'X-Socrata-RequestId', value: 'req-123' },
        ],
        timeStamp: Date.now(),
      };

      expect(monitor.shouldLogRequest(details)).toBe(false);
    });

    it('ignores requests without X-Socrata-RequestId header', () => {
      const details = {
        url: 'https://data.seattle.gov/api/views/abc123',
        method: 'GET',
        statusCode: 404,
        responseHeaders: [],
        timeStamp: Date.now(),
      };

      expect(monitor.shouldLogRequest(details)).toBe(false);
    });
  });

  describe('parseApiVersion', () => {
    // Semantics come from the shared parser, which is what the service worker ships (#7).
    it('detects v3 API from /api/v3/', () => {
      expect(monitor.parseApiVersion('https://data.seattle.gov/api/v3/views/abc123/query.json')).toBe('v3');
    });

    it('detects v2.1 API from /resource/', () => {
      expect(monitor.parseApiVersion('https://data.seattle.gov/resource/abc123.json')).toBe('v2.1');
    });

    it('detects v2.0 API from /api/views/', () => {
      expect(monitor.parseApiVersion('https://data.seattle.gov/api/views/abc123')).toBe('v2.0');
    });

    it('returns unknown for unrecognized patterns', () => {
      expect(monitor.parseApiVersion('https://data.seattle.gov/api/catalog/v1')).toBe('unknown');
      expect(monitor.parseApiVersion('https://data.seattle.gov/other/path')).toBe('unknown');
    });
  });

  describe('parseResourceType', () => {
    it('detects query endpoints', () => {
      expect(monitor.parseResourceType('https://data.seattle.gov/api/v3/views/abc123/query.json')).toBe('query');
    });

    it('detects export endpoints', () => {
      expect(monitor.parseResourceType('https://data.seattle.gov/api/views/abc123/export.csv')).toBe('export');
    });

    it('detects data endpoints', () => {
      expect(monitor.parseResourceType('https://data.seattle.gov/resource/abc123.json')).toBe('data');
    });

    it('detects view endpoints', () => {
      expect(monitor.parseResourceType('https://data.seattle.gov/api/views/abc123')).toBe('view');
    });

    it('detects catalog endpoints', () => {
      expect(monitor.parseResourceType('https://data.seattle.gov/api/catalog/v1')).toBe('catalog');
    });

    it('detects publish endpoints', () => {
      expect(monitor.parseResourceType('https://data.seattle.gov/api/publishing/v1')).toBe('publish');
    });

    it('returns other for unrecognized patterns', () => {
      expect(monitor.parseResourceType('https://data.seattle.gov/unknown')).toBe('other');
    });
  });

  describe('parseOperation', () => {
    it('detects read operations from GET', () => {
      expect(monitor.parseOperation('GET', 'https://data.seattle.gov/api/views/abc123')).toBe('read');
    });

    it('keeps GET /rows as a read', () => {
      expect(monitor.parseOperation('GET', 'https://data.seattle.gov/api/views/abc123/rows')).toBe('read');
    });

    it('detects query operations from POST to /query', () => {
      expect(monitor.parseOperation('POST', 'https://data.seattle.gov/api/v3/views/abc123/query.json')).toBe('query');
    });

    it('detects create operations from other POSTs', () => {
      expect(monitor.parseOperation('POST', 'https://data.seattle.gov/api/views/abc123')).toBe('create');
    });

    it('detects update operations from PUT/PATCH', () => {
      expect(monitor.parseOperation('PUT', 'https://data.seattle.gov/api/views/abc123')).toBe('update');
      expect(monitor.parseOperation('PATCH', 'https://data.seattle.gov/api/views/abc123')).toBe('update');
    });

    it('detects delete operations from DELETE', () => {
      expect(monitor.parseOperation('DELETE', 'https://data.seattle.gov/api/views/abc123')).toBe('delete');
    });
  });

  describe('parseFormat', () => {
    it('detects json format', () => {
      expect(monitor.parseFormat('https://data.seattle.gov/resource/abc123.json')).toBe('json');
    });

    it('detects csv format', () => {
      expect(monitor.parseFormat('https://data.seattle.gov/api/views/abc123/rows.csv')).toBe('csv');
    });

    it('detects geojson format', () => {
      expect(monitor.parseFormat('https://data.seattle.gov/resource/abc123.geojson')).toBe('geojson');
    });

    it('detects rdf format', () => {
      expect(monitor.parseFormat('https://data.seattle.gov/resource/abc123.rdf')).toBe('rdf');
    });

    it('defaults to json when there is no explicit format', () => {
      expect(monitor.parseFormat('https://data.seattle.gov/api/views/abc123')).toBe('json');
    });
  });

  describe('categorizeError', () => {
    it('categorizes 401/403 as auth errors', () => {
      expect(monitor.categorizeError(401)).toBe('auth');
      expect(monitor.categorizeError(403)).toBe('auth');
    });

    it('categorizes 429 as rate-limit errors', () => {
      expect(monitor.categorizeError(429)).toBe('rate-limit');
    });

    it('categorizes 4xx as client errors', () => {
      expect(monitor.categorizeError(404)).toBe('client');
      expect(monitor.categorizeError(400)).toBe('client');
    });

    it('categorizes 5xx as server errors', () => {
      expect(monitor.categorizeError(500)).toBe('server');
      expect(monitor.categorizeError(503)).toBe('server');
    });

    it('returns null for 2xx/3xx', () => {
      expect(monitor.categorizeError(200)).toBe(null);
      expect(monitor.categorizeError(301)).toBe(null);
    });
  });

  describe('createLogEntry', () => {
    it('creates a complete log entry from request details', async () => {
      const details = {
        url: 'https://data.seattle.gov/resource/abc123.json',
        method: 'GET',
        statusCode: 404,
        responseHeaders: [
          { name: 'X-Socrata-RequestId', value: 'req-123' },
        ],
        timeStamp: 1609459200000,
      };

      const cookies = [
        { name: '_frontend_session', value: 'session-abc' },
        { name: 'socrata-csrf-token', value: 'csrf-xyz' },
      ];

      const entry = await monitor.createLogEntry(details, cookies, 150);

      expect(entry).toMatchObject({
        url: 'https://data.seattle.gov/resource/abc123.json',
        method: 'GET',
        status: 404,
        requestId: 'req-123',
        domain: 'data.seattle.gov',
        duration: 150,
        sessionCookie: 'session-abc',
        csrfToken: 'csrf-xyz',
        apiVersion: 'v2.1',
        resourceType: 'data',
        operation: 'read',
        format: 'json',
        errorCategory: 'client',
      });
      expect(entry.ts).toBe(1609459200000);
    });

    it('handles missing cookies gracefully', async () => {
      const details = {
        url: 'https://data.seattle.gov/api/views/abc123',
        method: 'GET',
        statusCode: 500,
        responseHeaders: [
          { name: 'X-Socrata-RequestId', value: 'req-456' },
        ],
        timeStamp: 1609459200000,
      };

      const entry = await monitor.createLogEntry(details, [], null);

      expect(entry.sessionCookie).toBe(null);
      expect(entry.csrfToken).toBe(null);
      expect(entry.duration).toBe(null);
    });
  });

  describe('storeLogEntry', () => {
    it('stores log entry grouped by domain', async () => {
      const entry: LogEntry = {
        url: 'https://data.seattle.gov/api/views/abc123',
        method: 'GET',
        status: 404,
        ts: Date.now(),
        requestId: 'req-123',
        domain: 'data.seattle.gov',
        duration: 100,
        sessionCookie: null,
        csrfToken: null,
        apiVersion: 'v3',
        resourceType: 'view',
        operation: 'read',
        format: null,
        errorCategory: 'client',
      };

      await monitor.storeLogEntry(entry);

      const stored = await mockStorage.get<LogEntry[]>('logs:data.seattle.gov');
      expect(stored).toHaveLength(1);
      expect(stored![0]).toMatchObject(entry);
    });

    it('appends to existing logs for same domain', async () => {
      const entry1: LogEntry = {
        url: 'https://data.seattle.gov/api/views/abc123',
        method: 'GET',
        status: 404,
        ts: Date.now(),
        requestId: 'req-123',
        domain: 'data.seattle.gov',
        duration: 100,
        sessionCookie: null,
        csrfToken: null,
        apiVersion: 'v3',
        resourceType: 'view',
        operation: 'read',
        format: null,
        errorCategory: 'client',
      };

      const entry2: LogEntry = {
        ...entry1,
        url: 'https://data.seattle.gov/api/views/def456',
        requestId: 'req-456',
      };

      await monitor.storeLogEntry(entry1);
      await monitor.storeLogEntry(entry2);

      const stored = await mockStorage.get<LogEntry[]>('logs:data.seattle.gov');
      expect(stored).toHaveLength(2);
    });
  });
});
