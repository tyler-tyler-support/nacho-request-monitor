import React, { useState } from 'react';
import { JsonViewer } from './JsonViewer';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';
import { SelectField } from './ui/SelectField';
import { Card } from './ui/Card';
import { Badge } from './ui/Badge';
import { Tabs } from './ui/Tabs';
import { Dialog } from './ui/Dialog';
import { useAppSelector } from '../hooks/useRedux';
import { selectCurrentDomain, selectAvailableDomains } from '../store/slices/logsSlice';

type ApiCategory = 'datasets' | 'publishing' | 'users' | 'admin' | 'other';

interface ApiEndpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  name: string;
  description: string;
  url: string;
  category: ApiCategory;
  internal: boolean;
}

const API_ENDPOINTS: ApiEndpoint[] = [
  // Datasets
  {
    method: 'GET',
    name: 'Catalog API',
    description: 'Query the catalog for datasets on this domain',
    url: 'https://{domain}/api/catalog/v1?domains={domain}',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Find OBE 4x4',
    description: 'Find the original 4x4 before asset was migrated',
    url: 'https://{domain}/api/migrations/{4x4}?return_all_phases=true',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Activity Log API',
    description: 'View activity log for a specific dataset. Can filter by date and order',
    url: "https://{domain}/api/activity_log.json?$where=dataset_uid='{4x4}'&$order=created_at ASC",
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Revision History',
    description: "Get sequence of revisions with 'failed_at' and 'failure' details",
    url: 'https://{domain}/api/publishing/v1/revision/{4x4}',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Find Columns on Dataset',
    description: 'List all columns and their metadata for a dataset',
    url: 'https://{domain}/api/views/{4x4}/groups',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Find Transforms on Dataset',
    description: 'View transformations applied to a dataset',
    url: 'https://{domain}/api/publishing/v1/revision/{4x4}/config',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Get Broken SOQL Query',
    description: 'Find the original query from a broken SOQL query',
    url: 'https://{domain}/api/views/{4x4}?method=getBrokenQuery',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Check View Replication Status',
    description: 'Check replication status for federated datasets',
    url: 'https://{domain}/views/{4x4}/replication.json',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Parent Dataset of Spatial Lens',
    description: 'Find the parent dataset of a spatial lens',
    url: 'https://{domain}/api/curated_regions?enabledOnly=false',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Dataset Archive Status',
    description: 'Get archival status and version information',
    url: 'https://{domain}/api/archival?id={4x4}',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Dataset Archive Version Status',
    description: 'Check status of a specific archived version',
    url: 'https://{domain}/api/archival?method=status&id={4x4}&version={version}',
    category: 'datasets',
    internal: true,
  },
  {
    method: 'POST',
    name: 'Delete Computed Column',
    description: 'Remove a computed column from a dataset',
    url: 'https://{domain}/api/views/{4x4}?uid={4x4}&columnId={columnId}&method=deleteComputedRegionColumn',
    category: 'datasets',
    internal: true,
  },

  // Publishing
  {
    method: 'GET',
    name: 'Get Upload Request Info',
    description: 'Find upload request information and transform IDs',
    url: 'https://{domain}/api/publishing/v1/revision/{4x4}/{revision_seq}',
    category: 'publishing',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Schema Only Working Copy',
    description: 'Create a schema-only working copy without data',
    url: 'https://{domain}/api/views/{4x4}/publication.json?method=copySchema',
    category: 'publishing',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Check Publication Status',
    description: 'Check the status of ongoing publication operations',
    url: 'https://{domain}/api/views/{4x4}?method=operationStatuses',
    category: 'publishing',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Download Draft Source File',
    description: 'Download the source file from a draft',
    url: 'https://{domain}/api/publishing/v1/revision/{4x4}/{revision_seq}/source/download',
    category: 'publishing',
    internal: true,
  },
  {
    method: 'POST',
    name: 'Create Dataset Draft',
    description: 'Create a working copy/draft of a dataset',
    url: 'https://{domain}/api/views/{4x4}/publication?method=copy',
    category: 'publishing',
    internal: true,
  },
  {
    method: 'POST',
    name: 'Publish Working Copy',
    description: 'Publish a working copy to production',
    url: 'https://{domain}/api/views/{working_copy_id}/publication.json',
    category: 'publishing',
    internal: true,
  },
  {
    method: 'POST',
    name: 'Create SOQL Derived View',
    description: 'Create a new filtered view using SOQL',
    url: 'https://{domain}/api/views',
    category: 'publishing',
    internal: true,
  },
  {
    method: 'PUT',
    name: 'Remove PDF Attachment',
    description: "Remove .pdf attachments from dataset metadata. Find 'metadata.attachments' in /api/views/, remove PDFs, then PUT full response",
    url: 'https://{domain}/api/views/{4x4}',
    category: 'publishing',
    internal: true,
  },
  {
    method: 'PUT',
    name: 'Create Single Rollup',
    description: 'Create or update a rollup on a dataset',
    url: 'https://{domain}/api/views/{4x4}/rollup/{rollup_name}',
    category: 'publishing',
    internal: true,
  },

  // Users & Roles
  {
    method: 'GET',
    name: 'Find Users',
    description: 'Search for users by screen_names, emails, or ids',
    url: 'https://opendata.socrata.com/api/catalog/v1/users?{search_type}={search_term}',
    category: 'users',
    internal: true,
  },
  {
    method: 'GET',
    name: 'User Details & Rights',
    description: 'Get detailed user information and permissions',
    url: 'https://{domain}/api/users/{user_4x4}.json',
    category: 'users',
    internal: true,
  },
  {
    method: 'PUT',
    name: 'Transfer Ownership',
    description: 'Transfer ownership of an asset to another user',
    url: 'https://{domain}/api/views/{4x4}.json?method=transferOwnership&userId={user_4x4}',
    category: 'users',
    internal: true,
  },
  {
    method: 'GET',
    name: 'View Roles on Domain',
    description: 'List all standard and custom roles on a domain',
    url: 'https://{domain}/api/roles',
    category: 'users',
    internal: true,
  },
  {
    method: 'DELETE',
    name: 'Remove User Role',
    description: 'Remove a role from a user',
    url: 'https://{domain}/api/roles/{role_id}/users/{user_id}',
    category: 'users',
    internal: true,
  },
  {
    method: 'PUT',
    name: 'Soft Delete Users',
    description: 'Soft delete a user (can be restored)',
    url: 'https://{domain}/api/users.json?method=softDelete&uid={user_4x4}',
    category: 'users',
    internal: true,
  },

  // Admin
  {
    method: 'GET',
    name: 'All Domain Configurations',
    description: "Get all domain configuration settings with 'updated at' timestamps. Also shows internal panel settings in API form",
    url: 'https://{domain}/api/configurations',
    category: 'admin',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Site Analytics Datasets',
    description: 'Get all site analytics datasets in a domain',
    url: 'https://{domain}/api/instrumentation_resource',
    category: 'admin',
    internal: true,
  },
  {
    method: 'DELETE',
    name: 'Delete Asset',
    description: 'Permanently delete an asset',
    url: 'https://{domain}/api/views/{4x4}',
    category: 'admin',
    internal: true,
  },
  {
    method: 'POST',
    name: 'Migrate Assets to Another Domain',
    description: 'Migrate one or more assets to a different domain',
    url: 'https://{domain}/api/migrate_domain',
    category: 'admin',
    internal: true,
  },
  {
    method: 'GET',
    name: 'DataSync Job Logs',
    description: 'View logs for a DataSync job',
    url: 'https://{domain}/datasync/id/{4x4}/log',
    category: 'admin',
    internal: true,
  },
  {
    method: 'GET',
    name: 'All Schedules on Domain',
    description: 'List all scheduled jobs on the domain',
    url: 'https://{domain}/api/publishing/v1/schedule',
    category: 'admin',
    internal: true,
  },
  {
    method: 'GET',
    name: 'Check Schedule Details',
    description: 'Get schedule details including owner',
    url: 'https://{domain}/api/publishing/v1/schedule/{4x4}',
    category: 'admin',
    internal: true,
  },
  {
    method: 'PATCH',
    name: 'Transfer Schedule Ownership',
    description: 'Transfer ownership of a schedule to another user',
    url: 'https://{domain}/api/publishing/v1/schedule/{4x4}/chown/{user_4x4}',
    category: 'admin',
    internal: true,
  },
  {
    method: 'PUT',
    name: 'Increase Schedule Quota',
    description: 'Increase schedule quota limits for datasets',
    url: 'https://{domain}/api/publishing/v1/internal/update_quotas',
    category: 'admin',
    internal: true,
  },
  {
    method: 'POST',
    name: 'Enable Dataset Archiving',
    description: 'Enroll a dataset in archiving',
    url: 'https://{domain}/api/archival?method=enroll&id={4x4}',
    category: 'admin',
    internal: true,
  },

  // Other
  {
    method: 'GET',
    name: 'Search API',
    description: 'Search datasets on this domain',
    url: 'https://{domain}/api/catalog/v1?q={query}&domains={domain}',
    category: 'other',
    internal: false,
  },
  {
    method: 'GET',
    name: 'Health Check',
    description: 'Check if the domain is responding',
    url: 'https://{domain}/api/health',
    category: 'other',
    internal: false,
  },
];

export const ApiTroubleshooting: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState<ApiCategory>('datasets');
  const [currentDomain, setCurrentDomain] = useState('');
  const [editedUrls, setEditedUrls] = useState<Record<number, string>>({});

  // Get domain from Redux state (last active domain with logs)
  const reduxCurrentDomain = useAppSelector(selectCurrentDomain);
  const availableDomains = useAppSelector(selectAvailableDomains);

  React.useEffect(() => {
    // Priority 1: Use Redux current domain (last active domain with logged requests)
    if (reduxCurrentDomain && !reduxCurrentDomain.includes('chrome-extension://')) {
      setCurrentDomain(reduxCurrentDomain);
      return;
    }

    // Priority 2: Use first available domain from logs
    if (availableDomains.length > 0 && !availableDomains[0].includes('chrome-extension://')) {
      setCurrentDomain(availableDomains[0]);
      return;
    }

    // Priority 3: Get current active tab domain (but exclude extension URLs)
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.url) {
        try {
          const url = new URL(tabs[0].url);
          const hostname = url.hostname;
          // Exclude chrome-extension:// URLs
          if (!hostname.includes('chrome-extension') && hostname.length > 0) {
            setCurrentDomain(hostname);
          }
        } catch (e) {
          // Ignore invalid URLs
        }
      }
    });
  }, [reduxCurrentDomain, availableDomains]);

  const getUrlForEndpoint = (index: number, endpoint: ApiEndpoint): string => {
    if (editedUrls[index] !== undefined) {
      return editedUrls[index];
    }
    return endpoint.url.replace(/{domain}/g, currentDomain);
  };

  const handleUrlChange = (index: number, value: string) => {
    setEditedUrls({ ...editedUrls, [index]: value });
  };

  const categories: { id: ApiCategory; label: string }[] = [
    { id: 'datasets', label: 'Datasets' },
    { id: 'publishing', label: 'Publishing' },
    { id: 'users', label: 'Users & Roles' },
    { id: 'admin', label: 'Admin' },
    { id: 'other', label: 'Other' },
  ];

  const filteredEndpoints = API_ENDPOINTS.filter(
    (endpoint) => endpoint.category === activeCategory
  );

  const [loadingIndex, setLoadingIndex] = useState<number | null>(null);
  // Index of a state-changing call waiting for the user's confirmation.
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const [results, setResults] = useState<Record<number, { status: number; body: string; headers: Record<string, string> }>>({});

  const handleSend = async (index: number) => {
    const endpoint = API_ENDPOINTS[index];
    const url = editedUrls[index] || endpoint.url.replace(/{domain}/g, currentDomain);

    setLoadingIndex(index);
    setResults({ ...results, [index]: undefined as any });

    try {
      // Extract domain from URL
      const urlObj = new URL(url);
      const domain = urlObj.hostname;

      // Get ALL cookies for this domain
      const cookies = await chrome.cookies.getAll({ domain });
      const cookieString = cookies.map(c => `${c.name}=${c.value}`).join('; ');

      // Get CSRF token for non-GET requests
      let csrfToken = null;
      if (endpoint.method !== 'GET' && cookieString) {
        const csrfResponse = await fetch(`https://${domain}/api/users/current`, {
          credentials: 'include',
          headers: {
            'Accept': 'application/json',
          },
        });
        csrfToken = csrfResponse.headers.get('X-CSRF-Token');
      }

      // Make the actual request
      const headers: Record<string, string> = {
        'Accept': 'application/json',
      };

      if (csrfToken) {
        headers['X-CSRF-Token'] = csrfToken;
      }

      const options: RequestInit = {
        method: endpoint.method,
        headers,
        credentials: 'include',
      };

      const response = await fetch(url, options);
      const responseBody = await response.text();

      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      setResults({
        ...results,
        [index]: {
          status: response.status,
          body: responseBody,
          headers: responseHeaders,
        },
      });
    } catch (error) {
      setResults({
        ...results,
        [index]: {
          status: 0,
          body: error instanceof Error ? error.message : String(error),
          headers: {},
        },
      });
    } finally {
      setLoadingIndex(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold mb-2">API Troubleshooting</h2>
        <p className="text-sm text-muted-foreground">
          Common internal API calls for debugging and administration
        </p>
      </div>

      {/* Category Tabs */}
      <Tabs
        value={activeCategory}
        onValueChange={(v) => setActiveCategory(v as ApiCategory)}
        items={categories.map((category) => ({ value: category.id, label: category.label }))}
      />

      {/* Current Domain Selector */}
      {currentDomain && (
        <div className="flex items-center gap-2 text-sm">
          <span className="font-semibold text-muted-foreground">Current domain:</span>
          <SelectField
            aria-label="Current domain"
            value={currentDomain}
            onChange={(e) => setCurrentDomain(e.target.value)}
          >
            {availableDomains
              .filter(domain => !domain.includes('chrome-extension://'))
              .map(domain => (
                <option key={domain} value={domain}>{domain}</option>
              ))
            }
          </SelectField>
        </div>
      )}

      {/* API Endpoint Cards */}
      <div className="grid grid-cols-2 gap-4">
        {filteredEndpoints.map((endpoint) => {
          const absoluteIndex = API_ENDPOINTS.indexOf(endpoint);

          return (
            <Card key={absoluteIndex}>
              <div className="flex items-center gap-2 mb-2">
                <Badge
                  variant={
                    endpoint.method === 'GET'
                      ? 'default'
                      : endpoint.method === 'POST'
                      ? 'success'
                      : endpoint.method === 'PUT'
                      ? 'warning'
                      : endpoint.method === 'DELETE'
                      ? 'error'
                      : 'secondary'
                  }
                >
                  {endpoint.method}
                </Badge>
                <h3 className="text-sm font-semibold truncate">{endpoint.name}</h3>
              </div>

              <p className="text-xs text-muted-foreground mb-3">{endpoint.description}</p>

              <div className="flex gap-2">
                <TextField
                  type="text"
                  aria-label={`${endpoint.name} URL`}
                  value={getUrlForEndpoint(absoluteIndex, endpoint)}
                  onChange={(e) => handleUrlChange(absoluteIndex, e.target.value)}
                  className="font-mono text-xs"
                  hostClassName="flex-1 min-w-0"
                />
                <Button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    // Anything but a GET changes data on a live portal: confirm first.
                    if (endpoint.method === 'GET') handleSend(absoluteIndex);
                    else setPendingIndex(absoluteIndex);
                  }}
                  disabled={loadingIndex === absoluteIndex}
                >
                  {loadingIndex === absoluteIndex ? 'Sending...' : 'Send'}
                </Button>
              </div>

              {/* Results */}
              {results[absoluteIndex] && (
                <div className="mt-4 border-t pt-4">
                  <div className="flex items-center gap-2 mb-3">
                    <Badge
                      variant={
                        results[absoluteIndex].status >= 200 && results[absoluteIndex].status < 300
                          ? 'success'
                          : results[absoluteIndex].status >= 400
                          ? 'error'
                          : 'secondary'
                      }
                    >
                      {results[absoluteIndex].status === 0
                        ? 'Network Error'
                        : `${results[absoluteIndex].status}`}
                    </Badge>
                    <span className="text-sm font-semibold">Response</span>
                  </div>

                  {/* X-Socrata-RequestId */}
                  {results[absoluteIndex].headers['x-socrata-requestid'] && (
                    <div className="mb-3 p-2 bg-muted/50 rounded text-xs">
                      <span className="font-semibold">X-Socrata-RequestId:</span>{' '}
                      <span className="font-mono">{results[absoluteIndex].headers['x-socrata-requestid']}</span>
                    </div>
                  )}

                  {/* Response Body */}
                  <div className="bg-muted/30 rounded-md p-3 max-h-[400px] overflow-auto">
                    <JsonViewer data={results[absoluteIndex].body} />
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {pendingIndex !== null && (() => {
        const pending = API_ENDPOINTS[pendingIndex];
        const pendingUrl = getUrlForEndpoint(pendingIndex, pending);
        let host = '';
        try {
          host = new URL(pendingUrl).hostname;
        } catch {
          host = '(invalid URL)';
        }
        return (
          <Dialog open label={`Confirm ${pending.method} request`} onClose={() => setPendingIndex(null)}>
            <div className="space-y-3 text-sm">
              <p>
                This sends a request that can change data on a live portal, using your signed-in session.
                It cannot be undone from here.
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="text-muted-foreground">Call</dt>
                <dd>{pending.name}</dd>
                <dt className="text-muted-foreground">Method</dt>
                <dd>
                  <Badge variant={pending.method === 'DELETE' ? 'error' : 'warning'}>{pending.method}</Badge>
                </dd>
                <dt className="text-muted-foreground">Domain</dt>
                <dd>{host}</dd>
                <dt className="text-muted-foreground">URL</dt>
                <dd className="font-mono text-xs break-all">{pendingUrl}</dd>
              </dl>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setPendingIndex(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant={pending.method === 'DELETE' ? 'destructive' : 'default'}
                  onClick={() => {
                    const index = pendingIndex;
                    setPendingIndex(null);
                    handleSend(index);
                  }}
                >
                  Send {pending.method}
                </Button>
              </div>
            </div>
          </Dialog>
        );
      })()}
    </div>
  );
};
