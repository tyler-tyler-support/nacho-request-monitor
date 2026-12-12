import React from 'react';
import { useAppDispatch, useAppSelector } from '../hooks/useRedux';
import { setFilters, selectFilters } from '../store/slices/logsSlice';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';
import { Card } from './ui/Card';

export const FilterPanel: React.FC = () => {
  const dispatch = useAppDispatch();
  const filters = useAppSelector(selectFilters);

  const handleStatusToggle = (status: keyof typeof filters.statuses) => {
    dispatch(
      setFilters({
        ...filters,
        statuses: {
          ...filters.statuses,
          [status]: !filters.statuses[status],
        },
      })
    );
  };

  const handleMethodToggle = (method: keyof typeof filters.methods) => {
    dispatch(
      setFilters({
        ...filters,
        methods: {
          ...filters.methods,
          [method]: !filters.methods[method],
        },
      })
    );
  };

  const handleUrlPatternChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    dispatch(
      setFilters({
        ...filters,
        urlPattern: e.target.value,
      })
    );
  };

  const handleClearFilters = () => {
    dispatch(
      setFilters({
        statuses: { '2xx': true, '3xx': true, '4xx': true, '5xx': true },
        methods: { GET: true, POST: true, PUT: true, DELETE: true, PATCH: true },
        urlPattern: '',
      })
    );
  };

  return (
    <Card>
      <div className="flex items-center gap-4 flex-wrap">
        {/* Header */}
        <h3 className="font-semibold text-sm">Filters</h3>

        {/* Status Filters */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Status
          </label>
          <div className="flex gap-1.5">
            {(['2xx', '3xx', '4xx', '5xx'] as const).map((status) => (
              <Button
                key={status}
                size="sm"
                variant={filters.statuses[status] ? 'default' : 'outline'}
                aria-pressed={filters.statuses[status]}
                onClick={() => handleStatusToggle(status)}
              >
                {status}
              </Button>
            ))}
          </div>
        </div>

        {/* Method Filters */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Method
          </label>
          <div className="flex gap-1.5">
            {(['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] as const).map((method) => (
              <Button
                key={method}
                size="sm"
                variant={filters.methods[method] ? 'default' : 'outline'}
                aria-pressed={filters.methods[method]}
                onClick={() => handleMethodToggle(method)}
              >
                {method}
              </Button>
            ))}
          </div>
        </div>

        {/* URL Pattern Filter */}
        <div className="flex items-center gap-2 flex-1 min-w-[160px]">
          <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">
            URL
          </label>
          <TextField
            type="text"
            aria-label="Filter by URL"
            value={filters.urlPattern}
            onChange={handleUrlPatternChange}
            placeholder="Filter by URL..."
            hostClassName="flex-1 min-w-0"
          />
        </div>

        {/* Clear Button */}
        <Button variant="ghost" size="sm" onClick={handleClearFilters}>
          Clear All
        </Button>
      </div>
    </Card>
  );
};
