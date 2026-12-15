import React, { Suspense, lazy, useState, useEffect } from 'react';
import { ExternalLink, Plus, X, Loader2 } from 'lucide-react';
import { useLogs, markSeen } from './hooks/useLogs';
import { RequestsView } from './components/RequestsView';
import { MonitoringStatus } from './components/MonitoringStatus';
import { CaptureSettings } from './components/CaptureSettings';
import { ScraperDiagnostics } from './components/ScraperDiagnostics';
import { Sidebar } from './components/Sidebar';
import { useAppDispatch } from './hooks/useRedux';
import { setCurrentDomain, setLogs } from './store/slices/logsSlice';
import { formatDuration } from '@shared/utils/formatters';
import { generateTheme, type BaseThemeColors } from './utils/themeColors';
import { BASE_THEMES } from './utils/baseThemes';
import { Button } from './components/ui/Button';
import { IconButton } from './components/ui/IconButton';
import { TextField } from './components/ui/TextField';
import { Switch } from './components/ui/Switch';
import { Card } from './components/ui/Card';
import { Dialog } from './components/ui/Dialog';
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

interface CustomTheme {
  name: string;
  colors: string[];
  primary: string;
  background: string;
  foreground: string;
}

const App: React.FC = () => {
  const dispatch = useAppDispatch();
  const { logs, stats, currentDomain, availableDomains, loaded } = useLogs();
  const [activeTab, setActiveTab] = useState<TabType>('requests');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>([]);
  const [showThemeModal, setShowThemeModal] = useState(false);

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
    // Load custom themes from storage
    chrome.storage.local.get(['customThemes'], (result) => {
      if (result.customThemes) {
        setCustomThemes(result.customThemes);
      }
    });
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

              {/* General Section */}
              <div className="mb-8">
                <h3 className="text-sm font-bold uppercase tracking-wider mb-4">General</h3>

                {/* Theme Setting */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-medium">Theme</h4>
                    <Button size="sm" onClick={() => setShowThemeModal(true)}>
                      <span className="inline-flex items-center gap-1">
                        <Plus size={14} />
                        Add Theme
                      </span>
                    </Button>
                  </div>
                  <p className="text-sm text-muted-foreground mb-4">
                    Select a theme from the options below. Theme changes apply instantly.
                  </p>

                  {/* Neutral Themes */}
                  <div className="mb-6">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Neutral</h5>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      <ThemeOption name="Default" colors={['#09090b', '#f4f4f5', '#2663eb', '#e4e4e7', '#a1a1aa']} />
                      <ThemeOption name="Default Light" colors={['#09090b', '#fafafa', '#3b82f6', '#f0f0f0', '#b0b0b0']} />
                      <ThemeOption name="Default Soft" colors={['#18181b', '#f9f9f9', '#2563eb', '#ebebeb', '#9a9a9a']} />
                      <ThemeOption name="Default Warm" colors={['#0a0a0b', '#f5f5f0', '#2663eb', '#e8e8e0', '#a8a89a']} />
                      <ThemeOption name="Default Cool" colors={['#08090b', '#f0f4f8', '#2563eb', '#e0e4e8', '#98a2aa']} />
                      <ThemeOption name="Slate Modern" colors={['#1e293b', '#f1f5f9', '#475569', '#94a3b8', '#cbd5e1']} />
                      <ThemeOption name="Slate Deep" colors={['#0f172a', '#f8fafc', '#334155', '#64748b', '#cbd5e1']} />
                      <ThemeOption name="Slate Medium" colors={['#334155', '#f1f5f9', '#64748b', '#94a3b8', '#cbd5e1']} />
                      <ThemeOption name="Slate Light" colors={['#475569', '#f8fafc', '#64748b', '#94a3b8', '#e2e8f0']} />
                      <ThemeOption name="Slate Muted" colors={['#1e293b', '#f5f7fa', '#64748b', '#94a3b8', '#cbd5e1']} />
                    </div>
                  </div>

                  {/* Warm Themes */}
                  <div className="mb-6">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Warm</h5>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      <ThemeOption name="Amber Minimal" colors={['#78350f', '#fef3c7', '#f59e0b', '#fbbf24', '#fde68a']} />
                      <ThemeOption name="Amber Rich" colors={['#92400e', '#fef3c7', '#d97706', '#fbbf24', '#fde68a']} />
                      <ThemeOption name="Amber Soft" colors={['#78350f', '#fffbeb', '#f59e0b', '#fcd34d', '#fef3c7']} />
                      <ThemeOption name="Amber Glow" colors={['#451a03', '#fef3c7', '#f59e0b', '#fbbf24', '#fed7aa']} />
                      <ThemeOption name="Amber Earth" colors={['#78350f', '#fefce8', '#eab308', '#fbbf24', '#fef3c7']} />
                      <ThemeOption name="Sunset Orange" colors={['#7c2d12', '#fed7aa', '#ea580c', '#fb923c', '#fdba74']} />
                      <ThemeOption name="Sunset Deep" colors={['#9a3412', '#fed7aa', '#c2410c', '#fb923c', '#fdba74']} />
                      <ThemeOption name="Sunset Bright" colors={['#7c2d12', '#ffedd5', '#f97316', '#fb923c', '#fed7aa']} />
                      <ThemeOption name="Sunset Coral" colors={['#7c2d12', '#fef3e2', '#f97316', '#fb923c', '#fed7aa']} />
                      <ThemeOption name="Sunset Muted" colors={['#7c2d12', '#fff7ed', '#ea580c', '#fdba74', '#fed7aa']} />
                    </div>
                  </div>

                  {/* Cool Themes */}
                  <div className="mb-6">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Cool</h5>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      <ThemeOption name="Ocean Blue" colors={['#0c4a6e', '#e0f2fe', '#0284c7', '#7dd3fc', '#bae6fd']} />
                      <ThemeOption name="Ocean Deep" colors={['#075985', '#f0f9ff', '#0369a1', '#38bdf8', '#bae6fd']} />
                      <ThemeOption name="Ocean Sky" colors={['#0c4a6e', '#e0f2fe', '#0ea5e9', '#7dd3fc', '#bae6fd']} />
                      <ThemeOption name="Ocean Bright" colors={['#0c4a6e', '#f0f9ff', '#0284c7', '#38bdf8', '#7dd3fc']} />
                      <ThemeOption name="Ocean Mist" colors={['#164e63', '#ecfeff', '#06b6d4', '#67e8f9', '#a5f3fc']} />
                      <ThemeOption name="Teal Breeze" colors={['#134e4a', '#ccfbf1', '#14b8a6', '#5eead4', '#99f6e4']} />
                      <ThemeOption name="Teal Deep" colors={['#115e59', '#f0fdfa', '#0d9488', '#2dd4bf', '#99f6e4']} />
                      <ThemeOption name="Teal Fresh" colors={['#134e4a', '#ccfbf1', '#14b8a6', '#2dd4bf', '#5eead4']} />
                      <ThemeOption name="Teal Aqua" colors={['#134e4a', '#f0fdfa', '#14b8a6', '#5eead4', '#99f6e4']} />
                      <ThemeOption name="Teal Light" colors={['#134e4a', '#ccfbf1', '#0d9488', '#2dd4bf', '#99f6e4']} />
                      <ThemeOption name="Indigo Night" colors={['#312e81', '#e0e7ff', '#4f46e5', '#818cf8', '#c7d2fe']} />
                      <ThemeOption name="Indigo Deep" colors={['#1e1b4b', '#eef2ff', '#4338ca', '#6366f1', '#c7d2fe']} />
                      <ThemeOption name="Indigo Bright" colors={['#312e81', '#e0e7ff', '#6366f1', '#818cf8', '#a5b4fc']} />
                      <ThemeOption name="Indigo Royal" colors={['#312e81', '#eef2ff', '#4f46e5', '#818cf8', '#c7d2fe']} />
                      <ThemeOption name="Indigo Soft" colors={['#3730a3', '#e0e7ff', '#4f46e5', '#818cf8', '#c7d2fe']} />
                    </div>
                  </div>

                  {/* Green Themes */}
                  <div className="mb-6">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Green</h5>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      <ThemeOption name="Forest Green" colors={['#14532d', '#dcfce7', '#16a34a', '#4ade80', '#bbf7d0']} />
                      <ThemeOption name="Forest Deep" colors={['#052e16', '#f0fdf4', '#15803d', '#22c55e', '#bbf7d0']} />
                      <ThemeOption name="Forest Bright" colors={['#14532d', '#dcfce7', '#22c55e', '#4ade80', '#bbf7d0']} />
                      <ThemeOption name="Forest Sage" colors={['#14532d', '#f0fdf4', '#16a34a', '#4ade80', '#bbf7d0']} />
                      <ThemeOption name="Forest Lime" colors={['#1a2e05', '#ecfccb', '#65a30d', '#a3e635', '#d9f99d']} />
                      <ThemeOption name="Emerald City" colors={['#064e3b', '#d1fae5', '#059669', '#34d399', '#6ee7b7']} />
                      <ThemeOption name="Emerald Deep" colors={['#022c22', '#ecfdf5', '#047857', '#10b981', '#6ee7b7']} />
                      <ThemeOption name="Emerald Bright" colors={['#064e3b', '#d1fae5', '#10b981', '#34d399', '#6ee7b7']} />
                      <ThemeOption name="Emerald Light" colors={['#064e3b', '#ecfdf5', '#059669', '#34d399', '#6ee7b7']} />
                      <ThemeOption name="Emerald Mint" colors={['#064e3b', '#d1fae5', '#059669', '#34d399', '#a7f3d0']} />
                    </div>
                  </div>

                  {/* Purple Themes */}
                  <div className="mb-6">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Purple</h5>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      <ThemeOption name="Clay Morphism" colors={['#8b5cf6', '#f5f5f4', '#292524', '#78716c', '#e7e5e4']} />
                      <ThemeOption name="Clay Deep" colors={['#7c3aed', '#f5f5f4', '#292524', '#78716c', '#e7e5e4']} />
                      <ThemeOption name="Clay Light" colors={['#a78bfa', '#faf9f8', '#292524', '#78716c', '#e7e5e4']} />
                      <ThemeOption name="Clay Warm" colors={['#8b5cf6', '#faf8f5', '#292524', '#78716c', '#e7e5e4']} />
                      <ThemeOption name="Clay Bright" colors={['#8b5cf6', '#f5f5f4', '#1c1917', '#78716c', '#e7e5e4']} />
                      <ThemeOption name="Purple Haze" colors={['#581c87', '#f3e8ff', '#9333ea', '#c084fc', '#e9d5ff']} />
                      <ThemeOption name="Purple Deep" colors={['#4a044e', '#faf5ff', '#7e22ce', '#a855f7', '#e9d5ff']} />
                      <ThemeOption name="Purple Bright" colors={['#581c87', '#f3e8ff', '#a855f7', '#c084fc', '#e9d5ff']} />
                      <ThemeOption name="Purple Royal" colors={['#581c87', '#faf5ff', '#9333ea', '#c084fc', '#e9d5ff']} />
                      <ThemeOption name="Purple Glow" colors={['#581c87', '#f3e8ff', '#9333ea', '#c084fc', '#d8b4fe']} />
                      <ThemeOption name="Lavender Dream" colors={['#4c1d95', '#ede9fe', '#7c3aed', '#a78bfa', '#c4b5fd']} />
                      <ThemeOption name="Lavender Deep" colors={['#3730a3', '#eef2ff', '#6366f1', '#8b5cf6', '#c4b5fd']} />
                      <ThemeOption name="Lavender Light" colors={['#4c1d95', '#f5f3ff', '#7c3aed', '#a78bfa', '#c4b5fd']} />
                      <ThemeOption name="Lavender Soft" colors={['#5b21b6', '#ede9fe', '#7c3aed', '#a78bfa', '#ddd6fe']} />
                      <ThemeOption name="Lavender Mist" colors={['#4c1d95', '#ede9fe', '#8b5cf6', '#a78bfa', '#c4b5fd']} />
                    </div>
                  </div>

                  {/* Pink/Red Themes */}
                  <div className="mb-6">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Pink & Red</h5>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      <ThemeOption name="Rose Garden" colors={['#881337', '#ffe4e6', '#e11d48', '#fb7185', '#fda4af']} />
                      <ThemeOption name="Rose Deep" colors={['#4c0519', '#fff1f2', '#be123c', '#e11d48', '#fda4af']} />
                      <ThemeOption name="Rose Bright" colors={['#881337', '#ffe4e6', '#f43f5e', '#fb7185', '#fecdd3']} />
                      <ThemeOption name="Rose Soft" colors={['#881337', '#fff1f2', '#e11d48', '#fb7185', '#fda4af']} />
                      <ThemeOption name="Rose Blush" colors={['#831843', '#fce7f3', '#db2777', '#ec4899', '#f9a8d4']} />
                    </div>
                  </div>

                  {/* Custom Themes */}
                  {customThemes.length > 0 && (
                    <div className="mb-6">
                      <h5 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Custom</h5>
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                        {customThemes.map((theme) => (
                          <CustomThemeOption
                            key={theme.name}
                            theme={theme}
                            onDelete={() => {
                              const updated = customThemes.filter(t => t.name !== theme.name);
                              setCustomThemes(updated);
                              chrome.storage.local.set({ customThemes: updated });
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Add Theme Button */}
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                    <AddThemeButton onClick={() => setShowThemeModal(true)} />
                  </div>
                </div>
              </div>

              {/* Capture Section */}
              <div className="mb-8 pt-6 border-t">
                <h3 className="text-sm font-bold uppercase tracking-wider mb-4">Capture</h3>
                <CaptureSettings />
              </div>

              {/* Scraper Diagnostics Section */}
              <div className="mb-8 pt-6 border-t">
                <h3 className="text-sm font-bold uppercase tracking-wider mb-4">
                  Scraper health
                </h3>
                <ScraperDiagnostics />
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

      {/* Theme Modal */}
      {showThemeModal && (
        <ThemeModal
          onClose={() => setShowThemeModal(false)}
          onSave={(theme) => {
            const updated = [...customThemes, theme];
            setCustomThemes(updated);
            chrome.storage.local.set({ customThemes: updated });
            setShowThemeModal(false);
          }}
        />
      )}
    </div>
  );
};

// Theme Option Component
const ThemeOption: React.FC<{ name: string; colors: string[] }> = ({ name, colors }) => {
  const applyTheme = () => {
    chrome.storage.local.set({ theme: name.toLowerCase() });

    const root = document.documentElement;
    const themeBase = BASE_THEMES[name.toLowerCase()] || BASE_THEMES.default;
    const themeVars = generateTheme(themeBase);

    Object.keys(themeVars).forEach((key) => {
      root.style.setProperty(key, themeVars[key]);
    });
  };

  return (
    <button
      type="button"
      onClick={applyTheme}
      className="block w-full rounded-lg border border-border bg-card p-3 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex gap-2 mb-2">
        {colors.map((color, i) => (
          <span
            key={i}
            className="w-6 h-6 rounded-full border block"
            style={{ backgroundColor: color }}
          />
        ))}
      </span>
      <span className="text-xs font-medium">{name}</span>
    </button>
  );
};

// Add Theme Button
const AddThemeButton: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  return (
    <Button variant="outline" onClick={onClick} title="Add custom theme" aria-label="Add custom theme">
      <Plus size={24} className="text-muted-foreground" />
    </Button>
  );
};

// Custom Theme Option with delete
const CustomThemeOption: React.FC<{
  theme: CustomTheme;
  onDelete: () => void;
}> = ({ theme, onDelete }) => {
  const applyTheme = () => {
    chrome.storage.local.set({ theme: theme.name.toLowerCase() });

    const root = document.documentElement;
    const themeBase: BaseThemeColors = {
      primary: theme.primary,
      background: theme.background,
      foreground: theme.foreground,
    };
    const themeVars = generateTheme(themeBase);
    Object.keys(themeVars).forEach((key) => {
      root.style.setProperty(key, themeVars[key]);
    });
  };

  return (
    <div className="relative group">
      <Button variant="outline" onClick={applyTheme} className="block w-full">
        <span className="flex flex-col items-start p-1">
          <span className="flex gap-2 mb-2">
            {theme.colors.map((color, i) => (
              <span
                key={i}
                className="w-6 h-6 rounded-full border block"
                style={{ backgroundColor: color }}
              />
            ))}
          </span>
          <span className="text-xs font-medium">{theme.name}</span>
        </span>
      </Button>
      <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <IconButton
          label="Delete theme"
          theme="error"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        >
          <X size={12} />
        </IconButton>
      </div>
    </div>
  );
};

// Theme Modal
const ThemeModal: React.FC<{
  onClose: () => void;
  onSave: (theme: CustomTheme) => void;
}> = ({ onClose, onSave }) => {
  const [themeName, setThemeName] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#2663eb');
  const [backgroundColor, setBackgroundColor] = useState('#ffffff');
  const [foregroundColor, setForegroundColor] = useState('#09090b');

  useEffect(() => {
    // Get current theme colors from CSS custom properties
    const hslToHex = (hsl: string): string => {
      const match = hsl.match(/hsl\((\d+)\s+(\d+)%\s+(\d+)%\)/);
      if (!match) return '#000000';

      const h = parseInt(match[1]) / 360;
      const s = parseInt(match[2]) / 100;
      const l = parseInt(match[3]) / 100;

      const hueToRgb = (p: number, q: number, t: number) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };

      let r, g, b;
      if (s === 0) {
        r = g = b = l;
      } else {
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        r = hueToRgb(p, q, h + 1/3);
        g = hueToRgb(p, q, h);
        b = hueToRgb(p, q, h - 1/3);
      }

      const toHex = (x: number) => {
        const hex = Math.round(x * 255).toString(16);
        return hex.length === 1 ? '0' + hex : hex;
      };

      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    };

    const root = document.documentElement;
    const primary = getComputedStyle(root).getPropertyValue('--primary').trim();
    const background = getComputedStyle(root).getPropertyValue('--background').trim();
    const foreground = getComputedStyle(root).getPropertyValue('--foreground').trim();

    setPrimaryColor(hslToHex(primary));
    setBackgroundColor(hslToHex(background));
    setForegroundColor(hslToHex(foreground));
  }, []);

  const handleSave = () => {
    if (!themeName.trim()) {
      alert('Please provide a theme name');
      return;
    }

    // Generate preview colors from the 3 base colors
    const previewColors = [foregroundColor, backgroundColor, primaryColor];

    onSave({
      name: themeName.trim(),
      colors: previewColors,
      primary: primaryColor,
      background: backgroundColor,
      foreground: foregroundColor,
    });
  };

  return (
    <Dialog open label="Add Custom Theme" onClose={onClose}>
      <div className="space-y-4">
        {/* Theme Name */}
        <TextField
          label="Theme Name"
          type="text"
          value={themeName}
          onChange={(e) => setThemeName(e.target.value)}
          hostClassName="w-full"
          placeholder="My Custom Theme"
        />

        {/* Base Colors */}
        <div>
          <label className="block text-sm font-medium mb-2">Theme Colors</label>
          <p className="text-xs text-muted-foreground mb-3">
            Choose 3 colors - all other theme variables will be calculated automatically
          </p>
          <div className="grid grid-cols-3 gap-4">
            <div className="flex flex-col items-center gap-2">
              <input
                type="color"
                aria-label="Primary color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="w-16 h-16 rounded border cursor-pointer"
              />
              <span className="text-xs font-medium text-center">Primary</span>
              <span className="text-xs text-muted-foreground text-center">Accent color</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <input
                type="color"
                aria-label="Background color"
                value={backgroundColor}
                onChange={(e) => setBackgroundColor(e.target.value)}
                className="w-16 h-16 rounded border cursor-pointer"
              />
              <span className="text-xs font-medium text-center">Background</span>
              <span className="text-xs text-muted-foreground text-center">Main bg color</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <input
                type="color"
                aria-label="Foreground color"
                value={foregroundColor}
                onChange={(e) => setForegroundColor(e.target.value)}
                className="w-16 h-16 rounded border cursor-pointer"
              />
              <span className="text-xs font-medium text-center">Foreground</span>
              <span className="text-xs text-muted-foreground text-center">Text color</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save Theme</Button>
        </div>
      </div>
    </Dialog>
  );
};

export default App;
