// Background service worker for request monitoring
import type { LogEntry } from '../shared/types';
import { SocrataCaseService } from './services/SocrataCaseService';
import { DEFAULT_SOCRATA_SETTINGS, type SocrataCaseSettings } from '../shared/types';

const DEFAULTS = {
  retentionDays: 7,
  denylist: [] as string[],
};

// Storage helpers
async function getSync<T>(key: string): Promise<T | undefined> {
  const res = await chrome.storage.sync.get(key);
  return res[key];
}

async function setSync(obj: Record<string, any>): Promise<void> {
  await chrome.storage.sync.set(obj);
}

async function getLocal<T>(key: string): Promise<T | undefined> {
  const res = await chrome.storage.local.get(key);
  return res[key];
}

async function setLocal(obj: Record<string, any>): Promise<void> {
  await chrome.storage.local.set(obj);
}

// TabId -> page hostname map (in-memory)
const tabRoot = new Map<number, string>();

// Track request start times (requestId -> timestamp)
const requestStartTimes = new Map<string, number>();

// Store cookies from request headers per domain
const domainCookies = new Map<string, { cookies: Record<string, string>; timestamp: number }>();

// Helper to get exact hostname (lowercased)
function getRootDomain(hostname: string): string {
  if (!hostname) return '';
  return String(hostname).toLowerCase();
}

// Header helpers
function hasRequiredRequestId(responseHeaders?: chrome.webRequest.HttpHeader[]): boolean {
  if (!Array.isArray(responseHeaders)) return false;
  return responseHeaders.some(
    (h) => h.name && h.name.toLowerCase() === 'x-socrata-requestid' && h.value && h.value.trim().length > 0
  );
}

function getRequestIdValue(responseHeaders: chrome.webRequest.HttpHeader[]): string {
  const h = responseHeaders.find((h) => h.name && h.name.toLowerCase() === 'x-socrata-requestid');
  return h ? String(h.value || '').trim() : '';
}

// Parse Socrata API request details
function parseSocrataRequest(url: string, method: string, status: number) {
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

// Logging
async function addLogForDomain(domain: string, entry: LogEntry): Promise<void> {
  const key = `logs:${domain}`;
  const now = Date.now();
  const retentionDays = (await getSync<number>('retentionDays')) ?? DEFAULTS.retentionDays;
  const maxAgeMs = retentionDays * 24 * 60 * 60 * 1000;

  const existing = (await getLocal<LogEntry[]>(key)) || [];
  // Prepend new entry; drop expired
  const next = [entry, ...existing].filter((e) => now - e.ts <= maxAgeMs);

  try {
    await setLocal({ [key]: next });
  } catch (error: any) {
    // Handle quota exceeded error
    if (error.message && error.message.includes('quota')) {
      // Keep only the most recent 100 entries to free up space
      const trimmed = next.slice(0, 100);
      try {
        await setLocal({ [key]: trimmed });
      } catch (retryError) {
        console.error('Failed to trim logs:', retryError);
      }
    } else {
      console.error('Failed to save logs:', error);
    }
  }
}

async function shouldIgnoreDomain(domain: string): Promise<boolean> {
  const denylist = (await getSync<string[]>('denylist')) || [];
  return denylist.map((d) => d.toLowerCase().trim()).includes(domain.toLowerCase());
}

// Refresh Socrata cases
async function refreshSocrataCases(): Promise<void> {
  const settings = (await getSync<SocrataCaseSettings>('socrataCaseSettings')) || DEFAULT_SOCRATA_SETTINGS;

  if (!settings.enabled) {
    console.log('[Socrata Cases] Feature disabled, skipping refresh');
    return;
  }

  try {
    console.log('[Socrata Cases] Fetching cases from API...');
    const service = new SocrataCaseService(settings.apiEndpoint);
    const cases = await service.fetchCases();

    await setLocal({ socrataCaseList: cases });
    await setSync({
      socrataCaseSettings: {
        ...settings,
        lastFetch: Date.now(),
        lastError: undefined,
        lastErrorTime: undefined,
      },
    });

    console.log(`[Socrata Cases] Saved ${cases.length} cases to storage`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[Socrata Cases] Error fetching cases:', error);
    await setSync({
      socrataCaseSettings: {
        ...settings,
        lastError: message,
        lastErrorTime: Date.now(),
      },
    });
    throw error;
  }
}

// Initialize defaults & schedule pruning alarm
chrome.runtime.onInstalled.addListener(async () => {
  const syncAll = await chrome.storage.sync.get(null);
  const toSet: Record<string, any> = {};
  if (typeof syncAll.retentionDays !== 'number') toSet.retentionDays = DEFAULTS.retentionDays;
  if (!Array.isArray(syncAll.denylist)) toSet.denylist = DEFAULTS.denylist;

  // Initialize Socrata settings if not present
  if (!syncAll.socrataCaseSettings) {
    toSet.socrataCaseSettings = DEFAULT_SOCRATA_SETTINGS;
  }

  if (Object.keys(toSet).length) await setSync(toSet);

  chrome.alarms.create('purgeOldLogs', { periodInMinutes: 60 * 24 }); // daily

  // Create Socrata cases refresh alarm
  const settings = (await getSync<SocrataCaseSettings>('socrataCaseSettings')) || DEFAULT_SOCRATA_SETTINGS;
  if (settings.enabled) {
    chrome.alarms.create('refreshSocrataCases', {
      periodInMinutes: settings.refreshInterval,
      delayInMinutes: 1, // First run after 1 minute
    });
  }
});

// Ensure alarm exists after browser start
chrome.runtime.onStartup.addListener(async () => {
  chrome.alarms.create('purgeOldLogs', { periodInMinutes: 60 * 24 });

  // Recreate Socrata cases refresh alarm if enabled
  const settings = (await getSync<SocrataCaseSettings>('socrataCaseSettings')) || DEFAULT_SOCRATA_SETTINGS;
  if (settings.enabled) {
    chrome.alarms.create('refreshSocrataCases', {
      periodInMinutes: settings.refreshInterval,
    });
  }
});

async function updateTabRoot(tabId: number): Promise<void> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab || !tab.url) return;
    const url = new URL(tab.url);
    const rd = getRootDomain(url.hostname);
    if (rd) {
      tabRoot.set(tabId, rd);
    }
  } catch {
    // tab may have closed
  }
}

chrome.tabs.onActivated.addListener(({ tabId }) => {
  updateTabRoot(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab && tab.url) updateTabRoot(tabId);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  // Clean up when tab is closed
  tabRoot.delete(tabId);
});

// Capture request start times
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    const { requestId, tabId } = details;
    if (requestId && tabId !== -1) {
      const timestamp = Date.now();
      requestStartTimes.set(requestId, timestamp);

      // Periodic cleanup to prevent memory leaks
      if (requestStartTimes.size > 1000) {
        const oldestKeys = Array.from(requestStartTimes.keys()).slice(0, 500);
        oldestKeys.forEach((key) => requestStartTimes.delete(key));
      }
    }
  },
  { urls: ['<all_urls>'] }
);

// Capture cookies from request headers
chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    const { requestHeaders, url, tabId } = details;
    if (tabId === -1) return;

    try {
      const reqUrl = new URL(url);
      const domain = getRootDomain(reqUrl.hostname);

      // Find Cookie header
      const cookieHeader = requestHeaders?.find((h) => h.name && h.name.toLowerCase() === 'cookie');

      if (cookieHeader && cookieHeader.value) {
        // Parse cookies from header
        const cookies: Record<string, string> = {};
        const cookiePairs = cookieHeader.value.split(';');
        for (const pair of cookiePairs) {
          const [name, ...valueParts] = pair.trim().split('=');
          if (name) {
            cookies[name] = valueParts.join('=');
          }
        }

        // Store cookies for this domain
        domainCookies.set(domain, {
          cookies,
          timestamp: Date.now(),
        });
      }
    } catch (err) {
      console.error('Error capturing cookies:', err);
    }
  },
  { urls: ['<all_urls>'] },
  ['requestHeaders', 'extraHeaders']
);

// Capture requests with X-Socrata-RequestId header
chrome.webRequest.onCompleted.addListener(
  async (details) => {
    try {
      const { statusCode, url, method, responseHeaders, tabId, requestId } = details;
      if (tabId === -1) return; // ignore background/system

      const reqUrl = new URL(url);
      const urlRoot = getRootDomain(reqUrl.hostname);
      const pageRoot = tabRoot.get(tabId);
      if (!urlRoot || !pageRoot) return;
      if (urlRoot !== pageRoot) return; // same-host constraint
      if (await shouldIgnoreDomain(urlRoot)) return;

      if (!hasRequiredRequestId(responseHeaders)) return;
      const socrataReqId = getRequestIdValue(responseHeaders!);
      if (!socrataReqId) return;

      // Capture session cookie and CSRF token if present
      const domainData = domainCookies.get(urlRoot);
      const sessionCookie = domainData?.cookies?.['_frontend_session'] || null;
      const csrfToken = domainData?.cookies?.['socrata-csrf-token'] || null;

      // Calculate duration
      const startTime = requestStartTimes.get(requestId);
      const duration = startTime ? Date.now() - startTime : null;

      // Clean up start time from map
      if (startTime) {
        requestStartTimes.delete(requestId);
      }

      // Parse Socrata API details
      const socrataInfo = parseSocrataRequest(url, method, statusCode);

      const entry: LogEntry = {
        url,
        method: method as LogEntry['method'],
        status: statusCode,
        ts: Date.now(),
        requestId: socrataReqId,
        domain: urlRoot,
        duration,
        sessionCookie,
        csrfToken,
        ...socrataInfo,
      };

      await addLogForDomain(urlRoot, entry);
    } catch (err) {
      console.error('Error logging request:', err);
    }
  },
  { urls: ['<all_urls>'] },
  ['responseHeaders', 'extraHeaders']
);

// Alarm handler
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'purgeOldLogs') {
    // Daily prune job
    const retentionDays = (await getSync<number>('retentionDays')) ?? DEFAULTS.retentionDays;
    const maxAgeMs = retentionDays * 24 * 60 * 60 * 1000;
    const now = Date.now();

    const all = await chrome.storage.local.get(null);
    const updates: Record<string, LogEntry[]> = {};
    for (const [key, value] of Object.entries(all)) {
      if (!key.startsWith('logs:')) continue;
      if (!Array.isArray(value)) continue;
      updates[key] = value.filter((e: LogEntry) => now - e.ts <= maxAgeMs);
    }
    if (Object.keys(updates).length) {
      await setLocal(updates);
    }
  } else if (alarm.name === 'refreshSocrataCases') {
    // Socrata cases refresh
    try {
      await refreshSocrataCases();
    } catch {
      // Error state already persisted to socrataCaseSettings; nothing else to do here.
    }
  }
});

// Message handler for manual actions
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'refreshSocrataCases') {
    refreshSocrataCases()
      .then(() => sendResponse({ success: true }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true; // Keep channel open for async response
  }
  return false;
});
