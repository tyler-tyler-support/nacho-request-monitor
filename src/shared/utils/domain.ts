/**
 * Extract hostname from a URL
 */
export function getDomainFromUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch {
    return '';
  }
}

/**
 * Get root domain (remove subdomains)
 */
export function getRootDomain(hostname: string): string {
  const parts = hostname.split('.');

  // Handle special cases like .co.uk
  if (parts.length >= 3 && parts[parts.length - 2].length <= 3) {
    return parts.slice(-3).join('.');
  }

  // Standard case: last two parts
  if (parts.length >= 2) {
    return parts.slice(-2).join('.');
  }

  return hostname;
}

/**
 * Check if two URLs are from the same domain
 */
export function isSameDomain(url1: string, url2: string): boolean {
  const domain1 = getDomainFromUrl(url1);
  const domain2 = getDomainFromUrl(url2);
  return domain1 === domain2 && domain1 !== '';
}

/**
 * Normalizes user input (a hostname or a pasted URL) to a lower-case hostname for the capture denylist.
 * Returns null when it isn't a valid hostname.
 */
export function normalizeHostname(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, ''); // scheme
  s = s.split(/[/?#]/)[0]; // path, query, fragment
  s = s.replace(/:\d+$/, ''); // port
  if (!s || s.length > 253) return null;
  const valid = s.split('.').every((label) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
  return valid ? s : null;
}
