import React from 'react';
import ReactJson from '@microlink/react-json-view';

interface JsonViewerProps {
  data: string;
}

export const JsonViewer: React.FC<JsonViewerProps> = ({ data }) => {
  // Try to parse JSON
  let jsonData: any;
  try {
    jsonData = JSON.parse(data);
  } catch {
    // If not valid JSON, display as plain text
    return (
      <pre className="text-xs font-mono whitespace-pre-wrap break-words text-muted-foreground">
        {data}
      </pre>
    );
  }

  // Theme driven by Forge tokens (which follow the active popup theme)
  const customTheme = {
    base00: 'transparent', // background
    base01: 'var(--forge-theme-surface-container-low)', // lighter background
    base02: 'var(--forge-theme-outline)', // selection
    base03: 'var(--forge-theme-text-medium)', // comments/muted
    base04: 'var(--forge-theme-text-medium)', // dark foreground
    base05: 'var(--forge-theme-on-surface)', // default foreground
    base06: 'var(--forge-theme-on-surface)', // light foreground
    base07: 'var(--forge-theme-on-surface)', // light background
    base08: 'var(--forge-theme-error)', // variables/null - red
    base09: 'hsl(30 80% 55%)', // numbers - amber
    base0A: 'hsl(45 90% 55%)', // classes/search - yellow
    base0B: 'hsl(142 76% 36%)', // strings - green
    base0C: 'hsl(197 71% 52%)', // regex - cyan
    base0D: 'hsl(217 71% 53%)', // functions/keys - blue
    base0E: 'hsl(281 79% 60%)', // keywords/booleans - purple
    base0F: 'var(--forge-theme-error)', // deprecated - red
  };

  return (
    <ReactJson
      src={jsonData}
      theme={customTheme}
      style={{
        backgroundColor: 'transparent',
        fontSize: '12px',
        fontFamily: 'monospace',
      }}
      displayDataTypes={false}
      displayObjectSize={false}
      enableClipboard={false}
      collapsed={2}
      collapseStringsAfterLength={100}
    />
  );
};
