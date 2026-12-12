import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { Card } from './ui/Card';

interface TechItem {
  name: string;
  why: string;
}

interface FeatureGroup {
  title: string;
  items: string[];
}

interface TodoGroup {
  title: string;
  items: string[];
}

const TECH_STACK: TechItem[] = [
  { name: 'TypeScript 5', why: 'Type safety across background, popup, and shared code' },
  { name: 'React 18', why: 'Component-based popup UI' },
  { name: 'Redux Toolkit', why: 'Centralized log state with memoized selectors' },
  { name: 'Tailwind CSS', why: 'Utility-first styling, CSS-variable-driven theming' },
  { name: 'Webpack 5', why: 'Bundles background + popup entry points, copies manifest & content scripts' },
  { name: 'Jest + React Testing Library', why: 'Unit and component tests' },
  { name: 'date-fns', why: 'Date and duration formatting' },
  { name: 'lucide-react', why: 'Icon set used throughout the popup' },
  { name: 'Recharts', why: 'Dashboard charts (bar, area, pie)' },
  { name: 'Chrome Extension Manifest V3', why: 'Service worker background + content scripts' },
];

const IMPLEMENTED: FeatureGroup[] = [
  {
    title: 'Request Monitoring',
    items: [
      'Background service worker captures responses with X-Socrata-RequestId',
      'Request duration tracking and session/CSRF cookie capture',
      'Per-domain log storage with retention-based auto-pruning',
      'Requests table with sorting, status/method/URL filtering, and domain switcher',
      'Duration and timeline graphs',
    ],
  },
  {
    title: 'Cases & Integrations',
    items: [
      'Dynamics CRM case scraping via content script',
      'Zendesk ticket scraping via content script',
      'Direct Socrata SODA API case feed with scheduled refresh',
      'Unified Cases tab merging all three sources with grouping, filtering, and staleness indicators',
    ],
  },
  {
    title: 'Developer Tools',
    items: [
      'API Explorer for ad-hoc requests',
      'API Troubleshooting presets for internal endpoints',
      'DCAT-US Schema v1.1 validator',
      'Dataset lister via the Socrata Discovery API',
    ],
  },
  {
    title: 'Popup Platform',
    items: [
      'Dashboard with case/trend charts',
      'Theming system with curated palettes plus a custom theme builder',
      'Cookie footer for quick session/CSRF copy and clearing',
      'Live system status indicator (status.socrata.com)',
      'KB auto sign-in content script',
      'JSON log import',
    ],
  },
];

const REMAINING: TodoGroup[] = [
  {
    title: 'Ported from the original extension, not yet done here',
    items: [
      'Options page / UI for editing the domain denylist and retention days',
      'Export logs to JSON or CSV',
      'Badge counter for unseen errors on the extension icon',
      'Sumo Logic integration (credentials UI, proxy server, log deep-link)',
      'Calendar tab (Power Automate calendar sync) — currently a placeholder',
      'Automate tab (Power Automate workflow sync) — currently a placeholder',
    ],
  },
  {
    title: 'Tech debt / cleanup',
    items: [
      'Remove RequestTable.tsx — dead code, superseded by RequestsView.tsx',
      'Wire up or remove the background mergeCaseData message handler (currently a no-op)',
      'Fix the failing Cases.test.tsx suite (ambiguous combobox queries)',
      'Reconcile RequestMonitor.ts with the duplicate parsing logic inline in background.ts',
    ],
  },
];

export const Roadmap: React.FC = () => {
  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-semibold mb-2">Roadmap</h2>
        <p className="text-sm text-muted-foreground">
          This extension is an in-progress TypeScript/React rewrite of the original vanilla-JS
          Nacho Request. This page tracks what's built, what it's built with, and what's still
          left to port or clean up.
        </p>
      </div>

      {/* Tech Stack */}
      <Card padding="lg" className="block">
        <h3 className="text-sm font-bold uppercase tracking-wider mb-4">Tech Stack</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {TECH_STACK.map((tech) => (
            <div key={tech.name} className="flex items-start gap-3 p-3 border rounded-md">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{tech.name}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{tech.why}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Implemented Features */}
      <Card padding="lg" className="block">
        <h3 className="text-sm font-bold uppercase tracking-wider mb-4">
          Implemented Features
        </h3>
        <div className="space-y-6">
          {IMPLEMENTED.map((group) => (
            <div key={group.title}>
              <h4 className="text-sm font-semibold mb-3">{group.title}</h4>
              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm">
                    <CheckCircle2
                      size={16}
                      className="flex-shrink-0 mt-0.5 text-green-600 dark:text-green-400"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      {/* Remaining Work */}
      <Card padding="lg" className="block">
        <h3 className="text-sm font-bold uppercase tracking-wider mb-4">
          Remaining Work
        </h3>
        <div className="space-y-6">
          {REMAINING.map((group) => (
            <div key={group.title}>
              <h4 className="text-sm font-semibold mb-3">{group.title}</h4>
              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm">
                    <Circle
                      size={16}
                      className="flex-shrink-0 mt-0.5 text-muted-foreground"
                    />
                    <span className="text-muted-foreground">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
