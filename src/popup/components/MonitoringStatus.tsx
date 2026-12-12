import React from 'react';

export interface MonitoringStatusProps {
  /** Hostname currently being monitored, if any. */
  domain: string | null | undefined;
  /** True once the first domain lookup has finished (successfully or not). */
  loaded: boolean;
}

/** Header subtitle: the monitored hostname, a loading hint, or an empty state when no Socrata site is open. */
export const MonitoringStatus: React.FC<MonitoringStatusProps> = ({ domain, loaded }) => {
  if (domain) {
    return (
      <>
        Monitoring: <span className="font-mono text-foreground">{domain}</span>
      </>
    );
  }
  if (!loaded) return <>Loading...</>;
  return (
    <>
      No Socrata site detected. <span className="text-foreground">Open one to start.</span>
    </>
  );
};
