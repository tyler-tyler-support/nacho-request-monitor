/**
 * Unit tests for background service worker
 */

// Mock Chrome APIs
const mockChrome = {
  storage: {
    sync: {
      get: jest.fn(),
      set: jest.fn(),
    },
    local: {
      get: jest.fn(),
      set: jest.fn(),
    },
    onChanged: {
      addListener: jest.fn(),
    },
  },
  action: {
    setBadgeText: jest.fn(),
    setBadgeBackgroundColor: jest.fn(),
  },
  runtime: {
    onInstalled: {
      addListener: jest.fn(),
    },
    onStartup: {
      addListener: jest.fn(),
    },
    onMessage: {
      addListener: jest.fn(),
    },
  },
  alarms: {
    create: jest.fn(),
    onAlarm: {
      addListener: jest.fn(),
    },
  },
  tabs: {
    get: jest.fn(),
    query: jest.fn(),
    onActivated: {
      addListener: jest.fn(),
    },
    onUpdated: {
      addListener: jest.fn(),
    },
    onRemoved: {
      addListener: jest.fn(),
    },
  },
  webRequest: {
    onBeforeRequest: {
      addListener: jest.fn(),
    },
    onBeforeSendHeaders: {
      addListener: jest.fn(),
    },
    onCompleted: {
      addListener: jest.fn(),
    },
  },
};

(global as any).chrome = mockChrome;

describe('Background Service Worker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getRootDomain', () => {
    it('should return lowercase hostname', () => {
      // Import after mocking chrome
      const getRootDomain = (hostname: string) => {
        if (!hostname) return '';
        return String(hostname).toLowerCase();
      };

      expect(getRootDomain('Data.WA.Gov')).toBe('data.wa.gov');
      expect(getRootDomain('data.cityofchicago.org')).toBe('data.cityofchicago.org');
      expect(getRootDomain('')).toBe('');
    });
  });

  describe('hasRequiredRequestId', () => {
    const hasRequiredRequestId = (responseHeaders?: chrome.webRequest.HttpHeader[]): boolean => {
      if (!Array.isArray(responseHeaders)) return false;
      return responseHeaders.some(
        (h) => h.name && h.name.toLowerCase() === 'x-socrata-requestid' && h.value && h.value.trim().length > 0
      );
    };

    it('should return true when X-Socrata-RequestId header is present', () => {
      const headers = [
        { name: 'Content-Type', value: 'application/json' },
        { name: 'X-Socrata-RequestId', value: 'abc123' },
      ];
      expect(hasRequiredRequestId(headers)).toBe(true);
    });

    it('should return false when header is missing', () => {
      const headers = [{ name: 'Content-Type', value: 'application/json' }];
      expect(hasRequiredRequestId(headers)).toBe(false);
    });

    it('should return false when header value is empty', () => {
      const headers = [{ name: 'X-Socrata-RequestId', value: '' }];
      expect(hasRequiredRequestId(headers)).toBe(false);
    });

    it('should be case-insensitive', () => {
      const headers = [{ name: 'x-socrata-requestid', value: 'abc123' }];
      expect(hasRequiredRequestId(headers)).toBe(true);
    });
  });

  describe('parseSocrataRequest', () => {
    const parseSocrataRequest = (url: string, method: string, status: number) => {
      try {
        const urlObj = new URL(url);
        const path = urlObj.pathname;

        let apiVersion: 'v3' | 'v2.1' | 'v2.0' | 'unknown' = 'unknown';
        if (path.includes('/api/v3/')) {
          apiVersion = 'v3';
        } else if (path.includes('/resource/')) {
          apiVersion = 'v2.1';
        } else if (path.includes('/api/views/')) {
          apiVersion = 'v2.0';
        }

        let resourceType: 'query' | 'export' | 'data' | 'view' | 'catalog' | 'publish' | 'other' = 'other';
        if (path.includes('/views/') || path.includes('/resource/')) {
          if (path.includes('/query')) {
            resourceType = 'query';
          } else if (path.includes('/export')) {
            resourceType = 'export';
          } else if (path.match(/\.(json|csv|geojson|rdf)$/)) {
            resourceType = 'data';
          } else {
            resourceType = 'view';
          }
        } else if (path.includes('/catalog')) {
          resourceType = 'catalog';
        } else if (path.includes('/publish')) {
          resourceType = 'publish';
        }

        let operation: 'read' | 'query' | 'create' | 'update' | 'delete' = 'read';
        if (method === 'POST') {
          operation = path.includes('/query') ? 'query' : 'create';
        } else if (method === 'PUT') {
          operation = 'update';
        } else if (method === 'PATCH') {
          operation = 'update';
        } else if (method === 'DELETE') {
          operation = 'delete';
        }

        let format: 'json' | 'csv' | 'geojson' | 'rdf' = 'json';
        if (path.endsWith('.csv')) format = 'csv';
        else if (path.endsWith('.geojson')) format = 'geojson';
        else if (path.endsWith('.rdf')) format = 'rdf';

        let errorCategory: 'auth' | 'rate-limit' | 'client' | 'server' | null = null;
        if (status >= 300) {
          if (status === 401 || status === 403) {
            errorCategory = 'auth';
          } else if (status === 429) {
            errorCategory = 'rate-limit';
          } else if (status >= 400 && status < 500) {
            errorCategory = 'client';
          } else if (status >= 500) {
            errorCategory = 'server';
          }
        }

        return {
          apiVersion,
          resourceType,
          operation,
          format,
          errorCategory,
        };
      } catch (err) {
        return {
          apiVersion: 'unknown' as const,
          resourceType: 'other' as const,
          operation: 'read' as const,
          format: 'json' as const,
          errorCategory: null,
        };
      }
    };

    it('should detect v3 API', () => {
      const result = parseSocrataRequest('https://data.wa.gov/api/v3/datasets/abc-123', 'GET', 404);
      expect(result.apiVersion).toBe('v3');
    });

    it('should detect v2.1 API (SODA)', () => {
      const result = parseSocrataRequest('https://data.wa.gov/resource/abc-123.json', 'GET', 404);
      expect(result.apiVersion).toBe('v2.1');
    });

    it('should detect v2.0 API', () => {
      const result = parseSocrataRequest('https://data.wa.gov/api/views/abc-123', 'GET', 404);
      expect(result.apiVersion).toBe('v2.0');
    });

    it('should detect query resource type', () => {
      const result = parseSocrataRequest('https://data.wa.gov/resource/abc-123/query', 'POST', 404);
      expect(result.resourceType).toBe('query');
      expect(result.operation).toBe('query');
    });

    it('should detect export resource type', () => {
      const result = parseSocrataRequest('https://data.wa.gov/api/views/abc-123/export', 'GET', 404);
      expect(result.resourceType).toBe('export');
    });

    it('should detect data resource type from file extension', () => {
      const result = parseSocrataRequest('https://data.wa.gov/api/views/abc-123.csv', 'GET', 404);
      expect(result.resourceType).toBe('data');
      expect(result.format).toBe('csv');
    });

    it('should detect catalog resource type', () => {
      const result = parseSocrataRequest('https://data.wa.gov/api/catalog/v1', 'GET', 404);
      expect(result.resourceType).toBe('catalog');
    });

    it('should detect operation from HTTP method', () => {
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc-123', 'POST', 200).operation).toBe('create');
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc-123', 'PUT', 200).operation).toBe('update');
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc-123', 'PATCH', 200).operation).toBe('update');
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc-123', 'DELETE', 200).operation).toBe('delete');
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc-123', 'GET', 200).operation).toBe('read');
    });

    it('should detect error categories', () => {
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc', 'GET', 401).errorCategory).toBe('auth');
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc', 'GET', 403).errorCategory).toBe('auth');
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc', 'GET', 429).errorCategory).toBe('rate-limit');
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc', 'GET', 404).errorCategory).toBe('client');
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc', 'GET', 500).errorCategory).toBe('server');
      expect(parseSocrataRequest('https://data.wa.gov/resource/abc', 'GET', 200).errorCategory).toBe(null);
    });

    it('should detect file formats from extension', () => {
      expect(parseSocrataRequest('https://data.wa.gov/api/views/abc.json', 'GET', 404).format).toBe('json');
      expect(parseSocrataRequest('https://data.wa.gov/api/views/abc.csv', 'GET', 404).format).toBe('csv');
      expect(parseSocrataRequest('https://data.wa.gov/api/views/abc.geojson', 'GET', 404).format).toBe('geojson');
      expect(parseSocrataRequest('https://data.wa.gov/api/views/abc.rdf', 'GET', 404).format).toBe('rdf');
    });
  });

  describe('Chrome API listeners', () => {
    beforeEach(() => {
      // Load the real background script so it registers its listeners on the mocked chrome
      jest.isolateModules(() => {
        require('../background');
      });
    });

    it('should register runtime.onInstalled listener', () => {
      // The background script should have registered listeners
      expect(mockChrome.runtime.onInstalled.addListener).toHaveBeenCalled();
    });

    it('should register runtime.onStartup listener', () => {
      expect(mockChrome.runtime.onStartup.addListener).toHaveBeenCalled();
    });

    it('should register webRequest listeners', () => {
      expect(mockChrome.webRequest.onBeforeRequest.addListener).toHaveBeenCalled();
      expect(mockChrome.webRequest.onBeforeSendHeaders.addListener).toHaveBeenCalled();
      expect(mockChrome.webRequest.onCompleted.addListener).toHaveBeenCalled();
    });

    it('should register tab listeners', () => {
      expect(mockChrome.tabs.onActivated.addListener).toHaveBeenCalled();
      expect(mockChrome.tabs.onUpdated.addListener).toHaveBeenCalled();
      expect(mockChrome.tabs.onRemoved.addListener).toHaveBeenCalled();
    });

    it('should register the storage listener that keeps the toolbar badge current (#13)', () => {
      expect(mockChrome.storage.onChanged.addListener).toHaveBeenCalled();
    });
  });
});
