import React, { useEffect, useState } from 'react';
import type { LogEntry } from '@shared/types';

interface EndpointStats {
  avg: number;
  count: number;
}

interface GraphData {
  endpoint: string;
  current: number;
  average: number;
  averageCount: number;
  deviation: number;
  isSignificant: boolean;
}

interface RequestDurationGraphProps {
  currentDomain: string | null;
  logs: LogEntry[];
}

export const RequestDurationGraph: React.FC<RequestDurationGraphProps> = ({
  currentDomain,
  logs,
}) => {
  const [graphData, setGraphData] = useState<GraphData[]>([]);
  const [maxValue, setMaxValue] = useState<number>(0);

  useEffect(() => {
    if (!currentDomain) return;

    const calculateGraph = async () => {
      // Calculate current domain stats
      const currentDomainStats: Record<string, EndpointStats> = {};

      for (const log of logs) {
        if (log.duration === null) continue;

        const endpoint = new URL(log.url).pathname;
        if (!currentDomainStats[endpoint]) {
          currentDomainStats[endpoint] = { avg: 0, count: 0 };
        }

        const stats = currentDomainStats[endpoint];
        stats.avg = (stats.avg * stats.count + log.duration) / (stats.count + 1);
        stats.count += 1;
      }

      // Get all domain stats from storage
      const allStorage = await chrome.storage.local.get(null);
      const allDomainStats: Record<string, Record<string, EndpointStats>> = {};

      for (const [key, value] of Object.entries(allStorage)) {
        if (key.startsWith('logs:')) {
          const domain = key.replace('logs:', '');
          const domainLogs = value as LogEntry[];
          const domainStats: Record<string, EndpointStats> = {};

          for (const log of domainLogs) {
            if (log.duration === null) continue;

            const endpoint = new URL(log.url).pathname;
            if (!domainStats[endpoint]) {
              domainStats[endpoint] = { avg: 0, count: 0 };
            }

            const stats = domainStats[endpoint];
            stats.avg = (stats.avg * stats.count + log.duration) / (stats.count + 1);
            stats.count += 1;
          }

          if (Object.keys(domainStats).length > 0) {
            allDomainStats[domain] = domainStats;
          }
        }
      }

      // Calculate average across all domains for each endpoint
      const endpointAverages: Record<
        string,
        { sum: number; count: number; totalRequests: number; avg: number }
      > = {};

      for (const stats of Object.values(allDomainStats)) {
        for (const [endpoint, data] of Object.entries(stats)) {
          if (!endpointAverages[endpoint]) {
            endpointAverages[endpoint] = { sum: 0, count: 0, totalRequests: 0, avg: 0 };
          }
          endpointAverages[endpoint].sum += data.avg;
          endpointAverages[endpoint].count += 1;
          endpointAverages[endpoint].totalRequests += data.count;
        }
      }

      // Calculate final averages
      for (const endpoint of Object.keys(endpointAverages)) {
        endpointAverages[endpoint].avg =
          endpointAverages[endpoint].sum / endpointAverages[endpoint].count;
      }

      // Build graph data - only endpoints in multiple domains
      const data: GraphData[] = [];
      for (const [endpoint, currentData] of Object.entries(currentDomainStats)) {
        const avgData = endpointAverages[endpoint];
        // Only include if endpoint exists in at least 2 domains
        if (avgData && avgData.count >= 2) {
          const deviation = ((currentData.avg - avgData.avg) / avgData.avg) * 100;
          data.push({
            endpoint,
            current: currentData.avg,
            average: avgData.avg,
            averageCount: avgData.totalRequests,
            deviation,
            isSignificant: deviation >= 20, // Only mark if SLOWER by 20%+
          });
        }
      }

      // Separate significant and normal
      const significant = data.filter((d) => d.isSignificant);
      const normal = data.filter((d) => !d.isSignificant);

      // Sort significant by deviation (largest first)
      significant.sort((a, b) => b.deviation - a.deviation);

      // Sort normal by current duration (descending)
      normal.sort((a, b) => b.current - a.current);

      // Combine: significant first, then normal
      const sorted = [...significant, ...normal];

      setGraphData(sorted);

      // Find max value for scaling
      if (sorted.length > 0) {
        setMaxValue(Math.max(...sorted.map((d) => Math.max(d.current, d.average))));
      }
    };

    calculateGraph();
  }, [currentDomain, logs]);

  if (graphData.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        No duration data available for comparison.
      </div>
    );
  }

  const significantCount = graphData.filter((d) => d.isSignificant).length;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="border-b pb-4">
        <h3 className="text-lg font-semibold">Average Request Duration by Endpoint</h3>
        <p className="text-sm text-muted-foreground">
          Comparing <span className="font-mono font-medium text-foreground">{currentDomain}</span>{' '}
          against all domains
        </p>
        <div className="flex gap-4 mt-2">
          <div className="flex items-center gap-2 text-xs">
            <div className="w-3 h-3 rounded-full bg-red-500"></div>
            <span>Current domain</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <div className="w-3 h-3 rounded-full bg-blue-500"></div>
            <span>All domains average</span>
          </div>
        </div>
      </div>

      {/* Graph Content */}
      <div className="space-y-2">
        {graphData.map((data, index) => {
          const showSeparator =
            significantCount > 0 && index === significantCount;

          return (
            <React.Fragment key={data.endpoint}>
              {showSeparator && (
                <div className="py-3 border-t border-b my-4">
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Normal Performance
                  </span>
                </div>
              )}

              <div
                className={`py-2 px-3 rounded-md ${
                  data.isSignificant ? 'bg-red-50 dark:bg-red-950/20' : 'bg-muted/30'
                }`}
              >
                {/* Endpoint name with badge */}
                <div className="flex items-center gap-2 mb-2">
                  {data.isSignificant && (
                    <span className="px-2 py-0.5 text-xs font-medium bg-red-500 text-white rounded">
                      +{Math.round(data.deviation)}%
                    </span>
                  )}
                  <span
                    className="text-sm font-mono text-foreground truncate"
                    title={data.endpoint}
                  >
                    {data.endpoint}
                  </span>
                </div>

                {/* Bars */}
                <div className="space-y-1">
                  {/* Current domain bar */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-muted rounded-sm h-6 relative overflow-hidden">
                      <div
                        className={`h-full ${
                          data.current > data.average
                            ? 'bg-red-500'
                            : data.current > data.average * 0.8
                            ? 'bg-yellow-500'
                            : 'bg-green-500'
                        } transition-all`}
                        style={{ width: `${(data.current / maxValue) * 100}%` }}
                      ></div>
                    </div>
                    <span className="text-xs font-mono w-16 text-right">
                      {data.current >= 1000 ? `${Math.ceil(data.current / 1000)}s` : `${Math.ceil(data.current)}ms`}
                    </span>
                  </div>

                  {/* Average bar */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-muted rounded-sm h-6 relative overflow-hidden">
                      <div
                        className="h-full bg-blue-500 transition-all"
                        style={{ width: `${(data.average / maxValue) * 100}%` }}
                      ></div>
                    </div>
                    <span className="text-xs font-mono w-16 text-right">
                      {data.average >= 1000 ? `${Math.ceil(data.average / 1000)}s` : `${Math.ceil(data.average)}ms`}
                    </span>
                  </div>
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
