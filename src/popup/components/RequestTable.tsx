import React from 'react';
import { useAppDispatch, useAppSelector } from '../hooks/useRedux';
import { setSortConfig, selectSortConfig } from '../store/slices/logsSlice';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './ui/Table';
import { Badge } from './ui/Badge';
import type { LogEntry, SortColumn } from '@shared/types';
import { formatLocalDateTime, formatDuration } from '@shared/utils/formatters';

interface RequestTableProps {
  logs: LogEntry[];
}

export const RequestTable: React.FC<RequestTableProps> = ({ logs }) => {
  const dispatch = useAppDispatch();
  const sortConfig = useAppSelector(selectSortConfig);

  const handleSort = (column: SortColumn) => {
    const direction =
      sortConfig.column === column && sortConfig.direction === 'asc' ? 'desc' : 'asc';
    dispatch(setSortConfig({ column, direction }));
  };

  const getSortIcon = (column: SortColumn) => {
    if (sortConfig.column !== column) return '↕';
    return sortConfig.direction === 'asc' ? '↑' : '↓';
  };

  const getStatusBadgeVariant = (status: number) => {
    if (status >= 500) return 'error';
    if (status >= 400) return 'warning';
    if (status >= 300) return 'secondary';
    return 'success';
  };

  if (logs.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p className="text-lg mb-2">No failed requests logged</p>
        <p className="text-sm">
          Failed requests with X-Socrata-RequestId header will appear here
        </p>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead
            className="cursor-pointer hover:bg-muted/50 select-none"
            onClick={() => handleSort('status')}
          >
            Status {getSortIcon('status')}
          </TableHead>
          <TableHead
            className="cursor-pointer hover:bg-muted/50 select-none"
            onClick={() => handleSort('method')}
          >
            Method {getSortIcon('method')}
          </TableHead>
          <TableHead
            className="cursor-pointer hover:bg-muted/50 select-none"
            onClick={() => handleSort('url')}
          >
            URL
          </TableHead>
          <TableHead
            className="cursor-pointer hover:bg-muted/50 select-none"
            onClick={() => handleSort('duration')}
          >
            Duration {getSortIcon('duration')}
          </TableHead>
          <TableHead
            className="cursor-pointer hover:bg-muted/50 select-none"
            onClick={() => handleSort('time')}
          >
            Time {getSortIcon('time')}
          </TableHead>
          <TableHead>API</TableHead>
          <TableHead>Type</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {logs.map((log) => (
          <TableRow key={log.requestId}>
            <TableCell>
              <Badge variant={getStatusBadgeVariant(log.status)}>
                {log.status}
              </Badge>
            </TableCell>
            <TableCell>
              <span className="font-mono text-xs">{log.method}</span>
            </TableCell>
            <TableCell>
              <span className="font-mono text-xs truncate block max-w-[300px]" title={log.url}>
                {new URL(log.url).pathname}
              </span>
            </TableCell>
            <TableCell>
              <span className="font-mono text-xs">{formatDuration(log.duration)}</span>
            </TableCell>
            <TableCell>
              <span className="text-xs">{formatLocalDateTime(log.ts)}</span>
            </TableCell>
            <TableCell>
              <span className="text-xs text-muted-foreground">{log.apiVersion}</span>
            </TableCell>
            <TableCell>
              <span className="text-xs text-muted-foreground capitalize">
                {log.resourceType}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
