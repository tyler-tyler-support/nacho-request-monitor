import React, { useState, useEffect, useMemo } from 'react';
import { Clock, ExternalLink, Copy, Ticket, Briefcase } from 'lucide-react';
import type { CaseData, CaseSortBy } from '@shared/types/cases';
import type { ZendeskTicket } from '@shared/types/zendesk';
import type { SocrataCase } from '@shared/types/socrata';
import { Button } from './ui/Button';
import { IconButton } from './ui/IconButton';
import { TextField } from './ui/TextField';
import { SelectField } from './ui/SelectField';
import { Card } from './ui/Card';
import { Disclosure } from './ui/Disclosure';

// A CRM case, whether scraped from the Dynamics web UI or pulled from the Socrata SODA
// feed, is the same underlying record — `hasVisitTracking` distinguishes the two only for
// staleness purposes (only the web-scrape ever records a "last visited" timestamp).
type MergedCase = CaseData & { itemType: 'case'; hasVisitTracking: boolean };
type CombinedItem = MergedCase | (ZendeskTicket & { itemType: 'ticket' });

type DateRangeUnit = 'all' | 'day' | 'week' | 'month';

// Created-date timestamp per source, used by the date range filter
const getItemCreatedTimestamp = (item: CombinedItem): number | null => {
  if (item.itemType === 'case') {
    return item.createdOnTimestamp ?? null;
  }
  return item.requestedTimestamp ?? null;
};

const getHoursSinceVisit = (lastVisited: number | null | undefined): number | null => {
  if (!lastVisited) return null;
  return (Date.now() - lastVisited) / (60 * 60 * 1000);
};

// Staleness only applies to cases with visit-tracking (i.e. actually opened in the CRM web
// UI at some point) — a case that only ever came from the Socrata API pull has no "last
// visited" concept, so it's never flagged stale just for having no lastVisited timestamp.
const isItemStale = (item: CombinedItem, staleHours: number): boolean => {
  if (item.itemType !== 'case' || !item.hasVisitTracking) return false;
  if (!item.lastVisited) return true;
  const hours = getHoursSinceVisit(item.lastVisited);
  return hours !== null && hours > staleHours;
};

const formatStaleDuration = (hours: number): string => {
  if (hours < 1) return 'less than an hour ago';
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};

// assignedTo is the actual case owner - modifiedBy is just whoever (or whatever automation
// account, e.g. "CRM Admin") last touched the record, so it's the wrong field to group/filter by.
const getAssigneeKey = (item: CombinedItem): string => {
  return item.itemType === 'case' ? (item.assignedTo || 'Unknown') : (item.assignee || 'Unassigned');
};

const groupByAssignee = (items: CombinedItem[]): Record<string, CombinedItem[]> => {
  const groups: Record<string, CombinedItem[]> = {};
  items.forEach(item => {
    const key = getAssigneeKey(item);
    if (!groups[key]) {
      groups[key] = [];
    }
    groups[key].push(item);
  });
  return Object.fromEntries(Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)));
};

export const Cases: React.FC = () => {
  const [cases, setCases] = useState<CaseData[]>([]);
  const [tickets, setTickets] = useState<ZendeskTicket[]>([]);
  const [socrataCases, setSocrataCases] = useState<SocrataCase[]>([]);
  const [sortBy, setSortBy] = useState<CaseSortBy>('status');
  const [staleHours, setStaleHours] = useState(48);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showCases, setShowCases] = useState(true);
  const [showTickets, setShowTickets] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(['Open']));
  // Per-assignee subgroups default to closed (unlike the top-level "Open" group).
  const [expandedSubGroups, setExpandedSubGroups] = useState<Set<string>>(new Set());
  const [staleExpanded, setStaleExpanded] = useState(false);
  const [filterAssignee, setFilterAssignee] = useState<string>('all');
  const [dateRangeValue, setDateRangeValue] = useState(3);
  const [dateRangeUnit, setDateRangeUnit] = useState<DateRangeUnit>('all');

  const loadCases = async () => {
    const result = await chrome.storage.local.get(['dynamicsCaseList', 'zendeskTicketList', 'socrataCaseList', 'casesSortBy']);
    const syncResult = await chrome.storage.sync.get(['staleCasesHours']);

    setCases(result.dynamicsCaseList || []);
    setTickets(result.zendeskTicketList || []);
    setSocrataCases(result.socrataCaseList || []);
    setSortBy(result.casesSortBy || 'status');
    setStaleHours(syncResult.staleCasesHours !== undefined ? syncResult.staleCasesHours : 48);
    setLoading(false);
  };

  useEffect(() => {
    loadCases();

    // Listen for storage changes
    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes.dynamicsCaseList || changes.zendeskTicketList || changes.socrataCaseList || changes.casesSortBy) {
        loadCases();
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  // Normalize Zendesk status to match CRM categories
  const normalizeZendeskStatus = (status: string): string => {
    const normalized = status.toLowerCase();
    if (normalized === 'pending') return 'Need More Info';
    if (normalized === 'hold') return 'Ref to Dev';
    if (normalized === 'open') return 'Open';
    if (normalized === 'solved') return 'Closed';
    if (normalized === 'closed') return 'Closed';
    return status; // Return original if no mapping
  };

  // Status order for grouping
  const STATUS_ORDER = ['Open', 'Need More Info', 'Ref to Dev', 'Active', 'In Progress', 'Pending', 'Resolved'];

  const toggleGroup = (groupName: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupName)) {
        next.delete(groupName);
      } else {
        next.add(groupName);
      }
      return next;
    });
  };

  const toggleSubGroup = (key: string) => {
    setExpandedSubGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  // Merge the CRM web-scrape and the Socrata API pull into one deduped CRM case list —
  // both describe the same underlying Dynamics cases, just fetched two different ways.
  // The web-scrape wins on overlapping fields since it's a first-party view of the record
  // (and is the only source that tracks lastVisited); Socrata fills in cases the scrape
  // hasn't seen yet, plus fields (like customer) the scrape doesn't capture.
  const mergedCrmCases = useMemo((): MergedCase[] => {
    const map = new Map<string, MergedCase>();

    socrataCases.forEach(sc => {
      map.set(sc.caseId, {
        caseId: sc.caseId,
        title: sc.title,
        status: sc.status,
        priority: sc.priority,
        modifiedBy: sc.assignee,
        product: sc.product,
        customer: sc.customer,
        createdOn: sc.createdDate,
        createdOnTimestamp: sc.createdTimestamp,
        url: sc.url,
        lastScraped: sc.lastScraped,
        lastVisited: null,
        assignedTo: sc.assignee,
        itemType: 'case',
        hasVisitTracking: false,
      });
    });

    cases.forEach(c => {
      const existing = map.get(c.caseId);
      map.set(c.caseId, {
        ...c,
        customer: existing?.customer ?? null,
        itemType: 'case',
        hasVisitTracking: true,
      });
    });

    return Array.from(map.values());
  }, [cases, socrataCases]);

  // Get unique assignees from all sources
  const availableAssignees = useMemo(() => {
    const assignees = new Set<string>();

    mergedCrmCases.forEach(c => {
      // assignedTo is the actual case owner - modifiedBy is just whoever (or whatever
      // automation account, e.g. "CRM Admin") last touched the record.
      if (c.assignedTo) assignees.add(c.assignedTo);
    });

    tickets.forEach(t => {
      if (t.assignee) assignees.add(t.assignee);
    });

    return Array.from(assignees).sort();
  }, [mergedCrmCases, tickets]);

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

  // Combine CRM cases and Zendesk tickets into a unified list
  const combinedItems = useMemo((): CombinedItem[] => {
    const items: CombinedItem[] = [];

    if (showCases) {
      mergedCrmCases.forEach(c => {
        if (c.status && c.status.toLowerCase() !== 'closed') {
          if (filterAssignee !== 'all' && c.assignedTo !== filterAssignee) {
            return;
          }
          items.push(c);
        }
      });
    }

    if (showTickets) {
      tickets.forEach(t => {
        if (t.status && !['closed', 'solved'].includes(t.status.toLowerCase())) {
          if (filterAssignee !== 'all' && t.assignee !== filterAssignee) {
            return;
          }
          items.push({
            ...t,
            status: normalizeZendeskStatus(t.status),
            itemType: 'ticket',
          });
        }
      });
    }

    if (dateRangeMs === null) {
      return items;
    }

    const cutoff = Date.now() - dateRangeMs;
    return items.filter(item => {
      const createdTimestamp = getItemCreatedTimestamp(item);
      // Items with no created-date metadata are always kept rather than silently hidden
      return createdTimestamp === null || createdTimestamp >= cutoff;
    });
  }, [mergedCrmCases, tickets, showCases, showTickets, filterAssignee, dateRangeMs]);

  // Stale items — computed once and reused for both the count and the accordion detail list
  const staleItems = useMemo(() => {
    return combinedItems.filter(item => isItemStale(item, staleHours));
  }, [combinedItems, staleHours]);

  // Group items by selected criteria
  const groupedItems = useMemo(() => {
    if (sortBy === 'none') {
      return { 'All Items': combinedItems };
    }

    const groups: Record<string, CombinedItem[]> = {};

    if (sortBy === 'status') {
      // Group by status with custom ordering
      combinedItems.forEach(item => {
        const status = item.status || 'Unknown';
        if (!groups[status]) {
          groups[status] = [];
        }
        groups[status].push(item);
      });

      // Sort groups by STATUS_ORDER
      const sortedGroups: Record<string, CombinedItem[]> = {};
      STATUS_ORDER.forEach(status => {
        if (groups[status]) {
          sortedGroups[status] = groups[status];
        }
      });
      // Add any remaining groups not in STATUS_ORDER
      Object.keys(groups).forEach(status => {
        if (!STATUS_ORDER.includes(status)) {
          sortedGroups[status] = groups[status];
        }
      });
      return sortedGroups;
    } else if (sortBy === 'priority') {
      // Group by priority (cases only have this)
      combinedItems.forEach(item => {
        if (item.itemType === 'case') {
          const priority = item.priority || 'No Priority';
          if (!groups[priority]) {
            groups[priority] = [];
          }
          groups[priority].push(item);
        } else {
          if (!groups['Zendesk Tickets']) {
            groups['Zendesk Tickets'] = [];
          }
          groups['Zendesk Tickets'].push(item);
        }
      });
    } else if (sortBy === 'modifiedBy') {
      // Group by assignee (the "modifiedBy" sort key name is legacy/persisted in storage,
      // but it actually groups by assignedTo - see getAssigneeKey for why)
      combinedItems.forEach(item => {
        const key = getAssigneeKey(item);
        if (!groups[key]) {
          groups[key] = [];
        }
        groups[key].push(item);
      });
    }

    return groups;
  }, [combinedItems, sortBy]);

  const handleSortChange = async (newSort: CaseSortBy) => {
    setSortBy(newSort);
    await chrome.storage.local.set({ casesSortBy: newSort });
  };

  const handleStaleHoursChange = async (hours: number) => {
    setStaleHours(hours);
    await chrome.storage.sync.set({ staleCasesHours: hours });
  };

  const handleItemClick = (url: string) => {
    chrome.tabs.create({ url });
  };

  const copyToClipboard = async (item: CombinedItem) => {
    let copyText: string;
    let id: string;

    if (item.itemType === 'case') {
      copyText = `Case Title: ${item.title}\nCase ID: ${item.caseId}\nCase Link: ${item.url}`;
      id = item.caseId;
    } else {
      copyText = `Ticket Subject: ${item.subject}\nTicket ID: #${item.ticketId}\nTicket Link: ${item.url}`;
      id = item.ticketId;
    }

    try {
      await navigator.clipboard.writeText(copyText);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const getItemId = (item: CombinedItem) => {
    return item.itemType === 'case' ? item.caseId : item.ticketId;
  };

  const getItemTitle = (item: CombinedItem) => {
    return item.itemType === 'case' ? item.title : item.subject;
  };

  // Breaking each group down further by assignee only makes sense when "All Assignees" is
  // selected (a single-assignee filter would just produce one subgroup) and the top-level
  // grouping is a real category (status/priority) - "None" has no meaningful top-level
  // bucket to nest under, and "Assignee" is already grouped by this same field.
  const showAssigneeSubGroups = filterAssignee === 'all' && (sortBy === 'status' || sortBy === 'priority');

  const renderItemCard = (item: CombinedItem) => {
    const itemId = getItemId(item);
    const itemTitle = getItemTitle(item);
    const isCase = item.itemType === 'case';
    const isTicket = item.itemType === 'ticket';
    const caseData = isCase ? item : null;
    const ticketData = isTicket ? item : null;

    return (
      <div
        key={itemId}
        className="group bg-card border border-border rounded-md p-2 hover:bg-accent hover:border-accent-foreground/10 transition-all"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-1.5 flex-1 min-w-0">
            {/* Stale indicator */}
            {isItemStale(item, staleHours) && (
              <Clock size={10} className="text-muted-foreground/50 flex-shrink-0 mt-0.5" />
            )}

            <div className="flex-1 min-w-0">
              {/* Title with type icon and link icon */}
              <div
                onClick={() => handleItemClick(item.url)}
                className="flex items-center gap-1 mb-1 cursor-pointer"
              >
                <span title={isCase ? 'CRM' : 'Zendesk'}>
                  {isCase ? (
                    <Briefcase size={10} className="text-muted-foreground/60 flex-shrink-0" />
                  ) : (
                    <Ticket size={10} className="text-muted-foreground/60 flex-shrink-0" />
                  )}
                </span>
                <h4 className="font-medium text-xs truncate group-hover:text-primary transition-colors">
                  {itemTitle}
                </h4>
                <ExternalLink size={9} className="text-muted-foreground/40 group-hover:text-primary/60 flex-shrink-0 transition-colors" />
              </div>

              {/* ID and Status on same line */}
              <div className="flex items-center gap-1.5 mb-1">
                <span className="font-mono text-[10px] text-muted-foreground">
                  {isTicket ? `#${itemId}` : itemId}
                </span>
                {item.status && (
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-secondary text-secondary-foreground">
                    {item.status}
                  </span>
                )}
              </div>

              {/* Priority and metadata */}
              <div className="flex flex-wrap items-center gap-1 text-xs">
                {caseData?.priority && (
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${
                    caseData.priority === 'High'
                      ? 'bg-red-500/10 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                      : caseData.priority === 'Normal'
                      ? 'bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                      : 'bg-secondary text-secondary-foreground'
                  }`}>
                    {caseData.priority}
                  </span>
                )}
              </div>

              {/* Additional metadata */}
              <div className="mt-0.5 text-[9px] text-muted-foreground truncate">
                {caseData && (
                  <>
                    {caseData.assignedTo && <span>{caseData.assignedTo}</span>}
                    {caseData.customer && <span> • {caseData.customer}</span>}
                    {caseData.product && <span> • {caseData.product}</span>}
                  </>
                )}
                {ticketData && (
                  <>
                    {ticketData.assignee && <span>{ticketData.assignee}</span>}
                    {ticketData.requester && <span> • {ticketData.requester}</span>}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Copy button - always visible */}
          <IconButton
            label={`Copy ${isCase ? 'case' : 'ticket'} information`}
            onClick={(e) => {
              e.stopPropagation();
              copyToClipboard(item);
            }}
          >
            <Copy
              size={12}
              className={`${copiedId === itemId ? 'text-green-600' : 'text-muted-foreground hover:text-foreground'}`}
            />
          </IconButton>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (mergedCrmCases.length === 0 && tickets.length === 0) {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-2xl font-semibold mb-2">Cases & Tickets</h2>
          <p className="text-sm text-muted-foreground">Dynamics CRM cases and Zendesk tickets</p>
        </div>

        <Card className="text-center py-12 text-muted-foreground">
          <p className="text-lg mb-2">No cases or tickets tracked yet</p>
          <p className="text-sm">Visit CRM cases or Zendesk filters to start tracking.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold mb-2">Cases & Tickets</h2>
        <p className="text-sm text-muted-foreground">
          {mergedCrmCases.length} CRM cases • {tickets.length} Zendesk tickets
        </p>
      </div>

      {/* Stale Accordion */}
      {staleItems.length > 0 && (
        <Card noPadding className="overflow-hidden">
          <Disclosure
            open={staleExpanded}
            onToggle={() => setStaleExpanded(!staleExpanded)}
            headerClassName="px-4 py-3"
            header={
              <span className="flex items-center gap-3">
                <Clock size={16} className="text-muted-foreground flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">
                {staleItems.length} stale {staleItems.length === 1 ? 'item' : 'items'}
                <span className="text-muted-foreground font-normal ml-1">
                  — not visited in {staleHours}+ hours
                </span>
              </p>
            </div>
              </span>
            }
          />

          {staleExpanded && (
            <div className="border-t border-border divide-y divide-border">
              {staleItems.map(item => {
                const itemId = getItemId(item);
                const hours = item.itemType === 'case' ? getHoursSinceVisit(item.lastVisited) : null;

                return (
                  <div key={itemId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <Button
                      variant="ghost"
                      onClick={() => handleItemClick(item.url)}
                      className="group flex items-center gap-2 text-left flex-1 min-w-0"
                    >
                      <Briefcase size={12} className="text-muted-foreground/60 flex-shrink-0" />
                      <span className="text-sm truncate group-hover:text-primary transition-colors">
                        {getItemTitle(item)}
                      </span>
                      <ExternalLink size={10} className="text-muted-foreground/40 group-hover:text-primary/60 flex-shrink-0 transition-colors" />
                    </Button>
                    <span className="text-xs text-muted-foreground flex-shrink-0">
                      {hours === null ? 'Never visited' : formatStaleDuration(hours)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Controls */}
      <div className="space-y-3">
        {/* Filter buttons */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Show:</span>
          <Button
            size="sm"
            variant={showCases ? 'default' : 'outline'}
            onClick={() => setShowCases(!showCases)}
          >
            CRM ({mergedCrmCases.filter(c => c.status?.toLowerCase() !== 'closed').length})
          </Button>
          <Button
            size="sm"
            variant={showTickets ? 'default' : 'outline'}
            onClick={() => setShowTickets(!showTickets)}
          >
            Zendesk ({tickets.filter(t => !['closed', 'solved'].includes(t.status?.toLowerCase() || '')).length})
          </Button>
        </div>

        {/* Assignee filter */}
        {availableAssignees.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Filter by assignee:</span>
            <SelectField
              aria-label="Filter by assignee"
              value={filterAssignee}
              onChange={(e) => setFilterAssignee(e.target.value)}
            >
              <option value="all">All Assignees ({mergedCrmCases.length + tickets.length})</option>
              {availableAssignees.map(assignee => (
                <option key={assignee} value={assignee}>
                  {assignee}
                </option>
              ))}
            </SelectField>
          </div>
        )}

        {/* Date range filter */}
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

        {/* Group by and count */}
        <div className="flex items-center justify-between">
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
              {combinedItems.length} {filterAssignee !== 'all' ? 'filtered' : 'total'}
            </div>
          </div>

          {/* Stale threshold - always visible */}
          <div className="flex items-center gap-2">
            <label htmlFor="stale-hours-control" className="text-xs text-muted-foreground">Stale after:</label>
            <TextField
              id="stale-hours-control"
              type="number"
              min="1"
              max="720"
              value={staleHours}
              onChange={(e) => handleStaleHoursChange(Number(e.target.value))}
              hostClassName="w-20"
            />
            <span className="text-xs text-muted-foreground">hrs</span>
          </div>
        </div>
      </div>

      {/* Items List */}
      {combinedItems.length === 0 ? (
        <Card className="text-center py-12 text-muted-foreground">
          <p className="text-lg mb-2">No items match your filters</p>
          <p className="text-sm">Try widening the date range or adjusting the source/assignee filters above.</p>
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
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {groupName}
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-secondary text-secondary-foreground">
                  {groupItems.length}
                </span>
                  </>
                }
              />
            )}

            {isExpanded && (
              showAssigneeSubGroups ? (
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
                              <h4 className="text-[11px] font-medium text-muted-foreground">
                            {assignee}
                          </h4>
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-secondary text-secondary-foreground">
                            {assigneeItems.length}
                          </span>
                            </>
                          }
                        />

                        {subExpanded && (
                          <div className="grid grid-cols-3 gap-2">
                            {assigneeItems.map(renderItemCard)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {groupItems.map(renderItemCard)}
                </div>
              )
            )}
          </div>
          );
        })}
      </div>
      )}
    </div>
  );
};
