import type { LogEntry } from '../types';

export type ParsedSocrataRequest = Pick<LogEntry, 'apiVersion' | 'resourceType' | 'operation' | 'errorCategory'> & {
  format: NonNullable<LogEntry['format']>;
};

/**
 * Classifies a request from its URL, method and status. This is the single source of truth: the service
 * worker (background.ts) and RequestMonitor both use it, so what is tested is what ships.
 */
export function parseSocrataRequest(url: string, method: string, status: number): ParsedSocrataRequest {
  try {
    const urlObj = new URL(url);
    const path = urlObj.pathname;

    // Determine API version
    let apiVersion: 'v3' | 'v2.1' | 'v2.0' | 'unknown' = 'unknown';
    if (path.includes('/api/v3/')) {
      apiVersion = 'v3';
    } else if (path.includes('/resource/')) {
      apiVersion = 'v2.1';
    } else if (path.includes('/api/views/')) {
      apiVersion = 'v2.0';
    }

    // Determine resource type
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

    // Determine operation type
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

    // Determine format from extension
    let format: 'json' | 'csv' | 'geojson' | 'rdf' = 'json';
    if (path.endsWith('.csv')) format = 'csv';
    else if (path.endsWith('.geojson')) format = 'geojson';
    else if (path.endsWith('.rdf')) format = 'rdf';

    // Determine error category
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
}
