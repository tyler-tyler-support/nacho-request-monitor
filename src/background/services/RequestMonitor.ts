import type { IStorageService } from '@shared/services/StorageService';
import type { LogEntry } from '@shared/types';

interface RequestDetails {
  url: string;
  method: string;
  statusCode: number;
  responseHeaders?: Array<{ name: string; value?: string }>;
  timeStamp: number;
}

interface Cookie {
  name: string;
  value: string;
}

export class RequestMonitor {
  constructor(private storage: IStorageService) {}

  shouldLogRequest(details: RequestDetails): boolean {
    // Only log non-200 status codes
    if (details.statusCode === 200) {
      return false;
    }

    // Must have X-Socrata-RequestId header
    const hasRequestIdHeader = details.responseHeaders?.some(
      (header) => header.name.toLowerCase() === 'x-socrata-requestid'
    );

    return hasRequestIdHeader || false;
  }

  parseApiVersion(url: string): 'v3' | 'v2.1' | 'v2.0' | 'unknown' {
    if (url.includes('/api/views/')) {
      return 'v3';
    }
    if (url.includes('/api/catalog/v1')) {
      return 'v2.1';
    }
    if (url.includes('/resource/')) {
      return 'v2.0';
    }
    return 'unknown';
  }

  parseResourceType(
    url: string
  ): 'query' | 'export' | 'data' | 'view' | 'catalog' | 'publish' | 'other' {
    if (url.includes('/rows.csv') || url.includes('/rows.json')) {
      return 'export';
    }
    if (url.includes('/rows')) {
      return 'query';
    }
    if (url.includes('/resource/')) {
      return 'data';
    }
    if (url.includes('/api/catalog/')) {
      return 'catalog';
    }
    if (url.includes('/api/publishing/')) {
      return 'publish';
    }
    if (url.includes('/api/views/')) {
      return 'view';
    }
    return 'other';
  }

  parseOperation(
    method: string,
    url: string
  ): 'read' | 'query' | 'create' | 'update' | 'delete' {
    if (method === 'GET') {
      return url.includes('/rows') ? 'query' : 'read';
    }
    if (method === 'POST') {
      return 'create';
    }
    if (method === 'PUT' || method === 'PATCH') {
      return 'update';
    }
    if (method === 'DELETE') {
      return 'delete';
    }
    return 'read';
  }

  parseFormat(url: string): 'json' | 'csv' | 'geojson' | 'rdf' | null {
    if (url.includes('.json')) {
      return 'json';
    }
    if (url.includes('.csv')) {
      return 'csv';
    }
    if (url.includes('.geojson')) {
      return 'geojson';
    }
    if (url.includes('.rdf')) {
      return 'rdf';
    }
    return null;
  }

  categorizeError(
    status: number
  ): 'auth' | 'rate-limit' | 'client' | 'server' | null {
    if (status === 401 || status === 403) {
      return 'auth';
    }
    if (status === 429) {
      return 'rate-limit';
    }
    if (status >= 400 && status < 500) {
      return 'client';
    }
    if (status >= 500 && status < 600) {
      return 'server';
    }
    return null;
  }

  async createLogEntry(
    details: RequestDetails,
    cookies: Cookie[],
    duration: number | null
  ): Promise<LogEntry> {
    const requestIdHeader = details.responseHeaders?.find(
      (h) => h.name.toLowerCase() === 'x-socrata-requestid'
    );

    const sessionCookie = cookies.find((c) => c.name === '_frontend_session');
    const csrfToken = cookies.find((c) => c.name === 'socrata-csrf-token');

    const url = new URL(details.url);
    const domain = url.hostname;

    return {
      url: details.url,
      method: details.method as LogEntry['method'],
      status: details.statusCode,
      ts: details.timeStamp,
      requestId: requestIdHeader?.value || '',
      domain,
      duration,
      sessionCookie: sessionCookie?.value || null,
      csrfToken: csrfToken?.value || null,
      apiVersion: this.parseApiVersion(details.url),
      resourceType: this.parseResourceType(details.url),
      operation: this.parseOperation(details.method, details.url),
      format: this.parseFormat(details.url),
      errorCategory: this.categorizeError(details.statusCode),
    };
  }

  async storeLogEntry(entry: LogEntry): Promise<void> {
    const storageKey = `logs:${entry.domain}`;
    const existingLogs = (await this.storage.get<LogEntry[]>(storageKey)) || [];
    existingLogs.push(entry);
    await this.storage.set(storageKey, existingLogs);
  }
}
