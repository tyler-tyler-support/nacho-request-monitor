import React, { useState } from 'react';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';
import { Card } from './ui/Card';
import { Disclosure } from './ui/Disclosure';

interface DCATValidationResult {
  valid: boolean;
  errors: string[];
  datasetCount: number;
  datasets: Array<{
    index: number;
    title: string;
    json: any;
  }>;
  source?: string;
}

interface Dataset {
  resource: {
    id: string;
    name: string;
    description: string;
    type: string;
  };
  link: string;
}

export const Tools: React.FC = () => {
  const [dcatExpanded, setDcatExpanded] = useState(false);
  const [listerExpanded, setListerExpanded] = useState(false);

  // DCAT Validator state
  const [dcatUrl, setDcatUrl] = useState('');
  const [dcatLoading, setDcatLoading] = useState(false);
  const [dcatResults, setDcatResults] = useState<DCATValidationResult[]>([]);

  // Dataset Lister state
  const [listerDomain, setListerDomain] = useState('');
  const [listerLoading, setListerLoading] = useState(false);
  const [listerResults, setListerResults] = useState<Dataset[]>([]);
  const [listerError, setListerError] = useState<string | null>(null);

  const validateDCATData = (data: any): Omit<DCATValidationResult, 'source'> => {
    const errors: string[] = [];
    const datasets: Array<{ index: number; title: string; json: any }> = [];

    if (!data || typeof data !== 'object') {
      return {
        valid: false,
        errors: ['Data must be a JSON object'],
        datasetCount: 0,
        datasets: []
      };
    }

    // Validate catalog level
    if (!data.conformsTo) {
      errors.push('Catalog: Missing required field "conformsTo"');
    } else if (data.conformsTo !== 'https://project-open-data.cio.gov/v1.1/schema') {
      errors.push(`Catalog: Invalid conformsTo value. Expected "https://project-open-data.cio.gov/v1.1/schema"`);
    }

    if (!data.dataset) {
      errors.push('Catalog: Missing required field "dataset"');
    } else if (!Array.isArray(data.dataset)) {
      errors.push('Catalog: Field "dataset" must be an array');
    } else if (data.dataset.length === 0) {
      errors.push('Catalog: Field "dataset" must contain at least one dataset');
    } else {
      // Validate each dataset
      data.dataset.forEach((dataset: any, i: number) => {
        datasets.push({
          index: i,
          title: dataset?.title || 'Untitled',
          json: dataset || {}
        });

        const prefix = `Dataset[${i}]`;
        const requiredFields = ['title', 'description', 'keyword', 'modified', 'publisher', 'contactPoint', 'identifier', 'accessLevel'];

        requiredFields.forEach(field => {
          if (!(field in dataset) || dataset[field] === null) {
            errors.push(`${prefix}: Missing required field "${field}"`);
          }
        });

        if (dataset.publisher && typeof dataset.publisher !== 'object') {
          errors.push(`${prefix}: Field "publisher" must be an object`);
        } else if (dataset.publisher && !dataset.publisher.name) {
          errors.push(`${prefix}: publisher.name is required`);
        }

        if (dataset.contactPoint && typeof dataset.contactPoint !== 'object') {
          errors.push(`${prefix}: Field "contactPoint" must be an object`);
        } else if (dataset.contactPoint) {
          if (!dataset.contactPoint.fn) {
            errors.push(`${prefix}: contactPoint.fn (full name) is required`);
          }
          if (!dataset.contactPoint.hasEmail) {
            errors.push(`${prefix}: contactPoint.hasEmail is required`);
          }
        }
      });
    }

    return {
      valid: errors.length === 0,
      errors,
      datasetCount: data.dataset ? data.dataset.length : 0,
      datasets
    };
  };

  const validateDCATURLs = async () => {
    const urls = dcatUrl
      .split(',')
      .map(url => url.trim())
      .filter(url => url.length > 0);

    if (urls.length === 0) {
      return;
    }

    setDcatLoading(true);
    setDcatResults([]);

    try {
      const results = await Promise.all(
        urls.map(async (url) => {
          try {
            const response = await fetch(url);
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            const data = await response.json();
            return {
              ...validateDCATData(data),
              source: url
            };
          } catch (error) {
            return {
              valid: false,
              errors: [`Failed to fetch: ${error instanceof Error ? error.message : 'Unknown error'}`],
              datasetCount: 0,
              datasets: [],
              source: url
            };
          }
        })
      );

      setDcatResults(results);
    } finally {
      setDcatLoading(false);
    }
  };

  const listDatasets = async () => {
    const input = listerDomain.trim();
    if (!input) {
      setListerError('Please enter a domain name');
      return;
    }

    // Clean domain input - remove protocol if present
    const domain = input.replace(/^https?:\/\//, '').replace(/\/$/, '');

    setListerLoading(true);
    setListerResults([]);
    setListerError(null);

    try {
      const url = `https://${domain}/api/catalog/v1?domains=${domain}&limit=10000&only=datasets`;
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const datasets = data.results || [];

      if (datasets.length === 0) {
        setListerError('No datasets found on this domain');
      } else {
        setListerResults(datasets);
      }
    } catch (error) {
      setListerError(`Failed to fetch: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setListerLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold mb-2">Developer Tools</h2>
        <p className="text-sm text-muted-foreground">Utilities for dataset validation and analysis</p>
      </div>

      {/* DCAT Validator */}
      <Card noPadding className="overflow-hidden">
        <Disclosure
          open={dcatExpanded}
          onToggle={() => setDcatExpanded(!dcatExpanded)}
          headerClassName="px-6 py-4"
          header={
            <div className="text-left">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold">DCAT-US Schema v1.1 Validator</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                Project Open Data
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Validates JSON data against the DCAT-US Schema v1.1 (Project Open Data Metadata Schema)
            </p>
          </div>
          }
        />

        {dcatExpanded && (
          <div className="px-6 pb-6 space-y-4">
            <p className="text-sm text-muted-foreground">
              Learn more at{' '}
              <a
                href="https://resources.data.gov/resources/dcat-us/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                resources.data.gov
              </a>
            </p>

            <div className="space-y-3">
              <div className="flex gap-2">
                <TextField
                  type="text"
                  value={dcatUrl}
                  onChange={(e) => setDcatUrl(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && validateDCATURLs()}
                  placeholder="https://example.gov/data.json"
                  hostClassName="flex-1"
                />
                <Button
                  onClick={validateDCATURLs}
                  disabled={dcatLoading || !dcatUrl}
                >
                  {dcatLoading ? 'Validating...' : 'Validate'}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Enter one or more URLs separated by commas
              </p>
            </div>

            {/* Results */}
            {dcatResults.length > 0 && (
              <div className="space-y-4 mt-6">
                {dcatResults.map((result, idx) => (
                  <Card key={idx} padding="sm" className="bg-muted/30">
                    {result.source && (
                      <div className="text-xs font-mono text-muted-foreground mb-2">
                        {result.source}
                      </div>
                    )}
                    <div className="flex items-center gap-2 mb-3">
                      <span
                        className={`px-3 py-1 rounded-md text-sm font-semibold ${
                          result.valid
                            ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                            : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                        }`}
                      >
                        {result.valid ? '✓ Valid' : '✗ Invalid'}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {result.datasetCount} dataset{result.datasetCount !== 1 ? 's' : ''}
                      </span>
                    </div>

                    {result.errors.length > 0 && (
                      <div className="space-y-1">
                        <h4 className="text-sm font-semibold text-red-600 dark:text-red-400 mb-2">
                          Errors ({result.errors.length})
                        </h4>
                        <div className="bg-red-50 dark:bg-red-950/20 rounded-md p-3 max-h-48 overflow-y-auto">
                          {result.errors.map((error, i) => (
                            <div key={i} className="text-xs font-mono text-red-700 dark:text-red-300 mb-1">
                              {error}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Dataset Lister */}
      <Card noPadding className="overflow-hidden">
        <Disclosure
          open={listerExpanded}
          onToggle={() => setListerExpanded(!listerExpanded)}
          headerClassName="px-6 py-4"
          header={
            <div className="text-left">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold">Dataset Lister</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                Domain Discovery
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Fetches and lists all datasets from a domain&apos;s data.json catalog
            </p>
          </div>
          }
        />

        {listerExpanded && (
          <div className="px-6 pb-6 space-y-4">
            <p className="text-sm text-muted-foreground">
              Enter a domain to retrieve all public datasets using the Socrata Discovery API
            </p>

            <div className="space-y-3">
              <div className="flex gap-2">
                <TextField
                  type="text"
                  value={listerDomain}
                  onChange={(e) => setListerDomain(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && listDatasets()}
                  placeholder="data.seattle.gov"
                  hostClassName="flex-1"
                />
                <Button
                  onClick={listDatasets}
                  disabled={listerLoading || !listerDomain}
                >
                  {listerLoading ? 'Fetching...' : 'List Datasets'}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Enter just the domain name (e.g., data.cityofchicago.org)
              </p>
            </div>

            {/* Results */}
            {listerError && (
              <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-md p-3">
                <p className="text-sm text-red-700 dark:text-red-300">{listerError}</p>
              </div>
            )}

            {listerResults.length > 0 && (
              <div className="space-y-3 mt-6">
                <h4 className="font-semibold">
                  Found {listerResults.length} dataset{listerResults.length !== 1 ? 's' : ''}
                </h4>
                <div className="border rounded-lg divide-y max-h-96 overflow-y-auto">
                  {listerResults.map((dataset, idx) => (
                    <div key={idx} className="p-4 hover:bg-muted/30 transition-colors">
                      <a
                        href={dataset.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-primary hover:underline mb-1 block"
                      >
                        {dataset.resource.name}
                      </a>
                      <p className="text-sm text-muted-foreground mb-2">
                        {dataset.resource.description || 'No description'}
                      </p>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded bg-muted font-mono">
                          {dataset.resource.id}
                        </span>
                        <span className="text-muted-foreground capitalize">
                          {dataset.resource.type}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
};
