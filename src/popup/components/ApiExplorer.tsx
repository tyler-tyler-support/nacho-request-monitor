import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { ApiTroubleshooting } from './ApiTroubleshooting';
import { JsonViewer } from './JsonViewer';
import { Button } from './ui/Button';
import { IconButton } from './ui/IconButton';
import { TextField } from './ui/TextField';
import { SelectField } from './ui/SelectField';
import { Card } from './ui/Card';
import { Badge } from './ui/Badge';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

export const ApiExplorer: React.FC = () => {
  const [url, setUrl] = useState('');
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [body, setBody] = useState('');
  const [response, setResponse] = useState<{
    status: number;
    statusText: string;
    headers: Record<string, string>;
    body: string;
    duration: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedRequestId, setCopiedRequestId] = useState(false);

  const sendRequest = async () => {
    if (!url) return;

    setLoading(true);
    const startTime = Date.now();

    try {
      const requestHeaders: Record<string, string> = {
        'Accept': 'application/json',
      };

      const options: RequestInit = {
        method,
        headers: requestHeaders,
      };

      if (method !== 'GET' && body) {
        options.body = body;
      }

      const res = await fetch(url, options);
      const duration = Date.now() - startTime;

      const responseHeaders: Record<string, string> = {};
      res.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      const responseBody = await res.text();

      const responseData = {
        status: res.status,
        statusText: res.statusText,
        headers: responseHeaders,
        body: responseBody,
        duration,
      };

      setResponse(responseData);
    } catch (error) {
      const errorResponse = {
        status: 0,
        statusText: 'Network Error',
        headers: {},
        body: error instanceof Error ? error.message : String(error),
        duration: Date.now() - startTime,
      };
      setResponse(errorResponse);
    } finally {
      setLoading(false);
    }
  };

  const copyRequestId = () => {
    if (response?.headers['x-socrata-requestid']) {
      navigator.clipboard.writeText(response.headers['x-socrata-requestid']);
      setCopiedRequestId(true);
      setTimeout(() => setCopiedRequestId(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Request Configuration */}
      <Card>
        <h2 className="text-2xl font-semibold mb-4">API Request</h2>

        {/* Method and URL */}
        <div className="flex gap-2 mb-4">
          <SelectField
            aria-label="HTTP method"
            value={method}
            onChange={(e) => setMethod(e.target.value as HttpMethod)}
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="DELETE">DELETE</option>
            <option value="PATCH">PATCH</option>
          </SelectField>
          <TextField
            type="text"
            aria-label="Request URL"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://api.example.com/endpoint"
            hostClassName="flex-1"
          />
          <Button onClick={sendRequest} disabled={loading || !url}>
            {loading ? 'Sending...' : 'Send'}
          </Button>
        </div>


        {/* Body (for POST/PUT/PATCH) */}
        {method !== 'GET' && method !== 'DELETE' && (
          <div className="mb-4">
            <h3 className="text-sm font-semibold mb-2">Request Body</h3>
            {React.createElement(
              'forge-text-field',
              { variant: 'outlined', class: 'block' },
              <textarea
                aria-label="Request body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder='{"key": "value"}'
                className="w-full font-mono text-sm min-h-[120px]"
              />
            )}
          </div>
        )}
      </Card>

      {/* Response */}
      {response && (
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-semibold">Response</h2>
            <div className="flex items-center gap-4 text-sm">
              <Badge variant={response.status >= 200 && response.status < 300 ? 'success' : response.status >= 400 ? 'error' : 'secondary'}>
                {response.status} {response.statusText}
              </Badge>
              <span className="text-muted-foreground">{response.duration}ms</span>
            </div>
          </div>

          {/* X-Socrata-RequestId */}
          {response.headers['x-socrata-requestid'] && (
            <div className="mb-4 p-3 bg-muted/50 rounded-md">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-muted-foreground uppercase">X-Socrata-RequestId</span>
                  <p className="font-mono text-sm mt-1">{response.headers['x-socrata-requestid']}</p>
                </div>
                <IconButton label="Copy Request ID" onClick={copyRequestId}>
                  {copiedRequestId ? (
                    <Check size={16} className="text-green-600" />
                  ) : (
                    <Copy size={16} className="text-muted-foreground" />
                  )}
                </IconButton>
              </div>
            </div>
          )}


          {/* Response Body */}
          <div>
            <h3 className="text-sm font-semibold mb-2">Response Body</h3>
            <div className="bg-muted/30 rounded-md p-3 max-h-[400px] overflow-auto">
              <JsonViewer data={response.body} />
            </div>
          </div>
        </Card>
      )}


      {/* API Troubleshooting Section */}
      <ApiTroubleshooting />
    </div>
  );
};
