import React, { Suspense, lazy, useState, useMemo } from 'react';
import { Copy, Download, RotateCcw, Trash2 } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../hooks/useRedux';
import {
  setSortConfig,
  selectSortConfig,
  selectFilters,
  selectCurrentDomain,
  setDisplaySince,
  selectDisplaySince,
} from '../store/slices/logsSlice';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './ui/Table';
import { Badge } from './ui/Badge';
import { Tabs } from './ui/Tabs';
import { Button } from './ui/Button';
import { IconButton } from './ui/IconButton';
import { SelectField } from './ui/SelectField';
import { Card } from './ui/Card';
import { FilterPanel } from './FilterPanel';
import { ExportDialog } from './ExportDialog';
import type { LogEntry, SortColumn } from '@shared/types';
import { formatLocalDateTime, formatDuration } from '@shared/utils/formatters';

// Recharts only loads when the Graph tab is opened.
const RequestDurationGraph = lazy(() =>
  import(/* webpackChunkName: "request-graph" */ './RequestDurationGraph').then((m) => ({ default: m.RequestDurationGraph })),
);

interface RequestsViewProps {
  logs: LogEntry[];
}

type RequestType = 'errors' | 'success' | 'graph';
type GroupBy = 'none' | 'apiVersion' | 'resourceType' | 'operation' | 'errorCategory';

export const RequestsView: React.FC<RequestsViewProps> = ({ logs }) => {
  const dispatch = useAppDispatch();
  const sortConfig = useAppSelector(selectSortConfig);
  const filters = useAppSelector(selectFilters);
  const currentDomain = useAppSelector(selectCurrentDomain);
  const displaySince = useAppSelector(selectDisplaySince);

  const [requestType, setRequestType] = useState<RequestType>('errors');
  const [groupBy, setGroupBy] = useState<GroupBy>('none');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  // Filter logs by request type AND Redux filters
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      // Clear Display / Restore Logs cutoff
      if (displaySince !== null && log.ts <= displaySince) return false;

      // First apply tab filter (Errors/Success)
      let passesTabFilter = false;
      if (requestType === 'errors') {
        passesTabFilter = log.status >= 400;
      } else if (requestType === 'success') {
        passesTabFilter = log.status >= 200 && log.status < 400;
      } else {
        passesTabFilter = true; // graph view shows all
      }

      if (!passesTabFilter) {
        return false;
      }

      // Then apply Redux status filters
      const statusCategory =
        log.status >= 500 ? '5xx' :
        log.status >= 400 ? '4xx' :
        log.status >= 300 ? '3xx' : '2xx';

      if (!filters.statuses[statusCategory]) return false;

      // Apply method filter
      if (!filters.methods[log.method as keyof typeof filters.methods]) return false;

      // Apply URL pattern filter
      if (filters.urlPattern && !log.url.toLowerCase().includes(filters.urlPattern.toLowerCase())) {
        return false;
      }

      return true;
    });
  }, [logs, requestType, filters, displaySince]);

  // Sort filtered logs
  const sortedLogs = useMemo(() => {
    const sorted = [...filteredLogs];
    sorted.sort((a, b) => {
      let compareValue = 0;

      switch (sortConfig.column) {
        case 'status':
          compareValue = a.status - b.status;
          break;
        case 'method':
          compareValue = a.method.localeCompare(b.method);
          break;
        case 'duration':
          compareValue = (a.duration || 0) - (b.duration || 0);
          break;
        case 'time':
          compareValue = a.ts - b.ts;
          break;
      }

      return sortConfig.direction === 'asc' ? compareValue : -compareValue;
    });
    return sorted;
  }, [filteredLogs, sortConfig]);

  const errorCount = useMemo(() => logs.filter(log => log.status >= 400).length, [logs]);
  const successCount = useMemo(() => logs.filter(log => log.status >= 200 && log.status < 400).length, [logs]);

  const handleSort = (column: SortColumn) => {
    const direction =
      sortConfig.column === column && sortConfig.direction === 'asc' ? 'desc' : 'asc';
    dispatch(setSortConfig({ column, direction }));
  };

  const getSortIcon = (column: SortColumn) => {
    if (sortConfig.column !== column) return '⇅';
    return sortConfig.direction === 'asc' ? '↑' : '↓';
  };

  const getStatusBadgeVariant = (status: number) => {
    if (status >= 500) return 'error';
    if (status >= 400) return 'warning';
    if (status >= 300) return 'secondary';
    return 'success';
  };

  const copyToClipboard = async (requestId: string) => {
    try {
      await navigator.clipboard.writeText(requestId);
      setCopiedId(requestId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const DAY_MS = 24 * 60 * 60 * 1000;

  // Clear Display: hide everything captured so far; requests that arrive later still show. Stored logs and filters are untouched.
  const handleClearDisplay = () => dispatch(setDisplaySince(Date.now()));

  // Restore Logs (24h): show the last 24 hours again.
  const handleRestoreLogs = () => dispatch(setDisplaySince(Date.now() - DAY_MS));

  const handleShowAll = () => dispatch(setDisplaySince(null));

  const hiddenCount = displaySince === null ? 0 : logs.filter(log => log.ts <= displaySince).length;

  // Group logs if needed
  const groupedLogs = useMemo(() => {
    const grouped: Record<string, LogEntry[]> = {};
    if (groupBy === 'none') {
      grouped['all'] = sortedLogs;
    } else {
      sortedLogs.forEach(log => {
        const key = log[groupBy] || 'undefined';
        if (!grouped[key]) {
          grouped[key] = [];
        }
        grouped[key].push(log);
      });
    }
    return grouped;
  }, [sortedLogs, groupBy]);

  return (
    <div className="space-y-4">
      {/* Controls Header */}
      <div className="flex items-center justify-between">
        {/* Sub-tabs */}
        <Tabs
          value={requestType}
          onValueChange={(v) => setRequestType(v as RequestType)}
          items={[
            { value: 'errors', label: 'Errors', count: errorCount },
            { value: 'success', label: 'Success', count: successCount },
            { value: 'graph', label: 'Graph' },
          ]}
        />

        {/* Actions */}
        <div className="flex items-center gap-2">
          {/* Group By Select */}
          <SelectField
            aria-label="Group by"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as GroupBy)}
          >
            <option value="none">No Grouping</option>
            <option value="apiVersion">Group by API Version</option>
            <option value="resourceType">Group by Resource Type</option>
            <option value="operation">Group by Operation</option>
            <option value="errorCategory">Group by Error Category</option>
          </SelectField>

          {/* Restore Button */}
          <IconButton label="Export logs" variant="outlined" onClick={() => setExportOpen(true)}>
            <Download size={14} />
          </IconButton>
          <IconButton label="Restore Logs (24h)" variant="outlined" onClick={handleRestoreLogs}>
            <RotateCcw size={14} />
          </IconButton>

          {/* Clear Button */}
          <IconButton label="Clear Display" variant="outlined" theme="error" onClick={handleClearDisplay}>
            <Trash2 size={14} />
          </IconButton>
        </div>
      </div>

      {/* Filters - Horizontal Layout */}
      <FilterPanel />

      {/* Graph View */}
      {requestType === 'graph' && currentDomain && (
        <Suspense fallback={<div role="status" className="text-sm text-muted-foreground">Loading graph</div>}>
          <RequestDurationGraph currentDomain={currentDomain} logs={logs} />
        </Suspense>
      )}

      {displaySince !== null && (
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground px-1">
          <span>
            Showing requests since {formatLocalDateTime(displaySince)} — {hiddenCount} earlier request{hiddenCount === 1 ? '' : 's'} hidden
          </span>
          <Button size="sm" variant="outline" onClick={handleShowAll}>
            Show all
          </Button>
        </div>
      )}

      {/* Table */}
      {requestType !== 'graph' && (Object.keys(groupedLogs).length === 0 || sortedLogs.length === 0) && (
        <Card className="text-center py-12 text-muted-foreground">
          <p className="text-lg mb-2">No {requestType} logged</p>
          <p className="text-sm">
            {requestType === 'errors'
              ? 'Failed requests with X-Socrata-RequestId header will appear here'
              : 'Successful requests will appear here'
            }
          </p>
        </Card>
      )}

      {requestType !== 'graph' && (Object.keys(groupedLogs).length > 0 && sortedLogs.length > 0) && (
        <div key={`table-${requestType}`} className="space-y-6">
          {Object.entries(groupedLogs).map(([group, groupLogs]) => (
            <div key={group}>
              {groupBy !== 'none' && (
                <h3 className="text-sm font-semibold mb-3 px-1 text-foreground uppercase tracking-wider">
                  {group} <span className="text-muted-foreground font-normal">({groupLogs.length})</span>
                </h3>
              )}

              <Card noPadding className="overflow-hidden">
                <Table className="table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead
                        className="cursor-pointer hover:bg-muted/50 select-none whitespace-nowrap w-20"
                        onClick={() => handleSort('status')}
                      >
                        Status {getSortIcon('status')}
                      </TableHead>
                      <TableHead
                        className="cursor-pointer hover:bg-muted/50 select-none whitespace-nowrap w-20"
                        onClick={() => handleSort('method')}
                      >
                        Method {getSortIcon('method')}
                      </TableHead>
                      <TableHead>Endpoint</TableHead>
                      <TableHead className="w-28">
                        RequestId
                        <br />
                        <span className="text-[10px] font-normal text-muted-foreground">
                          (click to copy)
                        </span>
                      </TableHead>
                      <TableHead
                        className="cursor-pointer hover:bg-muted/50 select-none whitespace-nowrap w-24"
                        onClick={() => handleSort('duration')}
                      >
                        Duration {getSortIcon('duration')}
                      </TableHead>
                      <TableHead
                        className="cursor-pointer hover:bg-muted/50 select-none whitespace-nowrap w-24"
                        onClick={() => handleSort('time')}
                      >
                        Time {getSortIcon('time')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groupLogs.map((log) => (
                      <TableRow key={log.requestId} className="hover:bg-muted/50">
                        <TableCell className="py-2">
                          <Badge variant={getStatusBadgeVariant(log.status)}>
                            {log.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2">
                          <span className="font-mono text-xs font-semibold">{log.method}</span>
                        </TableCell>
                        <TableCell className="py-2">
                          <span className="font-mono text-xs text-muted-foreground truncate block" title={log.url}>
                            {new URL(log.url).pathname}
                          </span>
                        </TableCell>
                        <TableCell className="py-2 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => copyToClipboard(log.requestId)}
                            className="group flex items-center gap-1 w-full min-w-0 font-mono text-xs"
                            title="Click to copy"
                          >
                            <span className="truncate min-w-0">{log.requestId}</span>
                            <Copy
                              size={12}
                              className={`flex-shrink-0 ${copiedId === log.requestId ? 'text-green-600' : 'text-muted-foreground'}`}
                            />
                          </button>
                        </TableCell>
                        <TableCell className="py-2">
                          <span className="font-mono text-xs">{formatDuration(log.duration)}</span>
                        </TableCell>
                        <TableCell className="py-2 overflow-hidden">
                          <span className="text-[11px] text-muted-foreground whitespace-nowrap">{formatLocalDateTime(log.ts)}</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            </div>
          ))}
        </div>
      )}

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} domain={currentDomain} logs={logs} />
    </div>
  );
};
