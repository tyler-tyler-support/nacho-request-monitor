import { useEffect, useState } from 'react';
import type { LogEntry } from '@shared/types';

interface LogStats {
  total: number;
  byStatus: {
    '2xx': number;
    '3xx': number;
    '4xx': number;
    '5xx': number;
  };
  avgDuration: number;
}

export function useAllLogs() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [stats, setStats] = useState<LogStats>({
    total: 0,
    byStatus: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 },
    avgDuration: 0,
  });

  useEffect(() => {
    loadAllLogs();

    // Listen for storage changes
    const handleStorageChange = () => {
      loadAllLogs();
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  async function loadAllLogs() {
    // Get all storage keys
    const allData = await chrome.storage.local.get(null);

    // Filter for log keys and combine all logs
    const allLogs: LogEntry[] = [];
    for (const [key, value] of Object.entries(allData)) {
      if (key.startsWith('logs:') && Array.isArray(value)) {
        allLogs.push(...value);
      }
    }

    // Calculate stats
    const statusCounts = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
    let totalDuration = 0;
    let durationCount = 0;

    allLogs.forEach((log) => {
      const statusRange = `${Math.floor(log.status / 100)}xx` as keyof typeof statusCounts;
      if (statusCounts[statusRange] !== undefined) {
        statusCounts[statusRange]++;
      }

      if (log.duration) {
        totalDuration += log.duration;
        durationCount++;
      }
    });

    setLogs(allLogs);
    setStats({
      total: allLogs.length,
      byStatus: statusCounts,
      avgDuration: durationCount > 0 ? Math.round(totalDuration / durationCount) : 0,
    });
  }

  return { logs, stats };
}
