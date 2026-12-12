import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { normalizeHostname } from '@shared/utils/domain';
import { Alert } from './ui/Alert';
import { Button } from './ui/Button';
import { IconButton } from './ui/IconButton';
import { TextField } from './ui/TextField';

const DEFAULT_RETENTION_DAYS = 7;
const MAX_RETENTION_DAYS = 365;

/** Settings for request capture: how long logs are kept and which hostnames are never captured. */
export const CaptureSettings: React.FC = () => {
  const [retention, setRetention] = useState(String(DEFAULT_RETENTION_DAYS));
  const [retentionError, setRetentionError] = useState<string | null>(null);
  const [denylist, setDenylist] = useState<string[]>([]);
  const [host, setHost] = useState('');
  const [hostError, setHostError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    chrome.storage.sync.get(['retentionDays', 'denylist']).then((saved) => {
      if (!active) return;
      if (typeof saved.retentionDays === 'number') setRetention(String(saved.retentionDays));
      if (Array.isArray(saved.denylist)) setDenylist(saved.denylist as string[]);
    });
    return () => {
      active = false;
    };
  }, []);

  const commitRetention = async () => {
    const days = Number(retention);
    if (retention.trim() === '' || !Number.isInteger(days) || days < 1 || days > MAX_RETENTION_DAYS) {
      setRetentionError(`Enter a whole number of days between 1 and ${MAX_RETENTION_DAYS}.`);
      return;
    }
    setRetentionError(null);
    await chrome.storage.sync.set({ retentionDays: days });
  };

  const saveDenylist = async (next: string[]) => {
    setDenylist(next);
    await chrome.storage.sync.set({ denylist: next });
  };

  const addHost = async () => {
    const normalized = normalizeHostname(host);
    if (!normalized) {
      setHostError('Enter a valid hostname, like data.example.gov.');
      return;
    }
    if (denylist.includes(normalized)) {
      setHostError('That hostname is already ignored.');
      return;
    }
    setHostError(null);
    setHost('');
    await saveDenylist([...denylist, normalized]);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="text-sm font-medium">Log retention</h4>
            <p className="text-sm text-muted-foreground">
              Captured requests older than this are removed by a daily cleanup.
            </p>
          </div>
          <TextField
            label="Log retention (days)"
            type="number"
            min="1"
            max={MAX_RETENTION_DAYS}
            value={retention}
            onChange={(e) => {
              setRetention(e.target.value);
              setRetentionError(null);
            }}
            onBlur={commitRetention}
            onKeyDown={(e) => e.key === 'Enter' && commitRetention()}
            hostClassName="w-40"
          />
        </div>
        {retentionError && <Alert variant="error">{retentionError}</Alert>}
      </div>

      <div className="space-y-2">
        <div>
          <h4 className="text-sm font-medium">Ignored hostnames</h4>
          <p className="text-sm text-muted-foreground">
            Requests on these hostnames are never captured. Paste a hostname or a URL.
          </p>
        </div>
        <div className="flex items-end gap-2">
          <TextField
            label="Hostname to ignore"
            type="text"
            placeholder="data.example.gov"
            value={host}
            onChange={(e) => {
              setHost(e.target.value);
              setHostError(null);
            }}
            onKeyDown={(e) => e.key === 'Enter' && addHost()}
            hostClassName="flex-1 min-w-0"
          />
          <Button type="button" onClick={addHost}>
            Add
          </Button>
        </div>
        {hostError && <Alert variant="error">{hostError}</Alert>}
        {denylist.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hostnames are ignored.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {denylist.map((entry) => (
              <li key={entry} className="flex items-center justify-between gap-2 px-3 py-1.5">
                <span className="font-mono text-sm">{entry}</span>
                <IconButton label={`Remove ${entry}`} onClick={() => saveDenylist(denylist.filter((h) => h !== entry))}>
                  <X size={16} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
