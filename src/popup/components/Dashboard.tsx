import React, { useMemo, useState, useEffect } from 'react';
import type { SocrataCase } from '@shared/types/socrata';
import type { CaseData } from '@shared/types/cases';
import type { ZendeskTicket } from '@shared/types/zendesk';
import { buildDashboardCases, isClosedStatus, type DashboardSource } from '@shared/utils/dashboardCases';
import { Card } from './ui/Card';
import { TextField } from './ui/TextField';
import { SelectField } from './ui/SelectField';
import { Button } from './ui/Button';
import {
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Area,
  AreaChart,
  Pie,
  PieChart,
  Cell,
  Label,
} from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
} from "./ui/chart";

type TimeUnit = 'day' | 'week' | 'month';

interface DynamicsOpenCaseCounts {
  counts: Record<string, number>;
  updatedAt: number;
}

// Matches an assignee's first name against the short names scraped from the CRM
// dashboard (e.g. "Brooke Kanonik" -> "Brooke", "AJ Seydel" -> "AJ")
const matchCrmOpenCount = (
  assignee: string,
  crmCounts: Record<string, number> | null
): number | null => {
  if (!crmCounts) return null;
  const firstToken = assignee.trim().split(/\s+/)[0]?.toLowerCase();
  if (!firstToken) return null;

  for (const [shortName, count] of Object.entries(crmCounts)) {
    if (shortName.toLowerCase() === firstToken) {
      return count;
    }
  }
  return null;
};

export const Dashboard: React.FC = () => {
  const [socrataCases, setSocrataCases] = useState<SocrataCase[]>([]);
  const [dynamicsCases, setDynamicsCases] = useState<CaseData[]>([]);
  const [zendeskTickets, setZendeskTickets] = useState<ZendeskTicket[]>([]);
  const [shownSources, setShownSources] = useState<Record<DashboardSource, boolean>>({ crm: true, zendesk: true });
  const [timeValue, setTimeValue] = useState(3);
  const [timeUnit, setTimeUnit] = useState<TimeUnit>('month');
  const [dynamicsOpenCaseCounts, setDynamicsOpenCaseCounts] = useState<DynamicsOpenCaseCounts | null>(null);

  // Load case data from every source: the Socrata feed, CRM pages scraped by the content script, Zendesk views
  useEffect(() => {
    const loadCaseData = async () => {
      const result = await chrome.storage.local.get(['socrataCaseList', 'dynamicsCaseList', 'zendeskTicketList']);
      setSocrataCases(result.socrataCaseList || []);
      setDynamicsCases(result.dynamicsCaseList || []);
      setZendeskTickets(result.zendeskTicketList || []);
    };

    loadCaseData();

    // Listen for storage changes
    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes.socrataCaseList || changes.dynamicsCaseList || changes.zendeskTicketList) {
        loadCaseData();
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  // Load live per-agent open counts scraped from the CRM "D&I Team Unassigned & Open
  // Cases" dashboard — more reliable than the Socrata feed, which requires a separate
  // login and can silently go stale.
  useEffect(() => {
    const loadDynamicsOpenCaseCounts = async () => {
      const result = await chrome.storage.local.get(['dynamicsOpenCaseCounts']);
      setDynamicsOpenCaseCounts(result.dynamicsOpenCaseCounts || null);
    };

    loadDynamicsOpenCaseCounts();

    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes.dynamicsOpenCaseCounts) {
        loadDynamicsOpenCaseCounts();
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  // Calculate time range based on selector
  const timeRangeMs = useMemo(() => {
    const msPerDay = 24 * 60 * 60 * 1000;
    switch (timeUnit) {
      case 'day':
        return timeValue * msPerDay;
      case 'week':
        return timeValue * 7 * msPerDay;
      case 'month':
        return timeValue * 30 * msPerDay;
      default:
        return 90 * msPerDay; // 3 months default
    }
  }, [timeValue, timeUnit]);

  // Cases and tickets from every source within the selected date range
  const rangeCases = useMemo(() => {
    const startDate = Date.now() - timeRangeMs;
    return buildDashboardCases({ socrata: socrataCases, dynamics: dynamicsCases, zendesk: zendeskTickets }).filter(
      (c) => c.createdTimestamp && c.createdTimestamp >= startDate,
    );
  }, [socrataCases, dynamicsCases, zendeskTickets, timeRangeMs]);

  const openBySource = useMemo(
    () => ({
      crm: rangeCases.filter((c) => c.source === 'crm' && !isClosedStatus(c.source, c.status)).length,
      zendesk: rangeCases.filter((c) => c.source === 'zendesk' && !isClosedStatus(c.source, c.status)).length,
    }),
    [rangeCases],
  );

  // The same, limited to the sources switched on with the chips — drives all metrics/charts below
  const filteredCases = useMemo(() => rangeCases.filter((c) => shownSources[c.source]), [rangeCases, shownSources]);

  // Cases by date with open/closed status and assignee breakdown
  const casesByDate = useMemo(() => {
    const allCases = filteredCases.map((c) => ({
      date: c.createdTimestamp,
      isClosed: isClosedStatus(c.source, c.status),
      assignee: c.assignee || 'Unassigned',
    }));

    // Group by day
    const dayGroups: Record<string, { open: number; closed: number; assigneeBreakdown: Record<string, number> }> = {};

    allCases.forEach((c) => {
      const date = new Date(c.date);
      const dateKey = date.toISOString().split('T')[0]; // YYYY-MM-DD

      if (!dayGroups[dateKey]) {
        dayGroups[dateKey] = { open: 0, closed: 0, assigneeBreakdown: {} };
      }

      if (c.isClosed) {
        dayGroups[dateKey].closed += 1;
      } else {
        dayGroups[dateKey].open += 1;
        // Track assignee breakdown for open cases only
        dayGroups[dateKey].assigneeBreakdown[c.assignee] =
          (dayGroups[dateKey].assigneeBreakdown[c.assignee] || 0) + 1;
      }
    });

    // Convert to array and sort by date
    return Object.entries(dayGroups)
      .map(([dateStr, data]) => ({
        date: dateStr,
        open: data.open,
        closed: data.closed,
        assigneeBreakdown: data.assigneeBreakdown,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredCases]);

  const totalOpenCases = filteredCases.filter(c => !isClosedStatus(c.source, c.status)).length;

  // Most recent case creation timestamp within the selected range
  const lastDataReceived = useMemo(() => {
    const allTimestamps = filteredCases.map(c => c.createdTimestamp || 0).filter(t => t > 0);
    if (allTimestamps.length === 0) return null;
    return Math.max(...allTimestamps);
  }, [filteredCases]);

  // Open cases by assignee with color coding
  const openCasesByAssignee = useMemo(() => {
    const crmCounts: Record<string, number> = {};
    const zendeskCounts: Record<string, number> = {};

    filteredCases.forEach(c => {
      if (!isClosedStatus(c.source, c.status)) {
        const assignee = c.assignee || 'Unassigned';
        const bucket = c.source === 'crm' ? crmCounts : zendeskCounts;
        bucket[assignee] = (bucket[assignee] || 0) + 1;
      }
    });

    const assignees = Array.from(new Set([...Object.keys(crmCounts), ...Object.keys(zendeskCounts)]));

    const filtered = assignees
      .map((assignee) => {
        // The live per-agent count scraped from the CRM dashboard replaces only the CRM part of the total
        const live = shownSources.crm ? matchCrmOpenCount(assignee, dynamicsOpenCaseCounts?.counts ?? null) : null;
        const crmPart = live !== null ? live : crmCounts[assignee] || 0;
        return {
          assignee,
          count: crmPart + (zendeskCounts[assignee] || 0),
          isLive: live !== null,
        };
      })
      .filter(({ assignee }) => !['Kira', 'Liz'].some(name => assignee.includes(name)))
      .sort((a, b) => b.count - a.count);

    // Calculate color based on relative position
    const maxCount = filtered[0]?.count || 1;
    const minCount = filtered[filtered.length - 1]?.count || 0;
    const range = maxCount - minCount || 1;

    return filtered.map(item => {
      // Normalize to 0-1 range (1 = highest, 0 = lowest)
      const normalized = (item.count - minCount) / range;
      // Interpolate from green (120) to red (0) in HSL
      const hue = Math.round((1 - normalized) * 120); // 120 = green, 0 = red
      const color = `hsl(${hue} 70% 50%)`;
      const bgColor = `hsl(${hue} 70% 95%)`;

      return { ...item, color, bgColor };
    });
  }, [filteredCases, dynamicsOpenCaseCounts, shownSources.crm]);

  // Calculate totals for the time range
  const rangeOpen = casesByDate.reduce((sum, d) => sum + d.open, 0);
  const rangeClosed = casesByDate.reduce((sum, d) => sum + d.closed, 0);

  const chartConfig = {
    open: {
      label: "Open",
      color: "hsl(220 70% 50%)",
    },
    closed: {
      label: "Closed",
      color: "hsl(200 70% 50%)",
    },
  } satisfies ChartConfig;

  const CHART_COLORS = [
    "hsl(220 70% 50%)",
    "hsl(200 70% 50%)",
    "hsl(240 70% 60%)",
    "hsl(260 70% 60%)",
    "hsl(280 70% 60%)",
  ];

  // Helper to sanitize names for CSS variables
  const sanitizeForCss = (name: string) => {
    return name.toLowerCase().replace(/[^a-z0-9]/g, '-');
  };

  // Status distribution data
  const statusData = useMemo(() => {
    const statusCounts: Record<string, number> = {};

    filteredCases.forEach(c => {
      const status = c.status || 'Unknown';
      statusCounts[status] = (statusCounts[status] || 0) + 1;
    });

    return Object.entries(statusCounts)
      .map(([status, count]) => ({
        status,
        count,
        sanitizedStatus: sanitizeForCss(status)
      }))
      .sort((a, b) => b.count - a.count);
  }, [filteredCases]);

  const statusChartConfig = useMemo(() => {
    const config: ChartConfig = {};
    statusData.forEach((item, index) => {
      config[item.sanitizedStatus] = {
        label: item.status,
        color: CHART_COLORS[index % CHART_COLORS.length],
      };
    });
    return config;
  }, [statusData]);

  // Case status breakdown
  const caseStatusData = useMemo(() => {
    const openCount = filteredCases.filter(c => !isClosedStatus(c.source, c.status)).length;
    const closedCount = filteredCases.filter(c => isClosedStatus(c.source, c.status)).length;

    return [
      {
        source: 'Open Cases',
        count: openCount,
        sanitizedSource: 'open-cases'
      },
      {
        source: 'Closed Cases',
        count: closedCount,
        sanitizedSource: 'closed-cases'
      }
    ].filter(item => item.count > 0);
  }, [filteredCases]);

  const caseStatusChartConfig = useMemo(() => {
    const config: ChartConfig = {};
    caseStatusData.forEach((item, index) => {
      config[item.sanitizedSource] = {
        label: item.source,
        color: CHART_COLORS[index % CHART_COLORS.length],
      };
    });
    return config;
  }, [caseStatusData]);

  return (
    <div className="space-y-6">
      {/* Date Range - drives every metric and chart below */}
      <Card padding="sm">
        <div className="flex items-start justify-between">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Date Range</h2>
          <p className="text-sm text-muted-foreground">
            Showing data for the last {timeValue} {timeUnit}
            {timeValue > 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <TextField
            type="number"
            min="1"
            max="12"
            value={timeValue}
            onChange={(e) => setTimeValue(Math.max(1, parseInt(e.target.value) || 1))}
            hostClassName="w-20"
            aria-label="Date range value"
          />
          <SelectField
            value={timeUnit}
            onChange={(e) => setTimeUnit(e.target.value as TimeUnit)}
            aria-label="Date range unit"
          >
            <option value="day">Day{timeValue > 1 ? 's' : ''}</option>
            <option value="week">Week{timeValue > 1 ? 's' : ''}</option>
            <option value="month">Month{timeValue > 1 ? 's' : ''}</option>
          </SelectField>
        </div>
        </div>
        <div className="flex items-center gap-2 mt-3">
          <span className="text-sm text-muted-foreground">Show:</span>
          <Button
            size="sm"
            variant={shownSources.crm ? 'default' : 'outline'}
            onClick={() => setShownSources((prev) => ({ ...prev, crm: !prev.crm }))}
          >
            CRM ({openBySource.crm})
          </Button>
          <Button
            size="sm"
            variant={shownSources.zendesk ? 'default' : 'outline'}
            onClick={() => setShownSources((prev) => ({ ...prev, zendesk: !prev.zendesk }))}
          >
            Zendesk ({openBySource.zendesk})
          </Button>
        </div>
      </Card>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card padding="md">
          <div className="text-sm text-muted-foreground">Open Cases</div>
          <div className="text-2xl font-bold text-blue-600">{totalOpenCases}</div>
        </Card>

        {lastDataReceived && (
          <Card padding="md">
            <div className="text-sm text-muted-foreground">Most Recent Case</div>
            <div className="text-xl font-bold">
              {new Date(lastDataReceived).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
              })}
            </div>
            <div className="text-xs text-muted-foreground">
              {new Date(lastDataReceived).toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit'
              })}
            </div>
          </Card>
        )}
      </div>

      {/* Cases Section */}
      {filteredCases.length > 0 && (
        <>
          <div className="border-t pt-6">
            <h3 className="text-lg font-semibold mb-1">Case Management</h3>
            {dynamicsOpenCaseCounts && (
              <p className="text-xs text-muted-foreground mb-4">
                Counts marked <span className="font-medium text-foreground">CRM</span> are live from the D&I dashboard, last synced{' '}
                {new Date(dynamicsOpenCaseCounts.updatedAt).toLocaleString()}
              </p>
            )}
          </div>

          {/* Open Cases by Assignee Cards */}
          {openCasesByAssignee.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {openCasesByAssignee.map(({ assignee, count, color, bgColor, isLive }) => (
                <Card key={assignee} padding="sm"
                  style={{ backgroundColor: bgColor }}>
                  <div className="text-xs text-muted-foreground truncate flex items-center gap-1" title={assignee}>
                    <span className="truncate">{assignee}</span>
                    {isLive && (
                      <span
                        className="flex-shrink-0 text-[9px] font-semibold px-1 py-0.5 rounded bg-green-500/15 text-green-700"
                        title="Live count from the CRM open-cases dashboard"
                      >
                        CRM
                      </span>
                    )}
                  </div>
                  <div className="text-xl font-bold" style={{ color }}>{count}</div>
                  <div className="text-xs text-muted-foreground">open</div>
                </Card>
              ))}
            </div>
          )}

          {/* Cases Over Time - Interactive Chart */}
          {casesByDate.length > 0 && (
            <Card padding="md">
              <div className="flex flex-col space-y-4">
                <h3 className="text-lg font-semibold">Cases - Interactive</h3>

                {/* Stats Cards */}
                <div className="flex gap-4">
                  <Card padding="sm" className="flex-1 bg-muted/30">
                    <div className="text-sm text-muted-foreground">Open</div>
                    <div className="text-3xl font-bold">{rangeOpen.toLocaleString()}</div>
                  </Card>
                  <Card padding="sm" className="flex-1 bg-muted/30">
                    <div className="text-sm text-muted-foreground">Closed</div>
                    <div className="text-3xl font-bold">{rangeClosed.toLocaleString()}</div>
                  </Card>
                </div>

                {/* Chart */}
                <ChartContainer config={chartConfig} className="min-h-[300px]">
                  <BarChart accessibilityLayer data={casesByDate}>
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      tickMargin={10}
                      axisLine={false}
                      tickFormatter={(value) => {
                        const date = new Date(value);
                        return new Intl.DateTimeFormat('en-US', {
                          month: 'short',
                          day: 'numeric',
                        }).format(date);
                      }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={40}
                    />
                    <ChartTooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;

                        const data = payload[0].payload;
                        const assigneeBreakdown = data.assigneeBreakdown || {};
                        const assigneeEntries = Object.entries(assigneeBreakdown)
                          .sort(([, a], [, b]) => (b as number) - (a as number));

                        return (
                          <div className="rounded-lg border border-border/50 bg-background px-3 py-2 text-xs shadow-xl">
                            <div className="font-medium mb-2">{data.date}</div>
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-2 rounded-sm" style={{ backgroundColor: 'hsl(220 70% 50%)' }} />
                                <span className="text-muted-foreground">Open:</span>
                                <span className="font-medium ml-auto">{data.open}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-2 rounded-sm" style={{ backgroundColor: 'hsl(200 70% 50%)' }} />
                                <span className="text-muted-foreground">Closed:</span>
                                <span className="font-medium ml-auto">{data.closed}</span>
                              </div>
                              {assigneeEntries.length > 0 && (
                                <>
                                  <div className="border-t border-border/50 my-2 pt-2">
                                    <div className="text-muted-foreground mb-1">Open by Assignee:</div>
                                  </div>
                                  {assigneeEntries.map(([assignee, count]) => (
                                    <div key={assignee} className="flex items-center gap-2 pl-2">
                                      <span className="text-muted-foreground">{assignee}:</span>
                                      <span className="font-medium ml-auto">{count as number}</span>
                                    </div>
                                  ))}
                                </>
                              )}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar dataKey="open" fill="var(--color-open)" radius={4} />
                    <Bar dataKey="closed" fill="var(--color-closed)" radius={4} />
                  </BarChart>
                </ChartContainer>
              </div>
            </Card>
          )}

          {/* Additional Charts Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Status Distribution Donut Chart */}
            {statusData.length > 0 && (
              <Card padding="md">
                <h3 className="text-lg font-semibold mb-4">Status Distribution</h3>
                <ChartContainer config={statusChartConfig} className="min-h-[300px]">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="count"
                      nameKey="sanitizedStatus"
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                    >
                      {statusData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={`var(--color-${entry.sanitizedStatus})`}
                        />
                      ))}
                      <Label
                        content={({ viewBox }) => {
                          if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                            const total = statusData.reduce((sum, d) => sum + d.count, 0);
                            return (
                              <text
                                x={viewBox.cx}
                                y={viewBox.cy}
                                textAnchor="middle"
                                dominantBaseline="middle"
                              >
                                <tspan
                                  x={viewBox.cx}
                                  y={viewBox.cy}
                                  className="fill-foreground text-3xl font-bold"
                                >
                                  {total.toLocaleString()}
                                </tspan>
                                <tspan
                                  x={viewBox.cx}
                                  y={(viewBox.cy || 0) + 24}
                                  className="fill-muted-foreground"
                                >
                                  Total Cases
                                </tspan>
                              </text>
                            );
                          }
                          return null;
                        }}
                      />
                    </Pie>
                    <ChartTooltip content={<ChartTooltipContent nameKey="sanitizedStatus" />} />
                    <ChartLegend content={<ChartLegendContent nameKey="sanitizedStatus" />} />
                  </PieChart>
                </ChartContainer>
              </Card>
            )}

            {/* Case Status Bar Chart */}
            {caseStatusData.length > 0 && (
              <Card padding="md">
                <h3 className="text-lg font-semibold mb-4">Open vs Closed Cases</h3>
                <ChartContainer config={caseStatusChartConfig} className="min-h-[300px]">
                  <BarChart accessibilityLayer data={caseStatusData} layout="vertical">
                    <CartesianGrid horizontal={false} />
                    <YAxis
                      dataKey="source"
                      type="category"
                      tickLine={false}
                      tickMargin={10}
                      axisLine={false}
                      width={120}
                    />
                    <XAxis
                      type="number"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                    />
                    <ChartTooltip content={<ChartTooltipContent nameKey="sanitizedSource" />} />
                    <ChartLegend content={<ChartLegendContent nameKey="sanitizedSource" />} />
                    <Bar dataKey="count" radius={4}>
                      {caseStatusData.map((entry) => (
                        <Cell
                          key={entry.sanitizedSource}
                          fill={`var(--color-${entry.sanitizedSource})`}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ChartContainer>
              </Card>
            )}

            {/* Case Trend Area Chart */}
            {casesByDate.length > 0 && (
              <Card padding="md" className="md:col-span-2">
                <h3 className="text-lg font-semibold mb-4">Case Trend Over Time</h3>
                <ChartContainer config={chartConfig} className="min-h-[300px]">
                  <AreaChart accessibilityLayer data={casesByDate}>
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      tickMargin={10}
                      axisLine={false}
                      tickFormatter={(value) => {
                        const date = new Date(value);
                        return new Intl.DateTimeFormat('en-US', {
                          month: 'short',
                          day: 'numeric',
                        }).format(date);
                      }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={40}
                    />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <defs>
                      <linearGradient id="fillOpen" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-open)" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="var(--color-open)" stopOpacity={0.1} />
                      </linearGradient>
                      <linearGradient id="fillClosed" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-closed)" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="var(--color-closed)" stopOpacity={0.1} />
                      </linearGradient>
                    </defs>
                    <Area
                      type="monotone"
                      dataKey="open"
                      stroke="var(--color-open)"
                      fill="url(#fillOpen)"
                      fillOpacity={0.4}
                      stackId="1"
                    />
                    <Area
                      type="monotone"
                      dataKey="closed"
                      stroke="var(--color-closed)"
                      fill="url(#fillClosed)"
                      fillOpacity={0.4}
                      stackId="1"
                    />
                  </AreaChart>
                </ChartContainer>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
};
