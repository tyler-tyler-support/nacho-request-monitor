import { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from './useRedux';
import { setLogs, setCurrentDomain, setAvailableDomains, selectLogs, selectLogStats, selectAvailableDomains } from '../store/slices/logsSlice';
import type { LogEntry } from '@shared/types';

/** Tells the service worker this host's logs were viewed, which clears its toolbar badge. */
export const markSeen = (domain: string) =>
  chrome.storage.local.set({ [`lastSeen:${domain}`]: Date.now() }).catch(() => undefined);

export function useLogs() {
  const dispatch = useAppDispatch();
  const rawLogs = useAppSelector(selectLogs);
  const stats = useAppSelector(selectLogStats);
  const currentDomain = useAppSelector((state) => state.logs.currentDomain);
  const availableDomains = useAppSelector(selectAvailableDomains);
  // False until the first domain lookup settles, so the UI can tell "still loading" from "no domain".
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const loadAvailableDomains = async () => {
      // Get all storage keys
      const allStorage = await chrome.storage.local.get(null);
      const domainsWithLogs = Object.keys(allStorage)
        .filter(key => key.startsWith('logs:'))
        .map(key => key.replace('logs:', ''))
        .filter(domain => {
          const logs: LogEntry[] = allStorage[`logs:${domain}`] || [];
          return logs.length > 0;
        });

      // Get all open tabs
      const tabs = await chrome.tabs.query({});
      const activeTabDomains = new Set<string>();

      for (const tab of tabs) {
        if (tab.url) {
          try {
            const url = new URL(tab.url);
            const domain = url.hostname.toLowerCase();
            activeTabDomains.add(domain);
          } catch (e) {
            // Ignore invalid URLs
          }
        }
      }

      // Only include domains that have both logs AND an active tab
      const activeDomains = domainsWithLogs.filter(domain =>
        activeTabDomains.has(domain)
      );

      dispatch(setAvailableDomains(activeDomains));

      // Always check the currently active tab and use its domain if it has logs
      const activeTabsInWindow = await chrome.tabs.query({ active: true, currentWindow: true });
      let targetDomain: string | null = null;

      if (activeTabsInWindow[0]?.url) {
        try {
          const url = new URL(activeTabsInWindow[0].url);
          const domain = url.hostname.toLowerCase();

          // Use active tab's domain if it has logs
          if (activeDomains.includes(domain)) {
            targetDomain = domain;
          }
        } catch (e) {
          // Ignore invalid URLs
        }
      }

      // If no active tab with logs, use first available domain
      if (!targetDomain && activeDomains.length > 0) {
        targetDomain = activeDomains[0];
      }

      // Set the target domain and load its logs
      if (targetDomain) {
        dispatch(setCurrentDomain(targetDomain));
        const result = await chrome.storage.local.get(`logs:${targetDomain}`);
        const logs: LogEntry[] = result[`logs:${targetDomain}`] || [];
        dispatch(setLogs(logs));
        markSeen(targetDomain);
      }
    };

    loadAvailableDomains()
      .catch((e) => console.error('Failed to load domains:', e))
      .finally(() => setLoaded(true));
  }, [dispatch]);

  // Listen for storage changes - separate effect to access latest currentDomain
  useEffect(() => {
    const handleStorageChange = async (changes: { [key: string]: chrome.storage.StorageChange }) => {
      // Check if any logs: key changed
      const hasLogsChange = Object.keys(changes).some(key => key.startsWith('logs:'));

      if (hasLogsChange) {
        // Refresh available domains
        const allStorage = await chrome.storage.local.get(null);
        const domainsWithLogs = Object.keys(allStorage)
          .filter(key => key.startsWith('logs:'))
          .map(key => key.replace('logs:', ''))
          .filter(domain => {
            const logs: LogEntry[] = allStorage[`logs:${domain}`] || [];
            return logs.length > 0;
          });

        // Get all open tabs
        const tabs = await chrome.tabs.query({});
        const activeTabDomains = new Set<string>();

        for (const tab of tabs) {
          if (tab.url) {
            try {
              const url = new URL(tab.url);
              const domain = url.hostname.toLowerCase();
              activeTabDomains.add(domain);
            } catch (e) {
              // Ignore invalid URLs
            }
          }
        }

        // Only include domains that have both logs AND an active tab
        const activeDomains = domainsWithLogs.filter(domain =>
          activeTabDomains.has(domain)
        );

        dispatch(setAvailableDomains(activeDomains));
      }

      if (!currentDomain) return;

      const storageKey = `logs:${currentDomain}`;

      if (changes[storageKey]) {
        const newLogs: LogEntry[] = changes[storageKey].newValue || [];
        dispatch(setLogs(newLogs));
        markSeen(currentDomain);
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    // Listen for tab changes to update available domains
    const handleTabChange = async () => {
      // Refresh available domains when tabs change
      const allStorage = await chrome.storage.local.get(null);
      const domainsWithLogs = Object.keys(allStorage)
        .filter(key => key.startsWith('logs:'))
        .map(key => key.replace('logs:', ''))
        .filter(domain => {
          const logs: LogEntry[] = allStorage[`logs:${domain}`] || [];
          return logs.length > 0;
        });

      const tabs = await chrome.tabs.query({});
      const activeTabDomains = new Set<string>();

      for (const tab of tabs) {
        if (tab.url) {
          try {
            const url = new URL(tab.url);
            const domain = url.hostname.toLowerCase();
            activeTabDomains.add(domain);
          } catch (e) {
            // Ignore invalid URLs
          }
        }
      }

      const activeDomains = domainsWithLogs.filter(domain =>
        activeTabDomains.has(domain)
      );

      dispatch(setAvailableDomains(activeDomains));
    };

    // Listen for window/tab activation to switch to active tab's domain
    const handleTabActivation = async () => {
      const activeTabsInWindow = await chrome.tabs.query({ active: true, currentWindow: true });

      if (activeTabsInWindow[0]?.url) {
        try {
          const url = new URL(activeTabsInWindow[0].url);
          const domain = url.hostname.toLowerCase();

          // Get current available domains
          const allStorage = await chrome.storage.local.get(null);
          const domainsWithLogs = Object.keys(allStorage)
            .filter(key => key.startsWith('logs:'))
            .map(key => key.replace('logs:', ''))
            .filter(d => {
              const logs: LogEntry[] = allStorage[`logs:${d}`] || [];
              return logs.length > 0;
            });

          const tabs = await chrome.tabs.query({});
          const activeTabDomains = new Set<string>();

          for (const tab of tabs) {
            if (tab.url) {
              try {
                const tabUrl = new URL(tab.url);
                activeTabDomains.add(tabUrl.hostname.toLowerCase());
              } catch (e) {
                // Ignore
              }
            }
          }

          const activeDomains = domainsWithLogs.filter(d => activeTabDomains.has(d));

          // Switch to active tab's domain if it has logs
          if (activeDomains.includes(domain) && currentDomain !== domain) {
            dispatch(setCurrentDomain(domain));
            const result = await chrome.storage.local.get(`logs:${domain}`);
            const logs: LogEntry[] = result[`logs:${domain}`] || [];
            dispatch(setLogs(logs));
            markSeen(domain);
          }
        } catch (e) {
          // Ignore invalid URLs
        }
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    chrome.tabs.onRemoved.addListener(handleTabChange);
    chrome.tabs.onUpdated.addListener(handleTabChange);
    chrome.tabs.onCreated.addListener(handleTabChange);
    chrome.tabs.onActivated.addListener(handleTabActivation);
    chrome.windows.onFocusChanged.addListener(handleTabActivation);

    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange);
      chrome.tabs.onRemoved.removeListener(handleTabChange);
      chrome.tabs.onUpdated.removeListener(handleTabChange);
      chrome.tabs.onCreated.removeListener(handleTabChange);
      chrome.tabs.onActivated.removeListener(handleTabActivation);
      chrome.windows.onFocusChanged.removeListener(handleTabActivation);
    };
  }, [dispatch, currentDomain]);

  return {
    logs: rawLogs,
    stats,
    currentDomain,
    availableDomains,
    loaded,
  };
}
