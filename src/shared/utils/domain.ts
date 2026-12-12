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
