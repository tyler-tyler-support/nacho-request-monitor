import React, { useState } from 'react';
import type { LogEntry } from '@shared/types';
import { buildCsvExport, buildJsonExport, exportFilename } from '@shared/utils/logExport';
import { downloadText } from '../utils/download';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { SelectField } from './ui/SelectField';
import { Switch } from './ui/Switch';

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  /** Hostname currently shown, or null when none is selected. */
  domain: string | null;
  /** Stored requests for that hostname. */
  logs: LogEntry[];
}

type Format = 'json' | 'csv';
type Scope = 'host' | 'all';

/** Exports captured requests as JSON (re-importable) or CSV, for one hostname or all of them. */
export const ExportDialog: React.FC<ExportDialogProps> = ({ open, onClose, domain, logs }) => {
  const [format, setFormat] = useState<Format>('json');
  const [scopeChoice, setScopeChoice] = useState<Scope>('host');
  const [includeCookies, setIncludeCookies] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Without a selected hostname only "all" makes sense.
  const scope: Scope = domain ? scopeChoice : 'all';

  const handleExport = async () => {
    try {
      let byHost: Record<string, LogEntry[]>;
      if (scope === 'host' && domain) {
        byHost = { [domain]: logs };
      } else {
        const stored = await chrome.storage.local.get(null);
        byHost = {};
        for (const [key, value] of Object.entries(stored)) {
          if (key.startsWith('logs:') && Array.isArray(value)) byHost[key.slice('logs:'.length)] = value as LogEntry[];
        }
      }
      const name = scope === 'host' && domain ? domain : 'all-hosts';
      const options = { includeCookies };
      if (format === 'json') {
        downloadText(exportFilename('json', name, new Date()), buildJsonExport(byHost, options), 'application/json');
      } else {
        const rows = Object.values(byHost).flat().sort((a, b) => b.ts - a.ts);
        downloadText(exportFilename('csv', name, new Date()), buildCsvExport(rows, options), 'text/csv');
      }
      setError(null);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (!open) return null;

  return (
    <Dialog open label="Export logs" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <SelectField label="Format" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
          <option value="json">JSON (can be imported again)</option>
          <option value="csv">CSV (for spreadsheets)</option>
        </SelectField>

        <SelectField label="Scope" value={scope} onChange={(e) => setScopeChoice(e.target.value as Scope)}>
          {domain && (
            <option value="host">
              This hostname: {domain} ({logs.length} request{logs.length === 1 ? '' : 's'})
            </option>
          )}
          <option value="all">All hostnames</option>
        </SelectField>

        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="font-medium">Include session and CSRF cookie values</div>
            <p className="text-muted-foreground">
              These are sensitive: anyone with the file could act as your signed-in session. Leave off unless you need them.
            </p>
          </div>
          <Switch aria-label="Include session and CSRF cookie values" checked={includeCookies} onCheckedChange={setIncludeCookies} />
        </div>

        {error && <p role="alert" className="text-destructive">Export failed: {error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={handleExport}>
            Export
          </Button>
        </div>
      </div>
    </Dialog>
  );
};
