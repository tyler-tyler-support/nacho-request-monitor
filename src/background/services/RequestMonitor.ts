import type { IStorageService } from '@shared/services/StorageService';
import type { LogEntry } from '@shared/types';
import { parseSocrataRequest } from '@shared/utils/socrataRequest';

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

  // Request classification lives in one shared parser (also used by the service worker), so what is
  // tested here is what ships.
  parseApiVersion(url: string): LogEntry['apiVersion'] {
    return parseSocrataRequest(url, 'GET', 200).apiVersion;
  }

  parseResourceType(url: string): LogEntry['resourceType'] {
    return parseSocrataRequest(url, 'GET', 200).resourceType;
  }

  parseOperation(method: string, url: string): LogEntry['operation'] {
    return parseSocrataRequest(url, method, 200).operation;
  }

  parseFormat(url: string): NonNullable<LogEntry['format']> {
    return parseSocrataRequest(url, 'GET', 200).format;
  }

  categorizeError(status: number): LogEntry['errorCategory'] {
    return parseSocrataRequest('https://x.invalid/', 'GET', status).errorCategory;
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
