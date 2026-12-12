export interface LogEntry {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  status: number;
  ts: number; // timestamp
  requestId: string;
  domain: string; // hostname
  duration: number | null; // request duration in ms
  sessionCookie: string | null; // _frontend_session cookie
  csrfToken: string | null; // socrata-csrf-token cookie
  apiVersion: 'v3' | 'v2.1' | 'v2.0' | 'unknown';
  resourceType: 'query' | 'export' | 'data' | 'view' | 'catalog' | 'publish' | 'other';
  operation: 'read' | 'query' | 'create' | 'update' | 'delete';
  format: 'json' | 'csv' | 'geojson' | 'rdf' | null;
  errorCategory: 'auth' | 'rate-limit' | 'client' | 'server' | null;
}

export type SortColumn = 'status' | 'method' | 'url' | 'duration' | 'time';
export type SortDirection = 'asc' | 'desc';

export interface SortState {
  column: SortColumn;
  direction: SortDirection;
}

export interface FilterState {
  statuses: {
    '2xx': boolean;
    '3xx': boolean;
    '4xx': boolean;
    '5xx': boolean;
  };
  methods: {
    GET: boolean;
    POST: boolean;
    PUT: boolean;
    DELETE: boolean;
    PATCH: boolean;
  };
  urlPattern: string;
}
