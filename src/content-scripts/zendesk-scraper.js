/**
 * Zendesk Ticket Scraper
 * Scrapes ticket data from Zendesk filter/view pages
 */

(function() {
  'use strict';

  console.log('[Zendesk Scraper] Content script loaded');
  console.log('[Zendesk Scraper] Current URL:', window.location.href);
  console.log('[Zendesk Scraper] Hostname:', window.location.hostname);
  console.log('[Zendesk Scraper] Pathname:', window.location.pathname);

  // Check if we're on a Zendesk filter page
  function isZendeskFilterPage() {
    const isCorrectHost = window.location.hostname === 'socrata.zendesk.com';
    const hasFilterPath = window.location.pathname.includes('/agent/filters/');
    console.log('[Zendesk Scraper] Host check:', isCorrectHost, 'Path check:', hasFilterPath);
    return isCorrectHost && hasFilterPath;
  }

  // Extract ticket data from table rows
  function scrapeTickets() {
    const tickets = [];
    const tableBody = document.querySelector('tbody[data-test-id="generic-table-body"]');

    if (!tableBody) {
      console.log('[Zendesk Scraper] Ticket table not found');
      return tickets;
    }

    // Get all ticket rows (not group headers)
    // Try multiple selectors to be more robust
    let rows = tableBody.querySelectorAll('tr[data-test-id="generic-table-row"]');

    if (rows.length === 0) {
      console.log('[Zendesk Scraper] No rows with data-test-id, trying alternative selectors...');
      // Try getting all tr elements that aren't group rows
      rows = tableBody.querySelectorAll('tr:not([data-test-id="generic-table-rows-group-by"])');
      console.log(`[Zendesk Scraper] Found ${rows.length} rows with alternative selector`);
    } else {
      console.log(`[Zendesk Scraper] Found ${rows.length} ticket rows`);
    }

    // Debug: log the table structure
    console.log('[Zendesk Scraper] Table body HTML sample:', tableBody.innerHTML.substring(0, 500));

    rows.forEach((row, index) => {
      try {
        // Skip group header rows
        if (row.getAttribute('data-test-id') === 'generic-table-rows-group-by') {
          console.log(`[Zendesk Scraper] Skipping group header row ${index}`);
          return;
        }

        // Extract ticket ID from the ID cell; views without an ID column fall back to the subject link (tickets/<id>)
        const idCell = row.querySelector('td[data-test-id="generic-table-cells-id"]');
        const linkHref = row.querySelector('td[data-test-id="ticket-table-cells-subject"] a')?.getAttribute('href');
        const ticketId = idCell?.textContent?.trim().replace('#', '') || linkHref?.match(/tickets\/(\d+)/)?.[1];

        console.log(`[Zendesk Scraper] Row ${index}: ticketId = ${ticketId}`);

        if (!ticketId) {
          console.log(`[Zendesk Scraper] Row ${index}: No ticket ID found, skipping`);
          return;
        }

        // Extract subject and URL
        const subjectCell = row.querySelector('td[data-test-id="ticket-table-cells-subject"] a');
        const subject = subjectCell?.textContent?.trim();
        const href = subjectCell?.getAttribute('href');
        const url = href ? `https://socrata.zendesk.com/agent/${href}` : '';

        // Extract status from badge
        const statusBadge = row.querySelector('td[data-test-id="ticket-table-cells-status"] span[aria-label]');
        const status = statusBadge?.getAttribute('aria-label') || 'unknown';

        // Extract requester
        const requesterCell = row.querySelector('td[aria-label]');
        const requester = requesterCell?.getAttribute('aria-label') || '';

        // Extract requested date
        const dateCell = row.querySelector('td[data-test-id="generic-table-cells-date"] time');
        const requested = dateCell?.textContent?.trim() || '';
        const requestedTimestamp = dateCell?.getAttribute('datetime')
          ? new Date(dateCell.getAttribute('datetime')).getTime()
          : Date.now();

        // Extract organization (may be empty)
        const orgCells = row.querySelectorAll('td[aria-label]');
        let organization = null;
        if (orgCells.length > 1) {
          organization = orgCells[1]?.getAttribute('aria-label') || null;
        }

        // Extract assignee
        const assigneeCell = row.querySelector('td[data-test-id="ticket-table-cells-assignee"]');
        const assignee = assigneeCell?.textContent?.trim() || 'Unassigned';

        const ticket = {
          ticketId,
          subject,
          status,
          requester,
          organization,
          assignee,
          requested,
          requestedTimestamp,
          url,
          lastScraped: Date.now()
        };

        console.log(`[Zendesk Scraper] Parsed ticket #${ticketId}:`, ticket);
        tickets.push(ticket);
      } catch (err) {
        console.error(`[Zendesk Scraper] Error parsing row ${index}:`, err);
      }
    });

    console.log(`[Zendesk Scraper] Successfully scraped ${tickets.length} tickets`);
    return tickets;
  }

  // Save tickets to storage
  async function saveTickets(tickets) {
    try {
      await chrome.storage.local.set({ zendeskTicketList: tickets });
      console.log(`[Zendesk Scraper] Saved ${tickets.length} tickets to storage`);

      // Show notification
      showNotification(`Updated ${tickets.length} Zendesk tickets`);
    } catch (err) {
      console.error('[Zendesk Scraper] Error saving tickets:', err);
    }
  }

  // Show notification to user
  function showNotification(message) {
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #17494D;
      color: white;
      padding: 12px 20px;
      border-radius: 4px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      z-index: 10000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
      font-size: 14px;
    `;
    notification.textContent = `✓ ${message}`;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.opacity = '0';
      notification.style.transition = 'opacity 0.3s';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  // Auto-scrape on page load
  function autoScrape() {
    console.log('[Zendesk Scraper] autoScrape called');

    if (!isZendeskFilterPage()) {
      console.log('[Zendesk Scraper] Not a filter page, skipping scrape');
      return;
    }

    console.log('[Zendesk Scraper] Filter page detected! Starting to watch for table...');

    // Check if table already exists
    const existingTable = document.querySelector('tbody[data-test-id="generic-table-body"]');
    if (existingTable) {
      console.log('[Zendesk Scraper] Table already exists, scraping immediately...');
      const tickets = scrapeTickets();
      if (tickets.length > 0) {
        saveTickets(tickets);
      } else {
        console.log('[Zendesk Scraper] No tickets found in existing table');
      }
      return;
    }

    // Wait for table to load
    console.log('[Zendesk Scraper] Table not found yet, setting up observer...');
    const observer = new MutationObserver((mutations, obs) => {
      const tableBody = document.querySelector('tbody[data-test-id="generic-table-body"]');
      if (tableBody) {
        console.log('[Zendesk Scraper] Table appeared! Waiting 1 second for rows to render...');
        obs.disconnect();

        // Wait a bit for rows to fully render
        setTimeout(() => {
          console.log('[Zendesk Scraper] Now scraping tickets...');
          const tickets = scrapeTickets();
          if (tickets.length > 0) {
            saveTickets(tickets);
          } else {
            console.log('[Zendesk Scraper] No tickets found after table appeared');
          }
        }, 1000);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    // Timeout after 15 seconds
    setTimeout(() => {
      console.log('[Zendesk Scraper] Observer timeout reached');
      observer.disconnect();
    }, 15000);
  }

  // Run on page load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoScrape);
  } else {
    autoScrape();
  }

})();
