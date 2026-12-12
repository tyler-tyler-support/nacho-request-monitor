import { createSlice, createSelector, PayloadAction } from '@reduxjs/toolkit';
import type { LogEntry, SortColumn, FilterState } from '@shared/types';
import { getStatusCategory } from '@shared/utils/formatters';

interface LogsState {
  logs: LogEntry[];
  currentDomain: string | null;
  availableDomains: string[];
  sortConfig: {
    column: SortColumn;
    direction: 'asc' | 'desc';
  };
  filters: FilterState;
  /** Hide requests completed at or before this time (Clear Display / Restore Logs). null = show everything stored. */
  displaySince?: number | null;
}

const initialState: LogsState = {
  logs: [],
  currentDomain: null,
  availableDomains: [],
  sortConfig: {
    column: 'time',
    direction: 'desc',
  },
  filters: {
    statuses: { '2xx': true, '3xx': true, '4xx': true, '5xx': true },
    methods: { GET: true, POST: true, PUT: true, DELETE: true, PATCH: true },
    urlPattern: '',
  },
  displaySince: null,
};

const logsSlice = createSlice({
  name: 'logs',
  initialState,
  reducers: {
    setLogs: (state, action: PayloadAction<LogEntry[]>) => {
      state.logs = action.payload;
    },
    setCurrentDomain: (state, action: PayloadAction<string | null>) => {
      state.currentDomain = action.payload;
      state.displaySince = null;
    },
    setAvailableDomains: (state, action: PayloadAction<string[]>) => {
      state.availableDomains = action.payload;
    },
    setSortConfig: (
      state,
      action: PayloadAction<{ column: SortColumn; direction: 'asc' | 'desc' }>
    ) => {
      state.sortConfig = action.payload;
    },
    setFilters: (state, action: PayloadAction<FilterState>) => {
      state.filters = action.payload;
    },
    setDisplaySince: (state, action: PayloadAction<number | null>) => {
      state.displaySince = action.payload;
    },
  },
});

export const { setLogs, setCurrentDomain, setAvailableDomains, setSortConfig, setFilters, setDisplaySince } = logsSlice.actions;

// Selectors
export const selectLogs = (state: { logs: LogsState }) => state.logs.logs;
export const selectDisplaySince = (state: { logs: LogsState }) => state.logs.displaySince ?? null;
export const selectCurrentDomain = (state: { logs: LogsState }) => state.logs.currentDomain;
export const selectAvailableDomains = (state: { logs: LogsState }) => state.logs.availableDomains;
export const selectSortConfig = (state: { logs: LogsState }) => state.logs.sortConfig;
export const selectFilters = (state: { logs: LogsState }) => state.logs.filters;

// Memoized selector for filtered and sorted logs
export const selectFilteredAndSortedLogs = createSelector(
  [selectLogs, selectFilters, selectSortConfig],
  (logs, filters, sortConfig) => {
    // Apply filters
    let filtered = logs.filter((log) => {
      // Filter by status
      const statusCategory = getStatusCategory(log.status);
      if (!filters.statuses[statusCategory]) {
        return false;
      }

      // Filter by method
      if (!filters.methods[log.method]) {
        return false;
      }

      // Filter by URL pattern
      if (filters.urlPattern && !log.url.toLowerCase().includes(filters.urlPattern.toLowerCase())) {
        return false;
      }

      return true;
    });

    // Apply sorting
    filtered = [...filtered].sort((a, b) => {
      let comparison = 0;

      switch (sortConfig.column) {
        case 'status':
          comparison = a.status - b.status;
          break;
        case 'method':
          comparison = a.method.localeCompare(b.method);
          break;
        case 'url':
          comparison = a.url.localeCompare(b.url);
          break;
        case 'duration':
          comparison = (a.duration || 0) - (b.duration || 0);
          break;
        case 'time':
          comparison = a.ts - b.ts;
          break;
        default:
          comparison = 0;
      }

      return sortConfig.direction === 'asc' ? comparison : -comparison;
    });

    return filtered;
  }
);

// Selector for log statistics
export const selectLogStats = createSelector([selectLogs], (logs) => {
  const stats = {
    total: logs.length,
    byStatus: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 },
    avgDuration: 0,
  };

  if (logs.length === 0) {
    return stats;
  }

  let totalDuration = 0;
  let durationCount = 0;

  logs.forEach((log) => {
    const category = getStatusCategory(log.status);
    stats.byStatus[category] += 1;

    if (log.duration !== null) {
      totalDuration += log.duration;
      durationCount += 1;
    }
  });

  stats.avgDuration = durationCount > 0 ? Math.round((totalDuration / durationCount) * 100) / 100 : 0;

  return stats;
});

export default logsSlice.reducer;
