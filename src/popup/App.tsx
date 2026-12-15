import React, { Suspense, lazy, useState, useEffect } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { useLogs, markSeen } from './hooks/useLogs';
import { RequestsView } from './components/RequestsView';
import { MonitoringStatus } from './components/MonitoringStatus';
import { CaptureSettings } from './components/CaptureSettings';
import { Sidebar } from './components/Sidebar';
import { useAppDispatch } from './hooks/useRedux';
import { setCurrentDomain, setLogs } from './store/slices/logsSlice';
import { formatDuration } from '@shared/utils/formatters';
import { Button } from './components/ui/Button';
import { IconButton } from './components/ui/IconButton';
import { TextField } from './components/ui/TextField';
import { Switch } from './components/ui/Switch';
import { Card } from './components/ui/Card';
import { Alert } from './components/ui/Alert';

// Heavy tabs load on demand (Recharts, the JSON viewer and the case/tool code stay out of the first load).
const Dashboard = lazy(() => import(/* webpackChunkName: "dashboard" */ './components/Dashboard').then((m) => ({ default: m.Dashboard })));
const ApiExplorer = lazy(() => import(/* webpackChunkName: "api" */ './components/ApiExplorer').then((m) => ({ default: m.ApiExplorer })));
const Tools = lazy(() => import(/* webpackChunkName: "tools" */ './components/Tools').then((m) => ({ default: m.Tools })));
const Cases = lazy(() => import(/* webpackChunkName: "cases" */ './components/Cases').then((m) => ({ default: m.Cases })));
const Roadmap = lazy(() => import(/* webpackChunkName: "roadmap" */ './components/Roadmap').then((m) => ({ default: m.Roadmap })));

const ViewFallback: React.FC = () => (
  <div role="status" className="p-6 text-sm text-muted-foreground">
    Loading view
  </div>
);

type TabType = 'dashboard' | 'requests' | 'api' | 'tools' | 'cases' | 'calendar' | 'automate' | 'settings' | 'roadmap';

const App: React.FC = () => {
  const dispatch = useAppDispatch();
  const { logs, stats, currentDomain, availableDomains, loaded } = useLogs();
  const [activeTab, setActiveTab] = useState<TabType>('requests');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Socrata integration settings
  const [socrataEnabled, setSocrataEnabled] = useState(false);
  const [socrataRefreshInterval, setSocrataRefreshInterval] = useState(15);
  const [socrataLastFetch, setSocrataLastFetch] = useState<number | null>(null);
  const [socrataCaseCount, setSocrataCaseCount] = useState<number | null>(null);
  const [socrataLastError, setSocrataLastError] = useState<string | null>(null);
  const [socrataLastErrorTime, setSocrataLastErrorTime] = useState<number | null>(null);
  const [socrataRefreshing, setSocrataRefreshing] = useState(false);

  const handleDomainSwitch = async (domain: string) => {
    dispatch(setCurrentDomain(domain));
    const result = await chrome.storage.local.get(`logs:${domain}`);
    const domainLogs: any[] = result[`logs:${domain}`] || [];
    dispatch(setLogs(domainLogs));
    markSeen(domain);
  };

  useEffect(() => {
    // Detect if opened in tab (fullscreen mode)
    const checkFullscreen = () => {
      setIsFullscreen(window.innerWidth > 800);
    };
    checkFullscreen();
    window.addEventListener('resize', checkFullscreen);
    return () => window.removeEventListener('resize', checkFullscreen);
  }, []);

  useEffect(() => {
    // Load Socrata settings
    chrome.storage.sync.get(['socrataCaseSettings'], (result) => {
      if (result.socrataCaseSettings) {
        setSocrataEnabled(result.socrataCaseSettings.enabled || false);
        setSocrataRefreshInterval(result.socrataCaseSettings.refreshInterval || 15);
        setSocrataLastFetch(result.socrataCaseSettings.lastFetch || null);
        setSocrataLastError(result.socrataCaseSettings.lastError || null);
        setSocrataLastErrorTime(result.socrataCaseSettings.lastErrorTime || null);
      }
    });

    // Load Socrata case count
    chrome.storage.local.get(['socrataCaseList'], (result) => {
      if (result.socrataCaseList) {
        setSocrataCaseCount(result.socrataCaseList.length);
      }
    });

    // Listen for storage changes
    const handleStorageChange = (changes: any, areaName: string) => {
      if (areaName === 'sync' && changes.socrataCaseSettings) {
        const settings = changes.socrataCaseSettings.newValue;
        if (settings) {
          setSocrataEnabled(settings.enabled || false);
          setSocrataRefreshInterval(settings.refreshInterval || 15);
          setSocrataLastFetch(settings.lastFetch || null);
          setSocrataLastError(settings.lastError || null);
          setSocrataLastErrorTime(settings.lastErrorTime || null);
        }
      }
      if (areaName === 'local' && changes.socrataCaseList) {
        const caseList = changes.socrataCaseList.newValue;
        setSocrataCaseCount(caseList ? caseList.length : 0);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  return (
    <div className={isFullscreen
      ? 'w-screen h-screen flex bg-muted/40'
      : 'w-full max-w-[800px] h-[600px] flex overflow-hidden bg-background'
    }>
      {/* Sidebar */}
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} compact={!isFullscreen} />

      {/* Main content wrapper */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <header className="px-4 py-3 border-b bg-card">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Nacho Request Monitor</h1>
              <p className="text-sm text-muted-foreground mt-1">
                <MonitoringStatus domain={currentDomain} loaded={loaded} />
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-center">
                <div className="text-xl font-semibold">{stats.total}</div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider">Total</div>
              </div>
              <div className="text-center">
                <div className="text-xl font-semibold text-yellow-600">{stats.byStatus['4xx']}</div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider">4xx</div>
              </div>
              <div className="text-center">
                <div className="text-xl font-semibold text-red-600">{stats.byStatus['5xx']}</div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider">5xx</div>
              </div>
              <div className="text-center">
                <div className="text-xl font-semibold">{formatDuration(stats.avgDuration)}</div>
                <div className="text-xs text-muted-foreground uppercase tracking-wider">Avg Duration</div>
              </div>

              {!isFullscreen && (
                <IconButton
                  label="Open in new tab"
                  onClick={() => {
                    chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') });
                  }}
                >
                  <ExternalLink size={20} />
                </IconButton>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main tabIndex={0} className={`p-6 flex-1 overflow-auto ${activeTab === 'dashboard' || activeTab === 'settings' || activeTab === 'requests' ? 'bg-muted/40' : ''}`}>
          <Suspense fallback={<ViewFallback />}>
          {activeTab === 'dashboard' && <Dashboard />}

          {activeTab === 'requests' && (
            <div className="space-y-6">
              {/* Domain Switcher - Right Aligned - Only show if multiple domains */}
              {availableDomains.length > 1 && (
                <div className="flex gap-2 flex-wrap justify-end">
                  {availableDomains.map((domain) => (
                    <Button
                      key={domain}
                      size="sm"
                      variant={currentDomain === domain ? 'default' : 'secondary'}
                      onClick={() => handleDomainSwitch(domain)}
                    >
                      {domain}
                    </Button>
                  ))}
                </div>
              )}

              {/* Requests View with inline filters */}
              <RequestsView logs={logs} />
            </div>
          )}

          {activeTab === 'api' && <ApiExplorer />}

          {activeTab === 'tools' && <Tools />}

          {activeTab === 'cases' && <Cases />}

          {activeTab === 'calendar' && (
            <Card className="block p-8">
              <h2 className="text-2xl font-semibold mb-2">Calendar</h2>
              <p className="text-sm text-muted-foreground">Coming soon...</p>
            </Card>
          )}

          {activeTab === 'automate' && (
            <Card className="block p-8">
              <h2 className="text-2xl font-semibold mb-2">Automate</h2>
              <p className="text-sm text-muted-foreground">Coming soon...</p>
            </Card>
          )}

          {activeTab === 'roadmap' && <Roadmap />}

          {activeTab === 'settings' && (
            <Card className="block p-8">
              <div className="mb-6">
                <h2 className="text-xl font-bold">Settings</h2>
              </div>

              {/* Capture Section */}
              <div className="mb-8 pt-6 border-t">
                <h3 className="text-sm font-bold uppercase tracking-wider mb-4">Capture</h3>
                <CaptureSettings />
              </div>

              {/* Integrations Section */}
              <div className="mb-8 pt-6 border-t">
                <h3 className="text-sm font-bold uppercase tracking-wider mb-4">Integrations</h3>

                {/* Socrata Cases Dashboard */}
                <div className="space-y-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h4 className="text-sm font-medium mb-1">Socrata Cases Dashboard</h4>
                      <p className="text-sm text-muted-foreground">
                        Display case data from informatics.data.socrata.com in the Cases tab
                      </p>
                    </div>
                    <div className="ml-4">
                      <Switch
                        aria-label="Socrata Cases Dashboard"
                        checked={socrataEnabled}
                        onCheckedChange={(enabled) => {
                          setSocrataEnabled(enabled);
                          chrome.storage.sync.set({
                            socrataCaseSettings: {
                              enabled,
                              refreshInterval: socrataRefreshInterval,
                              apiEndpoint: 'https://informatics.data.socrata.com/resource/83s7-gkvh.json',
                              lastFetch: socrataLastFetch ?? undefined,
                              lastError: socrataLastError ?? undefined,
                              lastErrorTime: socrataLastErrorTime ?? undefined,
                            }
                          });

                          // Update alarm when enabling/disabling
                          if (enabled) {
                            chrome.alarms.create('refreshSocrataCases', {
                              periodInMinutes: socrataRefreshInterval,
                              delayInMinutes: 0.1
                            });
                          } else {
                            chrome.alarms.clear('refreshSocrataCases');
                          }
                        }}
                      />
                    </div>
                  </div>

                  {socrataEnabled && (
                    <>
                      {/* Refresh Interval */}
                      <div className="flex items-center justify-between">
                        <label htmlFor="socrata-interval" className="text-sm font-medium">
                          Refresh Interval (minutes)
                        </label>
                        <TextField
                          id="socrata-interval"
                          type="number"
                          min="1"
                          max="60"
                          value={socrataRefreshInterval}
                          onChange={(e) => {
                            const interval = parseInt(e.target.value) || 15;
                            setSocrataRefreshInterval(interval);
                            chrome.storage.sync.set({
                              socrataCaseSettings: {
                                enabled: socrataEnabled,
                                refreshInterval: interval,
                                apiEndpoint: 'https://informatics.data.socrata.com/resource/83s7-gkvh.json',
                                lastFetch: socrataLastFetch ?? undefined,
                                lastError: socrataLastError ?? undefined,
                                lastErrorTime: socrataLastErrorTime ?? undefined,
                              }
                            });

                            // Update alarm with new interval
                            chrome.alarms.create('refreshSocrataCases', {
                              periodInMinutes: interval,
                              delayInMinutes: 0.1
                            });
                          }}
                          hostClassName="w-24"
                        />
                      </div>

                      {/* Manual Refresh Button */}
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">
                          {socrataLastFetch ? `Last updated: ${new Date(socrataLastFetch).toLocaleString()}` : 'Never updated'}
                        </span>
                        <Button
                          size="sm"
                          onClick={() => {
                            setSocrataRefreshing(true);
                            chrome.runtime.sendMessage({ type: 'refreshSocrataCases' }, () => {
                              chrome.storage.sync.get('socrataCaseSettings', (result) => {
                                const settings = result.socrataCaseSettings;
                                setSocrataLastFetch(settings?.lastFetch || null);
                                setSocrataLastError(settings?.lastError || null);
                                setSocrataLastErrorTime(settings?.lastErrorTime || null);
                                setSocrataRefreshing(false);
                              });
                            });
                          }}
                          disabled={socrataRefreshing}
                        >
                          {socrataRefreshing ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Loader2 size={12} className="animate-spin" />
                              Refreshing...
                            </span>
                          ) : (
                            'Refresh Now'
                          )}
                        </Button>
                      </div>

                      {/* Refresh Error */}
                      {socrataLastError && (!socrataLastFetch || (socrataLastErrorTime !== null && socrataLastErrorTime > socrataLastFetch)) && (
                        <Alert variant="error">
                          Refresh failed{socrataLastErrorTime ? ` at ${new Date(socrataLastErrorTime).toLocaleString()}` : ''}: {socrataLastError}.
                          {' '}You may need to log in to informatics.data.socrata.com.
                        </Alert>
                      )}

                      {/* Case Count Display */}
                      <div className="text-sm text-muted-foreground">
                        {socrataCaseCount !== null && `${socrataCaseCount} cases loaded`}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </Card>
          )}
          </Suspense>
        </main>
      </div>

    </div>
  );
};

export default App;
