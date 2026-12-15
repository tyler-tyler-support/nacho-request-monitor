import React, { useState, useEffect, useMemo } from 'react';
import { ExternalLink, Copy, Briefcase } from 'lucide-react';
import type { CaseSortBy } from '@shared/types/cases';
import type { SocrataCase } from '@shared/types/socrata';
import { IconButton } from './ui/IconButton';
import { TextField } from './ui/TextField';
import { SelectField } from './ui/SelectField';
import { Card } from './ui/Card';
import { Disclosure } from './ui/Disclosure';

type DateRangeUnit = 'all' | 'day' | 'week' | 'month';

// Status order for grouping
const STATUS_ORDER = ['Open', 'Need More Info', 'Ref to Dev', 'Active', 'In Progress', 'Pending', 'Resolved'];

const getAssigneeKey = (item: SocrataCase): string => item.assignee || 'Unknown';

const groupByAssignee = (items: SocrataCase[]): Record<string, SocrataCase[]> => {
  const groups: Record<string, SocrataCase[]> = {};
  items.forEach((item) => {
    const key = getAssigneeKey(item);
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  });
  return Object.fromEntries(Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)));
};

export const Cases: React.FC = () => {
  const [cases, setCases] = useState<SocrataCase[]>([]);
  const [sortBy, setSortBy] = useState<CaseSortBy>('status');
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(['Open']));
  // Per-assignee subgroups default to closed (unlike the top-level "Open" group).
  const [expandedSubGroups, setExpandedSubGroups] = useState<Set<string>>(new Set());
  const [filterAssignee, setFilterAssignee] = useState<string>('all');
  const [dateRangeValue, setDateRangeValue] = useState(3);
  const [dateRangeUnit, setDateRangeUnit] = useState<DateRangeUnit>('all');

  const loadCases = async () => {
    const result = await chrome.storage.local.get(['socrataCaseList', 'casesSortBy']);
    setCases(result.socrataCaseList || []);
    setSortBy(result.casesSortBy || 'status');
    setLoading(false);
  };

  useEffect(() => {
    loadCases();

    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes.socrataCaseList || changes.casesSortBy) {
        loadCases();
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  const toggleIn = (setter: React.Dispatch<React.SetStateAction<Set<string>>>) => (key: string) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const toggleGroup = toggleIn(setExpandedGroups);
  const toggleSubGroup = toggleIn(setExpandedSubGroups);

  const availableAssignees = useMemo(() => {
    const assignees = new Set<string>();
    cases.forEach((c) => {
      if (c.assignee) assignees.add(c.assignee);
    });
    return Array.from(assignees).sort();
  }, [cases]);

  // Date range in ms, or null for "All Time" (no filtering)
  const dateRangeMs = useMemo(() => {
    if (dateRangeUnit === 'all') return null;
    const msPerDay = 24 * 60 * 60 * 1000;
    switch (dateRangeUnit) {
      case 'day':
        return dateRangeValue * msPerDay;
      case 'week':
        return dateRangeValue * 7 * msPerDay;
      case 'month':
        return dateRangeValue * 30 * msPerDay;
      default:
        return null;
    }
  }, [dateRangeValue, dateRangeUnit]);

  const openCount = useMemo(() => cases.filter((c) => c.status?.toLowerCase() !== 'closed').length, [cases]);

  const items = useMemo((): SocrataCase[] => {
    let open = cases.filter((c) => c.status && c.status.toLowerCase() !== 'closed');
    if (filterAssignee !== 'all') open = open.filter((c) => c.assignee === filterAssignee);
    if (dateRangeMs === null) return open;
    const cutoff = Date.now() - dateRangeMs;
    // Items with no created-date metadata are always kept rather than silently hidden
    return open.filter((c) => !c.createdTimestamp || c.createdTimestamp >= cutoff);
  }, [cases, filterAssignee, dateRangeMs]);

  const groupedItems = useMemo(() => {
    if (sortBy === 'none') return { 'All Items': items };

    const groups: Record<string, SocrataCase[]> = {};
    const keyOf = (item: SocrataCase) =>
      sortBy === 'status'
        ? item.status || 'Unknown'
        : sortBy === 'priority'
        ? item.priority || 'No Priority'
        : getAssigneeKey(item);
    items.forEach((item) => {
      const key = keyOf(item);
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    });

    if (sortBy !== 'status') return groups;

    const sorted: Record<string, SocrataCase[]> = {};
    STATUS_ORDER.forEach((status) => {
      if (groups[status]) sorted[status] = groups[status];
    });
    Object.keys(groups).forEach((status) => {
      if (!STATUS_ORDER.includes(status)) sorted[status] = groups[status];
    });
    return sorted;
  }, [items, sortBy]);

  const handleSortChange = async (newSort: CaseSortBy) => {
    setSortBy(newSort);
    await chrome.storage.local.set({ casesSortBy: newSort });
  };

  const handleItemClick = (url: string) => {
    chrome.tabs.create({ url });
  };

  const copyToClipboard = async (item: SocrataCase) => {
    const copyText = `Case Title: ${item.title}\nCase ID: ${item.caseId}\nCase Link: ${item.url}`;
    try {
      await navigator.clipboard.writeText(copyText);
      setCopiedId(item.caseId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  // Breaking each group down further by assignee only makes sense when "All Assignees" is
  // selected (a single-assignee filter would just produce one subgroup) and the top-level
  // grouping is a real category (status/priority) - "None" has no meaningful top-level
  // bucket to nest under, and "Assignee" is already grouped by this same field.
  const showAssigneeSubGroups = filterAssignee === 'all' && (sortBy === 'status' || sortBy === 'priority');

  const renderItemCard = (item: SocrataCase) => (
    <div
      key={item.caseId}
      className="group bg-card border border-border rounded-md p-2 hover:bg-accent hover:border-accent-foreground/10 transition-all"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-1.5 flex-1 min-w-0">
          <div className="flex-1 min-w-0">
            <div onClick={() => handleItemClick(item.url)} className="flex items-center gap-1 mb-1 cursor-pointer">
              <span title="CRM">
                <Briefcase size={10} className="text-muted-foreground/60 flex-shrink-0" />
              </span>
              <h4 className="font-medium text-xs truncate group-hover:text-primary transition-colors">{item.title}</h4>
              <ExternalLink size={9} className="text-muted-foreground/40 group-hover:text-primary/60 flex-shrink-0 transition-colors" />
            </div>

            <div className="flex items-center gap-1.5 mb-1">
              <span className="font-mono text-[10px] text-muted-foreground">{item.caseId}</span>
              {item.status && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-secondary text-secondary-foreground">
                  {item.status}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 text-xs">
              {item.priority && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${
                    item.priority === 'High'
                      ? 'bg-red-500/10 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                      : item.priority === 'Normal'
                      ? 'bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                      : 'bg-secondary text-secondary-foreground'
                  }`}
                >
                  {item.priority}
                </span>
              )}
            </div>

            <div className="mt-0.5 text-[9px] text-muted-foreground truncate">
              {item.assignee && <span>{item.assignee}</span>}
              {item.customer && <span> • {item.customer}</span>}
              {item.product && <span> • {item.product}</span>}
            </div>
          </div>
        </div>

        <IconButton
          label="Copy case information"
          onClick={(e) => {
            e.stopPropagation();
            copyToClipboard(item);
          }}
        >
          <Copy
            size={12}
            className={`${copiedId === item.caseId ? 'text-green-600' : 'text-muted-foreground hover:text-foreground'}`}
          />
        </IconButton>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (cases.length === 0) {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold mb-2">Cases</h2>
          <p className="text-sm text-muted-foreground">Cases from the Socrata case feed</p>
        </div>

        <Card className="text-center py-12 text-muted-foreground">
          <p className="text-lg mb-2">No cases tracked yet</p>
          <p className="text-sm">Enable the Socrata case feed in Settings to load your cases.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold mb-2">Cases</h2>
        <p className="text-sm text-muted-foreground">{openCount} open cases</p>
      </div>

      <div className="space-y-3">
        {availableAssignees.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Filter by assignee:</span>
            <SelectField
              aria-label="Filter by assignee"
              value={filterAssignee}
              onChange={(e) => setFilterAssignee(e.target.value)}
            >
              <option value="all">All Assignees ({cases.length})</option>
              {availableAssignees.map((assignee) => (
                <option key={assignee} value={assignee}>
                  {assignee}
                </option>
              ))}
            </SelectField>
          </div>
        )}

        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Created within:</span>
          <SelectField
            aria-label="Created within"
            value={dateRangeUnit}
            onChange={(e) => setDateRangeUnit(e.target.value as DateRangeUnit)}
          >
            <option value="all">All Time</option>
            <option value="day">Last N Days</option>
            <option value="week">Last N Weeks</option>
            <option value="month">Last N Months</option>
          </SelectField>
          {dateRangeUnit !== 'all' && (
            <TextField
              type="number"
              min="1"
              max="365"
              value={dateRangeValue}
              onChange={(e) => setDateRangeValue(Math.max(1, parseInt(e.target.value) || 1))}
              hostClassName="w-20"
              aria-label="Date range value"
            />
          )}
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Group by:</span>
            <SelectField
              aria-label="Group by"
              value={sortBy}
              onChange={(e) => handleSortChange(e.target.value as CaseSortBy)}
            >
              <option value="none">None</option>
              <option value="status">Status</option>
              <option value="priority">Priority</option>
              <option value="modifiedBy">Assignee</option>
            </SelectField>
          </div>
          <div className="text-sm text-muted-foreground">
            {items.length} {filterAssignee !== 'all' ? 'filtered' : 'total'}
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <Card className="text-center py-12 text-muted-foreground">
          <p className="text-lg mb-2">No items match your filters</p>
          <p className="text-sm">Try widening the date range or adjusting the assignee filter above.</p>
        </Card>
      ) : (
        <div className="space-y-4">
          {Object.entries(groupedItems).map(([groupName, groupItems]) => {
            const isExpanded = sortBy === 'none' || expandedGroups.has(groupName);

            return (
              <div key={groupName}>
                {sortBy !== 'none' && (
                  <Disclosure
                    open={isExpanded}
                    onToggle={() => toggleGroup(groupName)}
                    chevronStart
                    className="mb-2"
                    headerClassName="px-1"
                    header={
                      <>
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{groupName}</h3>
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-secondary text-secondary-foreground">
                          {groupItems.length}
                        </span>
                      </>
                    }
                  />
                )}

                {isExpanded &&
                  (showAssigneeSubGroups ? (
                    <div className="space-y-3">
                      {Object.entries(groupByAssignee(groupItems)).map(([assignee, assigneeItems]) => {
                        const subKey = `${groupName}::${assignee}`;
                        const subExpanded = expandedSubGroups.has(subKey);

                        return (
                          <div key={assignee} className="pl-4 border-l border-border">
                            <Disclosure
                              open={subExpanded}
                              onToggle={() => toggleSubGroup(subKey)}
                              chevronStart
                              className="mb-2"
                              headerClassName="px-1"
                              header={
                                <>
                                  <h4 className="text-[11px] font-medium text-muted-foreground">{assignee}</h4>
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-secondary text-secondary-foreground">
                                    {assigneeItems.length}
                                  </span>
                                </>
                              }
                            />

                            {subExpanded && <div className="grid grid-cols-3 gap-2">{assigneeItems.map(renderItemCard)}</div>}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">{groupItems.map(renderItemCard)}</div>
                  ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
