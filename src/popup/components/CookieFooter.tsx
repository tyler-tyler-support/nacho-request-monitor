import React, { useEffect, useState } from 'react';
import { Lock, Shield, Trash2, Copy, Check } from 'lucide-react';
import { Button } from './ui/Button';
import { IconButton } from './ui/IconButton';

interface CookieData {
  session: string | null;
  csrf: string | null;
  sessionIsNew: boolean;
  csrfIsNew: boolean;
}

interface CookieFooterProps {
  compact?: boolean;
}

export const CookieFooter: React.FC<CookieFooterProps> = ({ compact = false }) => {
  const [cookieData, setCookieData] = useState<CookieData>({
    session: null,
    csrf: null,
    sessionIsNew: false,
    csrfIsNew: false,
  });
  const [copiedItem, setCopiedItem] = useState<'session' | 'csrf' | null>(null);
  const [clearStatus, setClearStatus] = useState<'idle' | 'success' | 'none'>('idle');

  useEffect(() => {
    updateCookieData();

    // Update periodically
    const interval = setInterval(updateCookieData, 5000);
    return () => clearInterval(interval);
  }, []);

  const updateCookieData = async () => {
    try {
      const allStorage = await chrome.storage.local.get(null);

      let mostRecentSession: string | null = null;
      let mostRecentSessionTime = 0;
      let mostRecentCsrf: string | null = null;
      let mostRecentCsrfTime = 0;

      // Search through all domains' logs
      for (const [key, value] of Object.entries(allStorage)) {
        if (!key.startsWith('logs:')) continue;

        const rows = value as any[];

        for (const row of rows) {
          if (row.sessionCookie && row.ts > mostRecentSessionTime) {
            mostRecentSession = row.sessionCookie;
            mostRecentSessionTime = row.ts;
          }
          if (row.csrfToken && row.ts > mostRecentCsrfTime) {
            mostRecentCsrf = row.csrfToken;
            mostRecentCsrfTime = row.ts;
          }
        }
      }

      // Get previously seen values
      const seenValues = await chrome.storage.local.get(['lastSeenSession', 'lastSeenCsrf']);
      const lastSeenSession = seenValues.lastSeenSession || null;
      const lastSeenCsrf = seenValues.lastSeenCsrf || null;

      const sessionIsNew = mostRecentSession !== null && mostRecentSession !== lastSeenSession && lastSeenSession !== null;
      const csrfIsNew = mostRecentCsrf !== null && mostRecentCsrf !== lastSeenCsrf && lastSeenCsrf !== null;

      setCookieData({
        session: mostRecentSession,
        csrf: mostRecentCsrf,
        sessionIsNew,
        csrfIsNew,
      });

      // First value ever seen becomes the baseline. A changed value stays marked as new until it is copied.
      if (mostRecentSession !== null && lastSeenSession === null) {
        await chrome.storage.local.set({ lastSeenSession: mostRecentSession });
      }
      if (mostRecentCsrf !== null && lastSeenCsrf === null) {
        await chrome.storage.local.set({ lastSeenCsrf: mostRecentCsrf });
      }
    } catch (error) {
      console.error('Error updating cookie data:', error);
    }
  };

  const copyToClipboard = async (type: 'session' | 'csrf') => {
    const value = type === 'session' ? cookieData.session : cookieData.csrf;
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
      setCopiedItem(type);
      setTimeout(() => setCopiedItem(null), 2000);

      // Mark as seen (remove new indicator)
      if (type === 'session' && cookieData.sessionIsNew) {
        await chrome.storage.local.set({ lastSeenSession: value });
        setCookieData(prev => ({ ...prev, sessionIsNew: false }));
      } else if (type === 'csrf' && cookieData.csrfIsNew) {
        await chrome.storage.local.set({ lastSeenCsrf: value });
        setCookieData(prev => ({ ...prev, csrfIsNew: false }));
      }
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  const clearCookies = async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.url) return;

      const url = new URL(tab.url);
      const domain = url.hostname;

      const cookies = await chrome.cookies.getAll({ domain });

      if (cookies.length === 0) {
        setClearStatus('none');
        setTimeout(() => setClearStatus('idle'), 2000);
        return;
      }

      // Delete all cookies
      for (const cookie of cookies) {
        const protocol = cookie.secure ? 'https:' : 'http:';
        await chrome.cookies.remove({
          url: `${protocol}//${cookie.domain}${cookie.path}`,
          name: cookie.name,
        });
      }

      setClearStatus('success');
      setTimeout(() => setClearStatus('idle'), 2000);

      // Refresh cookie data
      updateCookieData();
    } catch (error) {
      console.error('Error clearing cookies:', error);
    }
  };

  if (compact) {
    return (
      <div className="p-2 border-t border-border bg-card flex flex-col items-center gap-2">
        {/* Session Cookie */}
        <div className={cookieData.sessionIsNew ? 'rounded bg-primary/10 border border-primary/20' : ''}>
          <IconButton
            label={cookieData.session ? `Session: ${cookieData.session}\nClick to copy` : 'No session cookie found'}
            onClick={() => copyToClipboard('session')}
            disabled={!cookieData.session}
          >
            {copiedItem === 'session' ? (
              <Check size={14} className="text-green-600" />
            ) : (
              <Lock size={14} className="text-muted-foreground" />
            )}
          </IconButton>
        </div>

        {/* CSRF Token */}
        <div className={cookieData.csrfIsNew ? 'rounded bg-primary/10 border border-primary/20' : ''}>
          <IconButton
            label={cookieData.csrf ? `CSRF: ${cookieData.csrf}\nClick to copy` : 'No CSRF token found'}
            onClick={() => copyToClipboard('csrf')}
            disabled={!cookieData.csrf}
          >
            {copiedItem === 'csrf' ? (
              <Check size={14} className="text-green-600" />
            ) : (
              <Shield size={14} className="text-muted-foreground" />
            )}
          </IconButton>
        </div>

        {/* Clear Cookies Button */}
        <IconButton
          theme="error"
          variant="outlined"
          label={clearStatus === 'success' ? 'Cookies Cleared' : clearStatus === 'none' ? 'No Cookies Found' : 'Clear cookies for current tab'}
          onClick={clearCookies}
          disabled={clearStatus !== 'idle'}
        >
          {clearStatus === 'success' || clearStatus === 'none' ? (
            <Check size={14} />
          ) : (
            <Trash2 size={14} />
          )}
        </IconButton>
      </div>
    );
  }

  return (
    <div className="p-3 border-t border-border bg-card">
      {/* Cookie Values */}
      <div className="space-y-2 mb-3">
        {/* Session Cookie */}
        <div className={cookieData.sessionIsNew ? 'rounded bg-primary/10 border border-primary/20' : ''}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => copyToClipboard('session')}
            disabled={!cookieData.session}
            title={cookieData.session ? 'Click to copy' : 'No session cookie found'}
            className="w-full"
          >
            <span className="w-full flex items-center gap-2 text-xs">
          <Lock size={11} className="flex-shrink-0 text-muted-foreground" />
          <span className="font-medium text-muted-foreground min-w-[45px]">Session:</span>
          <span className="font-mono truncate flex-1 text-left text-foreground">
            {cookieData.session || '—'}
          </span>
          {copiedItem === 'session' ? (
            <Check size={12} className="flex-shrink-0 text-green-600" />
          ) : cookieData.session ? (
            <Copy size={11} className="flex-shrink-0 text-muted-foreground" />
          ) : null}
            </span>
          </Button>
        </div>

        {/* CSRF Token */}
        <div className={cookieData.csrfIsNew ? 'rounded bg-primary/10 border border-primary/20' : ''}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => copyToClipboard('csrf')}
            disabled={!cookieData.csrf}
            title={cookieData.csrf ? 'Click to copy' : 'No CSRF token found'}
            className="w-full"
          >
            <span className="w-full flex items-center gap-2 text-xs">
          <Shield size={11} className="flex-shrink-0 text-muted-foreground" />
          <span className="font-medium text-muted-foreground min-w-[45px]">CSRF:</span>
          <span className="font-mono truncate flex-1 text-left text-foreground">
            {cookieData.csrf || '—'}
          </span>
          {copiedItem === 'csrf' ? (
            <Check size={12} className="flex-shrink-0 text-green-600" />
          ) : cookieData.csrf ? (
            <Copy size={11} className="flex-shrink-0 text-muted-foreground" />
          ) : null}
            </span>
          </Button>
        </div>
      </div>

      {/* Clear Cookies Button */}
      <Button
        variant="destructive"
        size="sm"
        onClick={clearCookies}
        disabled={clearStatus !== 'idle'}
        title="Clear cookies for current tab"
        className="w-full"
      >
        <span className="flex items-center justify-center gap-2">
        {clearStatus === 'success' ? (
          <>
            <Check size={12} />
            Cookies Cleared
          </>
        ) : clearStatus === 'none' ? (
          <>
            No Cookies Found
          </>
        ) : (
          <>
            <Trash2 size={12} />
            Clear Cookies
          </>
        )}
        </span>
      </Button>
    </div>
  );
};
