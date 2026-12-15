import React from 'react';
import {
  LayoutDashboard,
  ListFilter,
  Code2,
  Wrench,
  Briefcase,
  Calendar,
  Zap,
  Settings,
  Upload,
  Map,
} from 'lucide-react';
import { parseLogsImport } from '@shared/utils/logExport';
import { CookieFooter } from './CookieFooter';
import { StatusMonitor } from './StatusMonitor';
import { Button } from './ui/Button';
import { IconButton } from './ui/IconButton';
import { Tabs } from './ui/Tabs';

type TabType = 'dashboard' | 'requests' | 'api' | 'tools' | 'cases' | 'calendar' | 'automate' | 'settings' | 'roadmap';

interface SidebarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  compact?: boolean;
}

const navItems: Array<{ id: TabType; label: string; icon: React.ReactNode }> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: <LayoutDashboard size={16} />,
  },
  {
    id: 'requests',
    label: 'Requests',
    icon: <ListFilter size={16} />,
  },
  {
    id: 'api',
    label: 'API',
    icon: <Code2 size={16} />,
  },
  {
    id: 'tools',
    label: 'Tools',
    icon: <Wrench size={16} />,
  },
  {
    id: 'cases',
    label: 'Cases',
    icon: <Briefcase size={16} />,
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: <Calendar size={16} />,
  },
  {
    id: 'automate',
    label: 'Automate',
    icon: <Zap size={16} />,
  },
];

interface SidebarActionProps {
  compact: boolean;
  label: string;
  /** Accessible name when it should differ from the visible label (e.g. while importing). */
  accessibleName?: string;
  icon: React.ReactNode;
  active?: boolean;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * Compact (64px) sidebar can't fit a text forge-button (64px minimum width), so icon-only
 * actions use forge-icon-button with an accessible name; the full sidebar keeps labelled buttons.
 */
const SidebarAction: React.FC<SidebarActionProps> = ({
  compact,
  label,
  accessibleName,
  icon,
  active,
  primary,
  disabled,
  onClick,
}) =>
  compact ? (
    <div className="flex justify-center">
      <IconButton
        label={accessibleName ?? label}
        title={label}
        variant={primary ? 'filled' : active ? 'tonal' : 'standard'}
        theme={primary ? 'primary' : 'secondary'}
        disabled={disabled}
        onClick={onClick}
      >
        {icon}
      </IconButton>
    </div>
  ) : (
    <Button
      variant={primary ? 'default' : active ? 'secondary' : 'ghost'}
      disabled={disabled}
      onClick={onClick}
      className="w-full"
    >
      <span className="flex items-center justify-center gap-3">
        {icon}
        {label}
      </span>
    </Button>
  );

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onTabChange, compact = false }) => {
  const [importing, setImporting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const text = await file.text();
      // Only `logs:<hostname>` arrays are accepted (same shape the log export writes).
      const data = parseLogsImport(text);

      for (const [key, value] of Object.entries(data)) {
        await chrome.storage.local.set({ [key]: value });
      }

      alert(`Imported ${Object.keys(data).length} log collections successfully!`);
      window.location.reload();
    } catch (error) {
      alert('Error importing data: ' + (error as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <nav className={`${compact ? 'w-16' : 'w-[240px]'} bg-card border-border flex flex-col overflow-y-auto`}>
      {/* Logo/Brand */}
      {!compact && (
        <div className="px-6 h-[93.5px] flex items-center border-b border-border">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center flex-shrink-0">
              <span className="text-primary-foreground font-bold text-sm">NR</span>
            </div>
            <span className="font-semibold text-sm text-card-foreground">Nacho Request</span>
          </div>
        </div>
      )}

      {/* Navigation */}
      <div className={`flex-1 ${compact ? 'py-2' : 'py-4'}`}>
        {!compact && (
          <div className="px-3 mb-2">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-3">
              General
            </h2>
          </div>
        )}
        <div className={compact ? 'px-2' : 'px-3'}>
          <Tabs
            vertical
            value={activeTab}
            onValueChange={(v) => onTabChange(v as TabType)}
            items={navItems.map((item) => ({
              value: item.id,
              label: (
                <span
                  title={compact ? item.label : undefined}
                  className={`flex items-center ${compact ? 'justify-center' : 'gap-3'}`}
                >
                  {item.icon}
                  {!compact && item.label}
                </span>
              ),
            }))}
          />
        </div>
      </div>

      {/* Settings & Import Section */}
      <div className={`${compact ? 'p-2' : 'p-4'} border-t border-border space-y-2`}>
        {/* Settings Button */}
        <SidebarAction
          compact={compact}
          label="Settings"
          icon={<Settings size={16} />}
          active={activeTab === 'settings'}
          onClick={() => onTabChange('settings')}
        />

        {/* Roadmap Button */}
        <SidebarAction
          compact={compact}
          label="Roadmap"
          icon={<Map size={16} />}
          active={activeTab === 'roadmap'}
          onClick={() => onTabChange('roadmap')}
        />

        {/* Import JSON Button */}
        <input
          type="file"
          accept=".json"
          onChange={handleImport}
          disabled={importing}
          ref={fileInputRef}
          className="hidden"
          id="sidebar-import-file"
        />
        <SidebarAction
          compact={compact}
          primary
          label={importing ? 'Importing...' : 'Import JSON'}
          accessibleName="Import JSON"
          icon={<Upload size={16} />}
          disabled={importing}
          onClick={() => fileInputRef.current?.click()}
        />
      </div>

      {/* Status Monitor */}
      <div className={`${compact ? 'px-2 py-2 flex justify-center' : 'px-4 py-3'} border-t border-border`}>
        <StatusMonitor compact={compact} />
      </div>

      {/* Cookie Footer */}
      <CookieFooter compact={compact} />
    </nav>
  );
};
