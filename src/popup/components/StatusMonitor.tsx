import React, { useState, useEffect } from 'react';

type SystemStatus = 'operational' | 'degraded' | 'outage' | 'unknown' | 'loading';

interface StatusInfo {
  status: SystemStatus;
  text: string;
}

interface StatusMonitorProps {
  compact?: boolean;
}

export const StatusMonitor: React.FC<StatusMonitorProps> = ({ compact = false }) => {
  const [statusInfo, setStatusInfo] = useState<StatusInfo>({
    status: 'loading',
    text: 'Loading system status...'
  });

  const parseStatus = (html: string): StatusInfo => {
    if (html.includes('All Systems Operational')) {
      return { status: 'operational', text: 'All Systems Operational' };
    } else if (html.includes('Partial System Outage')) {
      return { status: 'outage', text: 'Partial System Outage' };
    } else if (html.includes('Major System Outage') || html.includes('System Outage')) {
      return { status: 'outage', text: 'Major System Outage' };
    } else if (html.includes('Degraded Performance')) {
      return { status: 'degraded', text: 'Degraded Performance' };
    }
    return { status: 'unknown', text: 'Unknown Status' };
  };

  const updateStatus = async () => {
    try {
      const response = await fetch('https://status.socrata.com');
      const html = await response.text();
      const status = parseStatus(html);
      setStatusInfo(status);
    } catch (error) {
      setStatusInfo({
        status: 'unknown',
        text: 'Unable to fetch system status'
      });
    }
  };

  useEffect(() => {
    // Initial fetch
    updateStatus();

    // Refresh every 5 minutes
    const interval = setInterval(updateStatus, 5 * 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  const handleClick = () => {
    chrome.tabs.create({ url: 'https://status.socrata.com' });
  };

  const getStatusColor = () => {
    switch (statusInfo.status) {
      case 'operational':
        return 'bg-green-500';
      case 'degraded':
        return 'bg-yellow-500';
      case 'outage':
        return 'bg-red-500';
      case 'loading':
        return 'bg-gray-400 animate-pulse';
      default:
        return 'bg-gray-400';
    }
  };

  return (
    <div
      onClick={handleClick}
      className="flex items-center gap-2 cursor-pointer group"
      title={`Click to view status page\n${statusInfo.text}`}
    >
      <div className={`status-indicator w-2 h-2 rounded-full flex-shrink-0 ${getStatusColor()} ${statusInfo.status}`} />
      {!compact && (
        <span className="text-xs text-muted-foreground group-hover:text-foreground transition-colors">
          {statusInfo.text}
        </span>
      )}
    </div>
  );
};
