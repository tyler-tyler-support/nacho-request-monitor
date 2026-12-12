// Dynamics CRM Helper - Auto-extract case information
// Runs on tylertech.crm.dynamics.com incident pages

(function() {
  'use strict';

  // Helper function to check if we're on a case list page
  function isCaseListPage() {
    const url = window.location.href;
    return url.includes('etn=incident') && url.includes('pagetype=entitylist');
  }

  // Helper function to check if we're on the "D&I Team Unassigned & Open Cases" dashboard
  // This dashboard shows a live, authoritative per-agent open ticket count in separate
  // sub-grids (e.g. "Q Brooke's D&I Tickets", "Elvin's Opens - all"), which is more
  // reliable than the Socrata feed (which requires a separate login and can go stale).
  function isOpenCasesDashboardPage() {
    const url = window.location.href;
    return url.includes('pagetype=dashboard') && url.includes('id=d201a642-6283-4f1d-81b7-da4b1685e698');
  }

  // Helper function to find the correct section container for a header
  function findSectionContainer(header) {
    let container = header.parentElement;
    while (container && container !== document.body) {
      if (container.tagName === 'SECTION') {
        const hasAriaLabel = container.hasAttribute('aria-label');
        const hasDataId = container.hasAttribute('data-id');
        const dataId = container.getAttribute('data-id');

        // We want the section with data-id that matches (e.g., "Details", not "form-sectionHeader-Details")
        if (hasAriaLabel && hasDataId && dataId && !dataId.startsWith('form-sectionHeader-')) {
          return container;
        }
      }
      container = container.parentElement;
    }
    return null;
  }

  // Hide/show automated timeline entries from CRM Admin users
  async function updateAutomatedEntriesVisibility(shouldHide) {
    const styleId = 'dynamics-hide-automated-timeline';
    const existingStyle = document.head.querySelector(`#${styleId}`);

    if (shouldHide) {
      if (!existingStyle) {
        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
          /* Hide timeline entries from CRM Admin users (automated system entries) */
          li[aria-label*="CRM Admin"],
          li[aria-label*="Crm admin"],
          li[aria-label*="from CRM Admin"] {
            display: none !important;
          }

          /* Also hide entries where the user link title contains "Crm admin" */
          li:has(a[title*="Crm admin"]) {
            display: none !important;
          }
        `;
        document.head.appendChild(style);
      }
    } else {
      if (existingStyle) {
        existingStyle.remove();
      }
    }
  }

  // Add style for Internal Support Note timeline entries
  function addInternalNoteStyles() {
    const styleId = 'dynamics-internal-note-style';
    if (!document.head.querySelector(`#${styleId}`)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        /* Highlight Internal Support Note timeline entries with darker floralwhite background */
        li[aria-label*="Internal Support Note"] div[id^="timeline_record_container"] {
          background-color: #fff4e6 !important;
        }
      `;
      document.head.appendChild(style);
    }
  }

  // Add Internal Support Note styles on load
  addInternalNoteStyles();

  // Add toggle button to timeline header
  async function addTimelineToggleButton() {
    // Find the Timeline header
    const timelineHeader = document.querySelector('h3[aria-label="Timeline"]');
    if (!timelineHeader) {
      console.log('[Dynamics Helper] Timeline header not found');
      return;
    }

    // Check if button already exists - if so, don't add another
    const existingButton = document.querySelector('.dynamics-timeline-toggle-btn');
    if (existingButton) {
      return;
    }

    // Get current setting
    const settings = await chrome.storage.sync.get('hideAutomatedTimelineEntries');
    const isHidden = settings.hideAutomatedTimelineEntries !== false; // Default to true (hidden)

    // Create toggle button
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'dynamics-timeline-toggle-btn';
    toggleBtn.setAttribute('type', 'button');
    toggleBtn.setAttribute('aria-label', isHidden ? 'Show automated entries' : 'Hide automated entries');
    toggleBtn.setAttribute('data-custom-control', 'nacho-timeline-toggle');
    toggleBtn.setAttribute('id', 'nacho-timeline-toggle-btn');
    toggleBtn.title = isHidden ? 'Show automated entries' : 'Hide automated entries';

    // Eye icon SVGs
    const eyeIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 5C5 5 1 12 1 12s4 7 11 7 11-7 11-7-4-7-11-7z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;

    const eyeOffIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24M10.73 5.08A11 11 0 0 1 12 5c7 0 11 7 11 7a19.3 19.3 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22M5.18 5.18A10.8 10.8 0 0 0 1 12s4 7 11 7a10.99 10.99 0 0 0 6.82-2.33" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;

    toggleBtn.innerHTML = isHidden ? eyeOffIcon : eyeIcon;

    // Add styles
    const style = document.createElement('style');
    style.id = 'dynamics-timeline-toggle-style';
    style.textContent = `
      .dynamics-timeline-toggle-btn,
      .dynamics-timeline-reply-btn {
        display: inline-flex !important;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        min-width: 32px;
        min-height: 32px;
        margin-left: 12px;
        padding: 6px;
        background: transparent;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        transition: all 0.2s ease;
        color: #605e5c;
        vertical-align: middle;
        flex-shrink: 0;
        position: relative;
        z-index: 100;
      }

      .dynamics-timeline-toggle-btn:hover,
      .dynamics-timeline-reply-btn:hover {
        background: #f3f2f1;
        color: #323130;
      }

      .dynamics-timeline-toggle-btn:active,
      .dynamics-timeline-reply-btn:active {
        background: #edebe9;
      }

      .dynamics-timeline-toggle-btn svg,
      .dynamics-timeline-reply-btn svg {
        display: block;
        width: 20px;
        height: 20px;
      }
    `;

    if (!document.head.querySelector('#dynamics-timeline-toggle-style')) {
      document.head.appendChild(style);
    }

    // Add click handler
    toggleBtn.addEventListener('click', async () => {
      const currentSettings = await chrome.storage.sync.get('hideAutomatedTimelineEntries');
      const currentlyHidden = currentSettings.hideAutomatedTimelineEntries !== false;
      const newState = !currentlyHidden;

      // Update storage
      await chrome.storage.sync.set({ hideAutomatedTimelineEntries: newState });

      // Update UI
      toggleBtn.innerHTML = newState ? eyeOffIcon : eyeIcon;
      toggleBtn.setAttribute('aria-label', newState ? 'Show automated entries' : 'Hide automated entries');
      toggleBtn.title = newState ? 'Show automated entries' : 'Hide automated entries';

      // Update visibility
      await updateAutomatedEntriesVisibility(newState);
    });

    // Create reply all button
    const replyBtn = document.createElement('button');
    replyBtn.className = 'dynamics-timeline-reply-btn';
    replyBtn.setAttribute('type', 'button');
    replyBtn.setAttribute('aria-label', 'Reply to all timeline messages');
    replyBtn.setAttribute('data-custom-control', 'nacho-timeline-reply');
    replyBtn.title = 'Reply to all timeline messages';
    replyBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 512 512" fill="none" stroke="currentColor" stroke-width="30">
        <path d="M8.309 189.836L184.313 37.851C199.719 24.546 224 35.347 224 56.015v80.053c160.629 1.839 288 34.032 288 186.258 0 61.441-39.581 122.309-83.333 154.132-13.653 9.931-33.111-2.533-28.077-18.631 45.344-145.012-21.507-183.51-176.59-185.742V360c0 20.7-24.3 31.453-39.687 18.164l-176.004-152c-11.071-9.562-11.086-26.753 0-36.328z" fill="currentColor" stroke="none"/>
      </svg>
    `;

    // Add reply button click handler
    replyBtn.addEventListener('click', async () => {
      await collectAndReplyToAllMessages();
    });

    // Find the timeline header's parent container (the flex row)
    const headerRow = timelineHeader.closest('.pa-g.pa-w.pa-gt.pa-xu.flexbox');

    if (headerRow) {
      // Insert buttons into the header row
      headerRow.style.display = 'flex';
      headerRow.style.alignItems = 'center';
      headerRow.style.gap = '8px';
      timelineHeader.after(replyBtn);
      replyBtn.after(toggleBtn);
    } else {
      // Fallback: insert after the timeline header
      timelineHeader.parentElement.style.display = 'flex';
      timelineHeader.parentElement.style.alignItems = 'center';
      timelineHeader.after(replyBtn);
      replyBtn.after(toggleBtn);
    }

    // Watch for button removal
    const buttonObserver = new MutationObserver(() => {
      if (!document.contains(toggleBtn)) {
        buttonObserver.disconnect();
        setTimeout(async () => {
          timelineButtonAdded = false;
          await ensureTimelineButton();
        }, 500);
      }
    });

    // Observe the button's parent for changes
    if (toggleBtn.parentElement) {
      buttonObserver.observe(toggleBtn.parentElement, {
        childList: true,
        subtree: false
      });
    }

    // Also observe the timeline header's parent (in case whole section is replaced)
    const timelineSection = timelineHeader.closest('section');
    if (timelineSection) {
      const sectionObserver = new MutationObserver(() => {
        if (!document.contains(toggleBtn)) {
          sectionObserver.disconnect();
          buttonObserver.disconnect();
          setTimeout(async () => {
            timelineButtonAdded = false;
            await ensureTimelineButton();
          }, 1000);
        }
      });
      sectionObserver.observe(timelineSection, {
        childList: true,
        subtree: true
      });
    }
  }

  // Initialize timeline visibility based on settings
  async function initializeTimelineVisibility() {
    const settings = await chrome.storage.sync.get('hideAutomatedTimelineEntries');
    const shouldHide = settings.hideAutomatedTimelineEntries !== false; // Default to true (hidden)
    await updateAutomatedEntriesVisibility(shouldHide);
  }

  // Track if we've already set up the timeline
  let timelineButtonAdded = false;

  // Function to ensure timeline button exists
  async function ensureTimelineButton() {
    const timelineHeader = document.querySelector('h3[aria-label="Timeline"]');

    // If no timeline, reset flag
    if (!timelineHeader) {
      if (timelineButtonAdded) {
        timelineButtonAdded = false;
      }
      return;
    }

    // Check if button already exists
    const existingButton = document.querySelector('.dynamics-timeline-toggle-btn');

    if (existingButton) {
      // Button exists, we're good
      if (!timelineButtonAdded) {
        timelineButtonAdded = true;
      }
      return;
    }

    // Button doesn't exist, add it
    if (!timelineButtonAdded) {
      await initializeTimelineVisibility();
      await addTimelineToggleButton();
      timelineButtonAdded = true;
    }
  }

  // Initial attempts
  setTimeout(async () => {
    await ensureTimelineButton();
  }, 2000);

  setTimeout(async () => {
    await ensureTimelineButton();
  }, 4000);

  // Check periodically to re-add if removed
  setInterval(async () => {
    await ensureTimelineButton();
  }, 3000);

  // Collect all timeline messages and create reply
  async function collectAndReplyToAllMessages() {
    const TEMP_MESSAGES_KEY = 'dynamics_temp_timeline_messages';
    const messages = [];

    console.log('[Dynamics Helper] collectAndReplyToAllMessages called');

    // First, click "Load more" buttons to expose older messages
    let loadMoreAttempts = 0;
    const maxLoadMoreAttempts = 10; // Prevent infinite loop

    while (loadMoreAttempts < maxLoadMoreAttempts) {
      // Try multiple selectors
      let loadMoreButton = document.querySelector('a#TL_LoadMoreRecordsnotescontrol') ||
                          document.querySelector('a[aria-label="Load more"]') ||
                          document.querySelector('button[aria-label="Load more"]');

      if (!loadMoreButton) {
        console.log('[Dynamics Helper] No Load more button found, stopping');
        break;
      }

      console.log('[Dynamics Helper] Found Load more element:', loadMoreButton.id || loadMoreButton.tagName, 'clicking (attempt', loadMoreAttempts + 1, ')');
      loadMoreButton.click();
      loadMoreAttempts++;

      // Wait for new content to load
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    console.log('[Dynamics Helper] Finished Load more clicks, total attempts:', loadMoreAttempts);

    // Find all "View more" buttons
    const viewMoreButtons = document.querySelectorAll('button[aria-label="View more"]');
    console.log('[Dynamics Helper] Found', viewMoreButtons.length, 'View more buttons');

    // Click each one and wait for expansion
    for (const button of viewMoreButtons) {
      button.click();
      // Small delay to let content expand
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    // Wait a bit longer for all expansions to complete
    await new Promise(resolve => setTimeout(resolve, 500));

    // Now collect all expanded messages - find all message content divs directly
    const messageDivs = document.querySelectorAll('div[id*="timeline_record_content"][id*="timeline_field_description"]');
    console.log('[Dynamics Helper] Found', messageDivs.length, 'message divs');

    for (const messageDiv of messageDivs) {
      const messageText = messageDiv.textContent.trim();

      if (messageText) {
        // Find the parent timeline entry to get metadata
        let entry = messageDiv;
        while (entry && entry.tagName !== 'LI') {
          entry = entry.parentElement;
        }

        let titleText = '';
        let authorText = '';
        let modifiedText = '';
        let timestampMs = 0;

        if (entry) {
          // Get the title/type from aria-label (e.g., "Internal Support Note from: Tyler Cooper")
          const ariaLabel = entry.getAttribute('aria-label');
          if (ariaLabel) {
            // Extract the title (everything before "from:")
            const titleMatch = ariaLabel.match(/^([^,]+?)(?:\s+from[:\s])/i);
            titleText = titleMatch ? titleMatch[1].trim() : '';

            // Get the author name
            const fromMatch = ariaLabel.match(/from[:\s]+([^,]+)/i);
            authorText = fromMatch ? fromMatch[1].trim() : '';
          }

          // Get the modified date with timestamp
          const modifiedDiv = entry.querySelector('div[role="document"][title*="Modified on"]');
          if (modifiedDiv) {
            modifiedText = modifiedDiv.textContent.trim();
            const titleAttr = modifiedDiv.getAttribute('title');
            if (titleAttr) {
              // Parse date from title attribute
              const dateMatch = titleAttr.match(/Modified on[:\s]+(.+)/i);
              if (dateMatch) {
                const dateStr = dateMatch[1].trim();
                timestampMs = new Date(dateStr).getTime();
              }
            }
          }
        }

        messages.push({
          title: titleText,
          author: authorText,
          modified: modifiedText,
          content: messageText,
          timestampMs: timestampMs
        });
      }
    }

    console.log('[Dynamics Helper] Collected', messages.length, 'messages:', messages);

    // Store messages
    await chrome.storage.local.set({ [TEMP_MESSAGES_KEY]: messages });
    console.log('[Dynamics Helper] Stored messages in chrome.storage.local');

    // Click the create button
    const createButton = document.querySelector('button[data-id="notescontrol-action_bar_add_command"]');

    if (createButton) {
      createButton.click();

      // Wait for dropdown and click Portal Comment
      setTimeout(() => {
        const allDivs = document.querySelectorAll('div[aria-hidden="false"]');
        let portalCommentDiv = null;

        for (const div of allDivs) {
          if (div.textContent.trim() === 'Portal Comment') {
            portalCommentDiv = div;
            break;
          }
        }

        if (portalCommentDiv) {
          portalCommentDiv.click();
        }
      }, 300);
    }
  }

  // Show toasts with stored messages on portal comment page
  function showStoredMessageToast() {
    const TEMP_MESSAGES_KEY = 'dynamics_temp_timeline_messages';
    const url = window.location.href;

    console.log('[Dynamics Helper] showStoredMessageToast called, URL:', url);

    // Check if we're on a portal comment creation page
    if (url.includes('etn=adx_portalcomment') && url.includes('pagetype=entityrecord')) {
      console.log('[Dynamics Helper] On portal comment page, checking for stored messages');

      // Add a delay to ensure page is loaded
      setTimeout(() => {
        // Retrieve stored messages
        chrome.storage.local.get(TEMP_MESSAGES_KEY, (result) => {
          const messages = result[TEMP_MESSAGES_KEY];
          console.log('[Dynamics Helper] Retrieved messages:', messages);

          if (messages && messages.length > 0) {
            console.log('[Dynamics Helper] Showing single toast with', messages.length, 'messages');

            // Sort messages by timestamp (most recent first)
            const sortedMessages = [...messages].sort((a, b) => {
              return b.timestampMs - a.timestampMs;
            });

            // Create single toast container
            const toast = document.createElement('div');
            toast.className = 'dynamics-message-toast';

            // Helper function to linkify URLs and preserve line breaks
            function linkifyText(text) {
              // First escape HTML to prevent injection
              const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
              // Convert line breaks to <br>
              const withBreaks = escaped.replace(/\n/g, '<br>');
              // Linkify URLs
              const urlRegex = /(https?:\/\/[^\s]+)/g;
              return withBreaks.replace(urlRegex, '<a href="$1" target="_blank" rel="noopener noreferrer" style="color: #0078d4; text-decoration: underline; word-break: break-all;">$1</a>');
            }

            // Build HTML for all messages
            let messagesHtml = '';
            sortedMessages.forEach((msg, index) => {
              const isInternal = msg.title && msg.title.includes('Internal Support Note');
              const bgColor = isInternal ? '#fff4e6' : '#f3f2f1'; // Darker floralwhite variant
              const linkedContent = linkifyText(msg.content);

              messagesHtml += `
                <div style="margin-bottom: ${index < sortedMessages.length - 1 ? '16px' : '0'}; padding-bottom: ${index < sortedMessages.length - 1 ? '16px' : '0'}; border-bottom: ${index < sortedMessages.length - 1 ? '1px solid #e1dfdd' : 'none'};">
                  <div style="font-weight: 600; margin-bottom: 4px;">${msg.title || 'Timeline Message'}</div>
                  <div style="font-size: 12px; color: #605e5c; margin-bottom: 8px;">
                    <div><strong>From:</strong> ${msg.author}</div>
                    <div><strong>Modified:</strong> ${msg.modified}</div>
                  </div>
                  <div style="max-height: 150px; overflow-y: auto; overflow-x: hidden; padding: 8px; background: ${bgColor}; border-radius: 3px; font-size: 13px; word-wrap: break-word; white-space: pre-wrap;">${linkedContent}</div>
                </div>
              `;
            });

            toast.innerHTML = messagesHtml;

            toast.style.cssText = `
              position: fixed;
              top: 80px;
              right: 20px;
              background: white;
              color: #323130;
              padding: 16px 20px;
              border-radius: 4px;
              box-shadow: 0 4px 16px rgba(0,0,0,0.2);
              z-index: 10000;
              font-size: 14px;
              max-width: 450px;
              max-height: 80vh;
              overflow-y: auto;
              border-left: 4px solid #0078d4;
            `;

            // Add close button
            const closeBtn = document.createElement('button');
            closeBtn.textContent = '×';
            closeBtn.style.cssText = `
              position: absolute;
              top: 8px;
              right: 8px;
              background: transparent;
              border: none;
              font-size: 24px;
              cursor: pointer;
              color: #605e5c;
              line-height: 1;
              padding: 0;
              width: 24px;
              height: 24px;
            `;
            closeBtn.addEventListener('click', () => toast.remove());
            toast.appendChild(closeBtn);

            document.body.appendChild(toast);

            // Clear the stored messages after displaying
            chrome.storage.local.remove(TEMP_MESSAGES_KEY);
          } else {
            console.log('[Dynamics Helper] No messages found in storage');
          }
        });
      }, 1000); // Wait 1 second for page to load
    } else {
      console.log('[Dynamics Helper] Not on portal comment page');
    }
  }


  // Check for stored message on page load
  showStoredMessageToast();

  // Cache for current user name to avoid repeated lookups
  let cachedUserName = null;

  // Extract current user's name from account manager
  async function getCurrentUserName() {
    // Return cached value if available
    if (cachedUserName) {
      return cachedUserName;
    }

    // Try to get from storage (persisted across page loads)
    const stored = await chrome.storage.local.get('currentUserName');
    if (stored.currentUserName) {
      cachedUserName = stored.currentUserName;
      return stored.currentUserName;
    }

    // Wait a bit for the page to load
    await new Promise(resolve => setTimeout(resolve, 500));

    // Try multiple selectors for the user name
    const selectors = [
      '#mectrl_currentAccount_primary',
      '[id*="mectrl_currentAccount_primary"]',
      '.mectrl_name',
      'div[aria-label*="Account manager"] .mectrl_name'
    ];

    for (const selector of selectors) {
      const element = document.querySelector(selector);

      if (element) {
        const userName = element.textContent?.trim() || element.getAttribute('aria-label');
        if (userName && userName.length > 0 && userName.length < 100) {
          cachedUserName = userName;
          await chrome.storage.local.set({ currentUserName: userName });
          return userName;
        }
      }
    }

    // Fallback: Try to find user email and extract name
    const emailElement = document.querySelector('#mectrl_currentAccount_secondary');

    if (emailElement) {
      const email = emailElement.textContent?.trim();

      // Try to extract name from email (first.last@example.com -> First Last)
      if (email && email.includes('@')) {
        const namePart = email.split('@')[0];
        const userName = namePart.split('.').map(part =>
          part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
        ).join(' ');
        cachedUserName = userName;
        await chrome.storage.local.set({ currentUserName: userName });
        return userName;
      }
    }

    console.warn('[Dynamics Helper] Could not find current user name');

    // Last resort: hardcode for Tyler Cooper based on the context
    cachedUserName = 'Tyler Cooper';
    await chrome.storage.local.set({ currentUserName: 'Tyler Cooper' });
    return 'Tyler Cooper';
  }

  // Store case information in chrome.storage
  async function storeCaseInfo(caseData) {
    try {
      // Check if case is closed - if so, remove it instead of storing
      if (caseData.status && caseData.status.toLowerCase() === 'closed') {
        const result = await chrome.storage.local.get('dynamicsCases');
        const cases = result.dynamicsCases || [];
        const filteredCases = cases.filter(c => c.id !== caseData.id);
        await chrome.storage.local.set({ dynamicsCases: filteredCases });
        return;
      }

      const result = await chrome.storage.local.get('dynamicsCases');
      const cases = result.dynamicsCases || [];

      // Check if this case already exists
      const existingIndex = cases.findIndex(c => c.id === caseData.id);

      const caseEntry = {
        id: caseData.id,
        title: caseData.title,
        url: caseData.url,
        lastVisited: Date.now()
      };

      if (existingIndex >= 0) {
        // Update existing case with new visit time
        cases[existingIndex] = caseEntry;
      } else {
        // Add new case
        cases.push(caseEntry);
      }

      await chrome.storage.local.set({ dynamicsCases: cases });
    } catch (err) {
      console.error('[Dynamics Helper] Failed to store case:', err);
    }
  }

  // Parse case list table and extract all cases
  async function parseCaseListTable() {
    // Try multiple selectors to find rows
    let rows = document.querySelectorAll('div[role="row"][row-id]');

    if (rows.length === 0) {
      // Try alternative selector
      rows = document.querySelectorAll('div[role="row"][row-index]');
    }

    if (rows.length === 0) {
      // Try AG Grid selector
      rows = document.querySelectorAll('.ag-row');
    }

    if (rows.length === 0) {
      // Try even broader selector
      rows = document.querySelectorAll('div[role="row"]');

      // Filter to only rows that look like case rows (have gridcells or AG cells)
      rows = Array.from(rows).filter(row => {
        const hasGridCells = row.querySelectorAll('div[role="gridcell"]').length > 0;
        const hasAgCells = row.querySelectorAll('.ag-cell').length > 0;
        return hasGridCells || hasAgCells;
      });
    }

    if (rows.length === 0) {
      console.warn('[Dynamics Helper] No case rows found');
      return [];
    }

    console.log('[Dynamics Helper] Processing', rows.length, 'rows');

    const cases = [];

    for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
      const row = rows[rowIdx];
      try {
        const caseData = {};

        // Get all cells in this row - try both standard gridcells and AG Grid cells
        let cells = row.querySelectorAll('div[role="gridcell"]');
        if (cells.length === 0) {
          cells = row.querySelectorAll('.ag-cell');
        }

        if (cells.length === 0) {
          continue;
        }

        // Skip header rows
        if (row.classList.contains('ag-header-row')) {
          continue;
        }

        for (const cell of cells) {
          // Try both col-id attribute and AG Grid col-id attribute
          const colId = cell.getAttribute('col-id') || cell.getAttribute('col-id');

          if (colId === 'statuscode') {
            // Extract status
            const label = cell.querySelector('label');
            caseData.status = label?.getAttribute('aria-label') || label?.textContent?.trim() || null;
          }

          if (colId === 'title') {
            // Extract title and URL
            const link = cell.querySelector('a');
            caseData.title = link?.getAttribute('aria-label') || link?.textContent?.trim() || null;
            caseData.url = link?.getAttribute('href') || null;
            if (caseData.url && !caseData.url.startsWith('http')) {
              caseData.url = window.location.origin + caseData.url;
            }
          }

          if (colId === 'modifiedby') {
            // Extract last modified by
            const personButton = cell.querySelector('button.ms-Link');
            caseData.modifiedBy = personButton?.getAttribute('aria-label') || personButton?.textContent?.trim() || null;
          }

          if (colId === 'prioritycode') {
            // Extract priority
            const priorityDiv = cell.querySelector('.prioritydiv');
            caseData.priority = priorityDiv?.getAttribute('title') || priorityDiv?.textContent?.trim() || null;
          }

          if (colId === 'tyl_id') {
            // Extract case ID
            const label = cell.querySelector('label');
            caseData.caseId = label?.getAttribute('aria-label') || label?.textContent?.trim() || null;
          }

          if (colId === 'createdon') {
            // Extract created date
            const label = cell.querySelector('label');
            const dateStr = label?.getAttribute('aria-label') || label?.textContent?.trim() || null;
            if (dateStr) {
              caseData.createdOn = dateStr;
              // Try to parse to timestamp
              const parsed = new Date(dateStr);
              if (!isNaN(parsed.getTime())) {
                caseData.createdOnTimestamp = parsed.getTime();
              }
            }
          }

          if (colId === 'tyl_productmoduleproductid') {
            // Extract product
            const link = cell.querySelector('a');
            caseData.product = link?.getAttribute('aria-label') || link?.textContent?.trim() || null;
          }

          if (colId === 'ownerid') {
            // Extract assigned to (owner)
            const personButton = cell.querySelector('button.ms-Link');
            caseData.assignedTo = personButton?.getAttribute('aria-label') || personButton?.textContent?.trim() || null;
          }
        }

        // Only add if we found at least a case ID
        if (caseData.caseId) {
          caseData.lastScraped = Date.now();
          cases.push(caseData);
        } else if (rowIdx < 3) {
          // Log first few rows to debug
          console.log('[Dynamics Helper] Row', rowIdx, 'missing case ID. Data:', caseData);
        }
      } catch (err) {
        console.error('[Dynamics Helper] Error parsing row:', err);
      }
    }

    console.log('[Dynamics Helper] Parsed', cases.length, 'cases');

    // Store the cases
    if (cases.length > 0) {
      try {
        // Get current user name
        const currentUser = await getCurrentUserName();
        console.log('[Dynamics Helper] Current user:', currentUser);

        if (!currentUser) {
          showNotification('Could not determine current user', 'error');
        }

        // Filter cases to only include those assigned to current user AND have a valid status
        let filteredCases = cases.filter(caseData => {
          // Must have a status
          if (!caseData.status || caseData.status.trim() === '') {
            return false;
          }

          // Must be assigned to current user (if we know who that is)
          if (currentUser) {
            return caseData.assignedTo && caseData.assignedTo.includes(currentUser);
          }

          return true;
        });

        console.log('[Dynamics Helper] Filtered to', filteredCases.length, 'cases (removed cases without status and not assigned to', currentUser || 'user', ')');

        // Get existing cases
        const result = await chrome.storage.local.get('dynamicsCaseList');
        const existingCases = result.dynamicsCaseList || [];

        // Replace storage completely with newly scraped cases (already filtered to current user)
        // This ensures old cases not in the current view are removed
        const caseMap = new Map();

        // Start with newly scraped cases
        for (const newCase of filteredCases) {
          const isClosed = newCase.status && newCase.status.toLowerCase() === 'closed';
          if (!isClosed) {
            caseMap.set(newCase.caseId, newCase);
          }
        }

        // Preserve lastVisited from existing cases
        for (const existingCase of existingCases) {
          const newCase = caseMap.get(existingCase.caseId);
          if (newCase && existingCase.lastVisited) {
            newCase.lastVisited = existingCase.lastVisited;
          }
        }

        // Convert back to array
        const mergedCases = Array.from(caseMap.values());

        // Calculate removed cases
        const removedCount = existingCases.length - mergedCases.length;
        const addedCount = mergedCases.length - existingCases.filter(e => caseMap.has(e.caseId)).length;

        await chrome.storage.local.set({ dynamicsCaseList: mergedCases });
        console.log('[Dynamics Helper] Stored', mergedCases.length, 'cases for', currentUser || 'unknown');

        // Show notification about changes
        if (removedCount > 0) {
          showNotification(`Removed ${removedCount} case${removedCount !== 1 ? 's' : ''} (closed or unassigned)`, 'info');
        }
        if (addedCount > 0) {
          showNotification(`Added ${addedCount} new case${addedCount !== 1 ? 's' : ''}`, 'success');
        }

        // Notify background script to merge with logs
        chrome.runtime.sendMessage({
          type: 'mergeCaseData',
          cases: mergedCases
        });
      } catch (err) {
        console.error('[Dynamics Helper] Failed to store cases:', err);
        showNotification('Failed to store case data', 'error');
      }
    }

    return cases;
  }

  // Scrape per-agent open ticket counts from the "D&I Team Unassigned & Open Cases"
  // dashboard. Each agent's sub-grid is a PowerApps grid control wrapped in a
  // div[data-id^="MscrmControls.Containers.DashboardControl-"] container, containing
  // both the visible title (an <h1>, e.g. "Q Brooke's D&I Tickets") and a
  // "Rows: X - Y of Z" paging footer whose Z is the agent's total open ticket count.
  const AGENT_GRID_TITLE_PATTERN = /^(?:Q\s+)?([A-Za-z]+)'s\s+(?:D&I Tickets|Opens(?:\s*-\s*all)?)\s*$/i;

  async function scrapeOpenCaseDashboard() {
    const containers = Array.from(
      document.querySelectorAll('div[data-id^="MscrmControls.Containers.DashboardControl-"]')
    );
    // Containers are nested (one dashboard-wide wrapper contains all widget containers);
    // only keep the innermost ones, which correspond to individual grid widgets.
    const widgets = containers.filter(
      (el) => !containers.some((other) => other !== el && el.contains(other))
    );

    const counts = {};

    for (const widget of widgets) {
      const h1 = widget.querySelector('h1');
      const title = h1 ? h1.textContent.trim() : '';
      const match = title.match(AGENT_GRID_TITLE_PATTERN);
      if (!match) continue;

      let total = null;
      const walker = document.createTreeWalker(widget, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const rowsMatch = node.textContent.match(/Rows:\s*\d+\s*-\s*\d+\s*of\s*(\d+)/i);
        if (rowsMatch) {
          total = Number(rowsMatch[1]);
          break;
        }
      }
      if (total === null) continue;

      counts[match[1]] = total;
    }

    if (Object.keys(counts).length === 0) {
      return false;
    }

    // Merge rather than replace: Dynamics virtualizes this dashboard (a widget's grid
    // only renders once scrolled into view, and may unrender again once scrolled away),
    // so any single scrape only ever sees whichever widgets are currently mounted.
    // Merging means a count found earlier in the scroll pass is never lost just because
    // its widget isn't in the DOM at the moment of a later scrape.
    const existing = await chrome.storage.local.get('dynamicsOpenCaseCounts');
    const mergedCounts = { ...(existing.dynamicsOpenCaseCounts?.counts || {}), ...counts };

    await chrome.storage.local.set({
      dynamicsOpenCaseCounts: {
        counts: mergedCounts,
        updatedAt: Date.now(),
      },
    });

    console.log('[Dynamics Helper] Scraped open case counts from dashboard:', counts, '(merged total:', mergedCounts, ')');
    return true;
  }

  // Dynamics only instantiates each dashboard widget's grid control once it scrolls
  // into view (and may tear it back down once scrolled away again), so agent grids
  // below the first fold never render at all unless something scrolls to them.
  // Walk the dashboard's internal scroll container down and back up to force every
  // widget to mount at least once.
  async function revealAllDashboardWidgets() {
    let scroller = null;
    let maxScrollable = 0;
    document.querySelectorAll('*').forEach((el) => {
      const scrollable = el.scrollHeight - el.clientHeight;
      if (el.clientHeight > 200 && scrollable > maxScrollable) {
        maxScrollable = scrollable;
        scroller = el;
      }
    });

    if (!scroller || maxScrollable < 50) {
      return;
    }

    const originalScrollTop = scroller.scrollTop;
    const steps = 5;
    for (let i = 1; i <= steps; i++) {
      scroller.scrollTop = (scroller.scrollHeight * i) / steps;
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await scrapeOpenCaseDashboard();
    }
    scroller.scrollTop = originalScrollTop;
  }

  // Orchestrate the full sync: let the initial (in-viewport) widgets settle, scroll
  // through the dashboard to force every widget to mount at least once (merging counts
  // as they're found), then keep re-scraping for a while longer in case any grid's
  // server round-trip was still in flight when it was scrolled into view.
  async function waitForOpenCasesDashboardAndScrape() {
    let foundAnything = false;

    const attempt = async () => {
      const ok = await scrapeOpenCaseDashboard();
      foundAnything = foundAnything || ok;
    };

    const observer = new MutationObserver(attempt);
    observer.observe(document.body, { childList: true, subtree: true });

    try {
      // The dashboard's own shell can still be bootstrapping when this content script
      // first runs (its internal scroll container may not exist — or may report zero
      // scrollable height — yet), so the scroll-reveal step is retried across the whole
      // window rather than attempted just once early. Any counts found on any pass are
      // merged and kept (see scrapeOpenCaseDashboard), so this is safe to repeat.
      const delays = [1500, 2500, 3500, 5000, 7000, 10000, 15000, 20000, 25000];
      for (const delay of delays) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        await attempt();
        await revealAllDashboardWidgets();
        await attempt();
      }
    } catch (err) {
      console.error('[Dynamics Helper] waitForOpenCasesDashboardAndScrape error:', err);
    }

    observer.disconnect();
    if (!foundAnything) {
      console.warn('[Dynamics Helper] Open cases dashboard: no agent grids found to scrape after retries');
    }
  }

  // Wait for page to load and elements to be available
  function init() {
    // Check if we're on an incident page
    const url = window.location.href;

    if (isOpenCasesDashboardPage()) {
      console.log('[Dynamics Helper] Open Cases dashboard detected');
      waitForOpenCasesDashboardAndScrape();
      return;
    }

    // Check if we're on case list view
    if (url.includes('etn=incident') && url.includes('pagetype=entitylist')) {
      console.log('[Dynamics Helper] Case list page detected');

      // Wait for table to load, then parse
      let hasAttempted = false;
      const observer = new MutationObserver((mutations, obs) => {
        if (hasAttempted) return;

        // Check for AG Grid data rows (not header rows)
        const agRows = document.querySelectorAll('.ag-row:not(.ag-header-row)');

        // Need at least 2 data rows to be confident the table is loaded
        if (agRows.length >= 2) {
          hasAttempted = true;
          autoRefreshCaseList();
          obs.disconnect();
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true
      });

      // Try multiple times with increasing delays
      const attemptParse = (delay, attempt) => {
        setTimeout(() => {
          if (hasAttempted) return;

          const agRows = document.querySelectorAll('.ag-row:not(.ag-header-row)');

          if (agRows.length >= 2) {
            hasAttempted = true;
            autoRefreshCaseList();
            observer.disconnect();
          }
        }, delay);
      };

      attemptParse(2000, 1);
      attemptParse(4000, 2);
      attemptParse(6000, 3);
      attemptParse(8000, 4);

      return;
    }

    if (!url.includes('etn=incident') || !url.includes('pagetype=entityrecord')) {
      return;
    }

    console.log('[Dynamics Helper] Individual case page detected');

    // Wait for elements to load (Dynamics pages load dynamically)
    const observer = new MutationObserver((mutations, obs) => {
      const headerTitle = document.querySelector('[data-id="header_title"]');
      if (headerTitle && !headerTitle.querySelector('.dynamics-copy-btn')) {
        setupCopyButton();
        obs.disconnect();

        // Auto-refresh after a delay to ensure Fluent UI components are loaded
        setTimeout(() => {
          autoRefreshIndividualCase();
        }, 1000);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    // Also try immediately in case elements are already loaded
    setTimeout(() => {
      const headerTitle = document.querySelector('[data-id="header_title"]');
      if (headerTitle && !headerTitle.querySelector('.dynamics-copy-btn')) {
        setupCopyButton();

        // Auto-refresh after a delay to ensure Fluent UI components are loaded
        setTimeout(() => {
          autoRefreshIndividualCase();
        }, 1000);
      }
    }, 2000);
  }

  function setupCopyButton() {
    // 1. Get title from header
    const headerElement = document.querySelector('[data-id="header_title"]');
    if (!headerElement) {
      return;
    }

    const title = headerElement.getAttribute('title') || headerElement.textContent.trim().split('-')[0].trim();

    // 2. Get ID number - looking for the ID field with label "Id"
    let caseId = null;

    // Find all column-oriented preview containers
    const columnContainers = document.querySelectorAll('[data-preview_orientation="column"]');

    for (let i = 0; i < columnContainers.length; i++) {
      const container = columnContainers[i];

      // Look for a label div containing exactly "Id"
      const labelDivs = container.querySelectorAll('div[role="presentation"]');

      for (const labelDiv of labelDivs) {
        const labelText = labelDiv.textContent.trim();

        if (labelText === 'Id') {
          // Found the label, now get the value from the previous sibling container
          const parentDiv = labelDiv.parentElement;

          if (parentDiv) {
            // The value should be in the first child div
            const valueContainer = parentDiv.querySelector('div.pa-g.pa-be.flexbox');

            if (valueContainer) {
              const valueDiv = valueContainer.querySelector('div.pa-hh, div.pa-qc, div[role="presentation"]');

              if (valueDiv) {
                const text = valueDiv.textContent.trim();

                // Verify it's a number (typically 8 digits)
                if (/^\d{7,9}$/.test(text)) {
                  caseId = text;
                  break;
                }
              }
            }
          }
        }
      }
      if (caseId) break;
    }

    // Fallback: search more broadly for 8-digit numbers near "Id" label
    if (!caseId) {
      const allDivs = document.querySelectorAll('div[role="presentation"]');

      for (let i = 0; i < allDivs.length; i++) {
        const div = allDivs[i];
        const text = div.textContent.trim();

        // Check if this div contains only digits (7-9 digits to be flexible)
        if (/^\d{7,9}$/.test(text)) {
          // Look for "Id" label in surrounding HTML (header area doesn't use column containers)
          const parent = div.parentElement;
          const grandparent = parent?.parentElement;
          const containerHTML = grandparent?.innerHTML || '';

          if (containerHTML.includes('>Id<') || containerHTML.includes('Id</div>')) {
            caseId = text;
            break;
          }
        }
      }
    }

    // Last resort fallback: just grab the first 8-digit number we find
    if (!caseId) {
      const allText = document.body.textContent;
      const eightDigitMatch = allText.match(/\b\d{8}\b/);

      if (eightDigitMatch) {
        // Verify this is near "Id" text
        const bodyText = document.body.innerHTML;
        const idPosition = bodyText.indexOf('>Id<');
        const numberPosition = bodyText.indexOf(eightDigitMatch[0]);

        if (idPosition > 0 && numberPosition > 0 && Math.abs(idPosition - numberPosition) < 500) {
          caseId = eightDigitMatch[0];
        }
      }
    }

    if (!caseId) {
      console.warn('[Dynamics Helper] Case ID not found');
    }

    // 3. Extract status from the page
    let status = null;

    // Look for "Status" label and its value
    const allLabelDivs = document.querySelectorAll('div[role="presentation"]');
    for (let i = 0; i < allLabelDivs.length; i++) {
      const labelText = allLabelDivs[i].textContent.trim();
      if (labelText === 'Status') {
        // Try to find the value in nearby elements
        const parent = allLabelDivs[i].parentElement;
        if (parent) {
          // Look for value in sibling or parent container
          const valueContainer = parent.querySelector('div.pa-g.pa-be.flexbox, div[data-id*="statuscode"]');
          if (valueContainer) {
            const valueDivs = valueContainer.querySelectorAll('div[role="presentation"], span');
            for (const valueDiv of valueDivs) {
              const text = valueDiv.textContent.trim();
              // Check if this looks like a status value
              if (text && text !== 'Status' && text.length > 0 && text.length < 50) {
                status = text;
                break;
              }
            }
          }
        }
        if (status) break;
      }
    }

    // Fallback: look for the Fluent UI button
    if (!status) {
      const statusButton = document.querySelector('button[data-id="statuscode.fieldControl-option-set-select"]');
      if (statusButton) {
        const statusValue = statusButton.getAttribute('value') || statusButton.getAttribute('title');
        if (statusValue && statusValue !== 'Status' && !statusValue.includes('*')) {
          status = statusValue;
        }
      }
    }

    // 4. Get current URL
    const pageUrl = window.location.href;

    // Create the data to copy
    const copyData = {
      title: title,
      id: caseId || 'ID not found',
      url: pageUrl,
      status: status
    };

    // Format for copying
    const copyText = `Case Title: ${copyData.title}\nCase ID: ${copyData.id}\nCase Link: ${copyData.url}`;

    // 4. Create and insert copy button
    const copyButton = document.createElement('button');
    copyButton.className = 'dynamics-copy-btn';
    copyButton.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
        <path d="M4 1.5H3a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3.5a2 2 0 0 0-2-2h-1v1h1a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1h1v-1z"/>
        <path d="M9.5 1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h3zm-3-1A1.5 1.5 0 0 0 5 1.5v1A1.5 1.5 0 0 0 6.5 4h3A1.5 1.5 0 0 0 11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3z"/>
      </svg>
    `;
    copyButton.title = 'Copy case information';

    // Add styles
    const style = document.createElement('style');
    style.textContent = `
      .dynamics-copy-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        margin-left: 12px;
        padding: 6px;
        background: #0078d4;
        border: none;
        border-radius: 50%;
        cursor: pointer;
        transition: all 0.2s ease;
        color: white;
        vertical-align: middle;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
      }

      .dynamics-copy-btn:hover {
        background: #106ebe;
        box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
        transform: translateY(-1px);
      }

      .dynamics-copy-btn:active {
        background: #005a9e;
        transform: translateY(0);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
      }

      .dynamics-copy-btn.copied {
        background: #107c10;
        border: none;
        color: white;
      }

      .dynamics-copy-btn.copied svg {
        animation: checkmark 0.3s ease;
      }

      @keyframes checkmark {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.2); }
      }
    `;

    // Store case information for the Cases tab
    storeCaseInfo(copyData);

    // Add click handler
    copyButton.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();

      try {
        await navigator.clipboard.writeText(copyText);

        // Show success feedback
        copyButton.classList.add('copied');
        const originalHTML = copyButton.innerHTML;
        copyButton.innerHTML = `
          <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
            <path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z"/>
          </svg>
        `;
        copyButton.title = 'Copied!';

        setTimeout(() => {
          copyButton.classList.remove('copied');
          copyButton.innerHTML = originalHTML;
          copyButton.title = 'Copy case information';
        }, 2000);
      } catch (err) {
        console.error('[Dynamics Helper] Failed to copy:', err);
        alert('Failed to copy to clipboard');
      }
    });

    // Insert button into header (to the right of the title)
    if (!document.head.querySelector('#dynamics-helper-style')) {
      style.id = 'dynamics-helper-style';
      document.head.appendChild(style);
    }

    // Insert after the title element, before any other children
    headerElement.style.display = 'flex';
    headerElement.style.alignItems = 'center';
    headerElement.appendChild(copyButton);

    // Add drag-drop toggle button right after
    setTimeout(() => {
      addDragDropToggleButton();
    }, 100);
  }

  // Add status notification
  function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `dynamics-notification dynamics-notification-${type}`;
    notification.textContent = message;

    const style = document.createElement('style');
    if (!document.head.querySelector('#dynamics-notification-style')) {
      style.id = 'dynamics-notification-style';
      style.textContent = `
        .dynamics-notification {
          position: fixed;
          right: 24px;
          padding: 12px 20px;
          border-radius: 4px;
          font-size: 14px;
          font-weight: 500;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          z-index: 10001;
          animation: slideIn 0.3s ease;
          margin-bottom: 8px;
        }
        .dynamics-notification-info {
          background: #3b82f6;
          color: white;
        }
        .dynamics-notification-success {
          background: #10b981;
          color: white;
        }
        .dynamics-notification-error {
          background: #ef4444;
          color: white;
        }
        @keyframes slideIn {
          from { transform: translateX(400px); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes slideOut {
          from { transform: translateX(0); opacity: 1; }
          to { transform: translateX(400px); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
    }

    // Find existing notifications and position below them
    const existingNotifications = document.querySelectorAll('.dynamics-notification');
    let topPosition = 24;
    existingNotifications.forEach(existing => {
      const rect = existing.getBoundingClientRect();
      topPosition = Math.max(topPosition, rect.bottom - document.documentElement.scrollTop + 8);
    });
    notification.style.top = `${topPosition}px`;

    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.animation = 'slideOut 0.3s ease';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  // Auto-refresh case list (replaces manual button)
  async function autoRefreshCaseList() {
    showNotification('Scanning case list...', 'info');

    try {
      const cases = await parseCaseListTable();

      if (cases.length === 0) {
        showNotification('No cases found', 'error');
      } else {
        showNotification(`Updated ${cases.length} cases`, 'success');
      }
    } catch (err) {
      console.error('[Dynamics Helper] Auto-refresh failed:', err);
      showNotification(`Error: ${err.message}`, 'error');
    }
  }

  // Auto-refresh individual case page
  async function autoRefreshIndividualCase() {
    try {
      // Extract case ID from the page
      // Note: the boundary is required so this matches "&id=<guid>" and not the "id=" tail
      // of "appid=<guid>", which every case URL also contains (same app for all cases).
      const url = window.location.href;
      const caseIdMatch = url.match(/[?&]id=([a-f0-9-]+)/i);

      if (!caseIdMatch) {
        return;
      }

      const caseGuid = caseIdMatch[1];

      // Get the case ID (8-digit number). Prefer matching against the already-scraped case
      // list by GUID (reliably captured by the list-view scraper) since Dynamics doesn't
      // consistently render the numeric Id as an isolated field on the record form - the
      // DOM scan below only coincidentally works when the case also appears in a sidebar
      // related-list widget, and breaks whenever Microsoft changes that widget's ARIA roles.
      let caseId = null;

      const existingListResult = await chrome.storage.local.get('dynamicsCaseList');
      const existingList = existingListResult.dynamicsCaseList || [];
      const matchByGuid = existingList.find(c => c.url && c.url.includes(caseGuid));
      if (matchByGuid) {
        caseId = matchByGuid.caseId;
      }

      if (!caseId) {
        // Fallback: scan for an isolated 8-digit case number rendered in a sidebar/related list
        const allDivs = document.querySelectorAll('div[role="presentation"]');
        for (const div of allDivs) {
          const text = div.textContent.trim();
          if (/^\d{8}$/.test(text)) {
            caseId = text;
            break;
          }
        }
      }

      if (!caseId) {
        console.warn('[Dynamics Helper] Could not find case ID on page');
        return;
      }

      // Extract other metadata from the page
      const caseData = {
        caseId: caseId,
        url: url,
        lastScraped: Date.now()
      };

      // Extract title from header
      const headerTitle = document.querySelector('[data-id="header_title"]');
      if (headerTitle) {
        caseData.title = headerTitle.getAttribute('title') || headerTitle.textContent.trim().split('-')[0].trim();
      }

      // Extract status from the form fields
      // Dynamics CRM uses Fluent UI dropdowns (button elements, not select elements).
      // The button's value attribute isn't always populated yet on the first check -
      // retry a few times like the "Assigned To" extraction below does.
      for (let attempt = 1; attempt <= 3 && !caseData.status; attempt++) {
        const statusButton = document.querySelector('button[data-id="statuscode.fieldControl-option-set-select"]');

        if (statusButton) {
          // The status value is in the value attribute, title attribute, or button text
          const statusValue = statusButton.getAttribute('value')
            || statusButton.getAttribute('title')
            || statusButton.textContent?.trim();

          // Filter out label text and icons
          if (statusValue &&
              statusValue !== 'Status' &&
              statusValue !== 'Status*' &&
              !statusValue.startsWith('Status') &&
              statusValue.length > 0 &&
              statusValue.length < 100) {
            caseData.status = statusValue;
          }
        }

        if (!caseData.status && attempt < 3) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }

    // Fallback: try traditional select elements (older Dynamics versions)
    if (!caseData.status) {
      const statusSelectors = [
          'select[data-id="statuscode.fieldControl-option-set-select"]',
          'div[data-id="statuscode"] select',
        ];

        for (const selector of statusSelectors) {
          const element = document.querySelector(selector);
          if (element && element.tagName === 'SELECT') {
            const selectedOption = element.selectedOptions?.[0];
            const statusValue = selectedOption?.textContent?.trim() || selectedOption?.value;

            if (statusValue &&
                statusValue !== 'Status' &&
                statusValue !== 'Status*' &&
                !statusValue.startsWith('Status')) {
              caseData.status = statusValue;
              break;
            }
          }
        }
      }

      // Wait a bit more for the owner field to load (Fluent UI loads async)
      await new Promise(resolve => setTimeout(resolve, 500));

      // Extract "Assigned To" field

      // Try multiple times with delays (Fluent UI components load asynchronously)
      let ownerFieldContainer = null;
      const ownerSelectors = [
        '[data-id="ownerid"]',
        '[data-id*="ownerid"]',
        '[data-control-name="ownerid"]',
        'div[data-id="ownerid"]'
      ];

      for (let attempt = 1; attempt <= 3; attempt++) {
        for (const selector of ownerSelectors) {
          ownerFieldContainer = document.querySelector(selector);
          if (ownerFieldContainer) {
            break;
          }
        }

        if (ownerFieldContainer) {
          break;
        }

        if (attempt < 3) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }

      // If still not found, try finding by label text
      if (!ownerFieldContainer) {
        const allLabels = document.querySelectorAll('label');
        for (const label of allLabels) {
          if (label.textContent.trim() === 'Assigned To') {
            ownerFieldContainer = label.closest('[data-id], div[role="presentation"]')?.parentElement;
            break;
          }
        }
      }

      if (ownerFieldContainer) {
        // Look for the specific div that contains the selected user's name
        const nameElement = ownerFieldContainer.querySelector('[data-id="ownerid.fieldControl-LookupResultsDropdown_ownerid_selected_tag_text"]');

        if (nameElement) {
          const name = nameElement.textContent?.trim();
          if (name && name.length > 0) {
            caseData.assignedTo = name;
          }
        } else {
          // Fallback: Look for ALL links and buttons within the owner field
          const allLinks = ownerFieldContainer.querySelectorAll('a, button, div[role="link"]');

          for (let i = 0; i < allLinks.length; i++) {
            const element = allLinks[i];
            const name = element.textContent?.trim();
            const ariaLabel = element.getAttribute('aria-label');

            // Filter out button text like "Delete", "Remove", icons, etc.
            if (name &&
                name.length > 2 &&
                name.length < 100 &&
                !name.includes('Assigned To') &&
                !name.toLowerCase().includes('delete') &&
                !name.toLowerCase().includes('remove') &&
                !name.toLowerCase().includes('clear') &&
                !name.toLowerCase().includes('search') &&
                !/^[A-Z]{1,3}$/.test(name) && // Not just initials like "JV"
                !/^\+\d+$/.test(name) && // Not "+0" or similar
                name.split(' ').length >= 2 && // At least first and last name
                name.split(' ').length <= 5) { // Not too many words
              caseData.assignedTo = name;
              break;
            }
          }
        }
      }

      // Approach 2: Look in labels with "Assigned To" and find nearby value
      if (!caseData.assignedTo) {
        const allLabels = document.querySelectorAll('label');
        for (let i = 0; i < allLabels.length; i++) {
          if (allLabels[i].textContent.trim() === 'Assigned To') {
            // Find the field container
            const container = allLabels[i].closest('[data-id*="owner"]') || allLabels[i].parentElement?.parentElement;
            if (container) {
              const allElements = container.querySelectorAll('a, button');

              for (const element of allElements) {
                const name = element.textContent?.trim();
                if (name &&
                    name.length > 2 &&
                    name.length < 100 &&
                    !name.includes('Assigned To') &&
                    !name.toLowerCase().includes('delete') &&
                    name.split(' ').length >= 2) {
                  caseData.assignedTo = name;
                  break;
                }
              }
            }
          }
          if (caseData.assignedTo) break;
        }
      }

      if (!caseData.assignedTo) {
        console.warn('[Dynamics Helper] Could not determine case assignment');
      }

      // Check if case is assigned to current user
      const currentUser = await getCurrentUserName();

      if (!caseData.assignedTo) {
        showNotification(`Could not determine assignment for case ${caseId}`, 'error');
        return;
      }

      if (currentUser) {
        const isAssignedToMe = caseData.assignedTo.includes(currentUser);

        if (!isAssignedToMe) {

          // Remove from case list if it exists
          const result = await chrome.storage.local.get('dynamicsCaseList');
          const cases = result.dynamicsCaseList || [];
          const existingIndex = cases.findIndex(c => c.caseId === caseId);

          if (existingIndex >= 0) {
            cases.splice(existingIndex, 1);
            await chrome.storage.local.set({ dynamicsCaseList: cases });
            showNotification(`Case ${caseId} removed from your list`, 'success');

            // Notify background script to update logs
            chrome.runtime.sendMessage({
              type: 'mergeCaseData',
              cases: cases
            });
          } else {
            showNotification(`Case ${caseId} not assigned to you`, 'info');
          }

          return;
        }
      } else {
        showNotification(`Could not determine current user`, 'error');
        return;
      }

      // Only update or add cases that have a valid status
      if (!caseData.status || caseData.status.trim() === '') {
        console.log('[Dynamics Helper] Case', caseId, 'has no status, skipping');
        showNotification(`Case ${caseId} has no status - not tracked`, 'info');
        return;
      }

      // Update or add case to the list with full metadata
      const result = await chrome.storage.local.get('dynamicsCaseList');
      const cases = result.dynamicsCaseList || [];

      const existingIndex = cases.findIndex(c => c.caseId === caseId);

      if (existingIndex >= 0) {
        // Update existing case - merge new data and update lastVisited
        const oldCase = cases[existingIndex];
        cases[existingIndex] = { ...oldCase, ...caseData, lastVisited: Date.now() };
        console.log('[Dynamics Helper] Updated case', caseId, 'with visit time and metadata');
        showNotification(`Updated case ${caseId}`, 'success');
      } else {
        // Add new case with initial lastVisited
        cases.push({ ...caseData, lastVisited: Date.now() });
        console.log('[Dynamics Helper] Added new case', caseId, 'from individual page visit');
        showNotification(`Tracking case ${caseId}`, 'success');
      }

      await chrome.storage.local.set({ dynamicsCaseList: cases });

      // Trigger background script to merge with logs
      chrome.runtime.sendMessage({
        type: 'mergeCaseData',
        cases: cases
      }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('[Dynamics Helper] Error sending message:', chrome.runtime.lastError);
        }
      });
    } catch (err) {
      console.error('[Dynamics Helper] autoRefreshIndividualCase failed:', err);
    }
  }

  // ============================================
  // DRAG AND DROP SECTION REORDERING
  // ============================================

  let dragDropEnabled = false;
  let draggedElement = null;

  // Load saved layout configuration
  async function loadSectionLayout() {
    const result = await chrome.storage.local.get('crmSectionLayout');
    return result.crmSectionLayout || {};
  }

  // Save layout configuration
  async function saveSectionLayout(layout) {
    await chrome.storage.local.set({ crmSectionLayout: layout });
    console.log('[Dynamics Helper] Saved section layout:', layout);
  }

  // Reset layout to default
  async function resetSectionLayout() {
    // Clear saved layout
    await chrome.storage.local.remove('crmSectionLayout');

    // Reload the page to apply default layout
    window.location.reload();
  }

  // Apply saved layout to sections
  async function applySectionLayout() {
    const layout = await loadSectionLayout();

    // If no saved layout, nothing to do
    if (Object.keys(layout).length === 0) {
      return;
    }

    const mainPanel = document.querySelector('[data-id="tabpanel-general"]');
    if (!mainPanel) {
      return;
    }

    const allSections = mainPanel.querySelectorAll('section[data-id]');
    const topLevelSections = Array.from(allSections).filter(section => {
      const dataId = section.getAttribute('data-id');
      if (!dataId) return false;
      const isFormSection = dataId.match(/^(Details|Product|FollowUp|general_section_\d+|TabsControl|Applicable SLA\(ENHANCED\))$/);

      // Make sure it's not nested inside another form section
      const parentSection = section.parentElement?.closest('section[data-id]');
      if (parentSection) {
        const parentId = parentSection.getAttribute('data-id');
        if (parentId && parentId.match(/^(Details|Product|FollowUp|general_section_\d+|TabsControl|Applicable SLA\(ENHANCED\))$/)) {
          return false;
        }
      }

      return isFormSection;
    });

    if (topLevelSections.length === 0) {
      return;
    }

    // Create array of sections with their saved order and original parent
    const sectionsWithOrder = topLevelSections.map(section => {
      const sectionId = section.getAttribute('data-id');
      const sectionConfig = layout[sectionId];
      const order = sectionConfig ? sectionConfig.order : 999; // Sections without saved order go to end
      return {
        section,
        order,
        sectionId,
        originalParent: section.parentNode
      };
    });

    // Sort by saved order
    sectionsWithOrder.sort((a, b) => a.order - b.order);

    // Group sections by their original parent to maintain column structure
    const parentGroups = new Map();
    sectionsWithOrder.forEach(({ section, order, originalParent }) => {
      if (!parentGroups.has(originalParent)) {
        parentGroups.set(originalParent, []);
      }
      parentGroups.get(originalParent).push({ section, order });
    });

    // For each parent, physically reorder its sections
    parentGroups.forEach((sections, parent) => {
      sections.forEach(({ section, order }) => {
        parent.appendChild(section);
        section.style.order = order;
      });
    });
  }

  // Toggle drag-and-drop mode
  function toggleDragDropMode() {
    dragDropEnabled = !dragDropEnabled;

    // Find all sections in the main tabpanel - these are the draggable containers
    const mainPanel = document.querySelector('[data-id="tabpanel-general"]');
    if (!mainPanel) {
      console.warn('[Dynamics Helper] Could not find main tabpanel');
      return;
    }

    // Find all top-level sections - sections that are direct structural children
    // These have either:
    // 1. data-id matching form section patterns (Details, Product, etc.)
    // 2. data-id matching general_section_XX pattern
    // 3. data-id matching special sections (TabsControl, Applicable SLA, etc.)
    const allSections = mainPanel.querySelectorAll('section[data-id]');
    const topLevelSections = Array.from(allSections).filter(section => {
      const dataId = section.getAttribute('data-id');

      // Must have an ID that looks like a form section
      if (!dataId) return false;

      // Match patterns like:
      // - Details, Product, FollowUp
      // - general_section_16
      // - TabsControl
      // - Applicable SLA(ENHANCED)
      const isFormSection = dataId.match(/^(Details|Product|FollowUp|general_section_\d+|TabsControl|Applicable SLA\(ENHANCED\))$/);
      if (!isFormSection) return false;

      // Make sure it's not nested inside another form section
      const parentSection = section.parentElement?.closest('section[data-id]');
      if (parentSection) {
        const parentId = parentSection.getAttribute('data-id');
        // If parent also looks like a form section, this is nested
        if (parentId && parentId.match(/^(Details|Product|FollowUp|general_section_\d+|TabsControl|Applicable SLA\(ENHANCED\))$/)) {
          return false;
        }
      }

      return true;
    });

    topLevelSections.forEach(section => {
      const sectionId = section.getAttribute('data-id');
      const ariaLabel = section.getAttribute('aria-label') || sectionId;

      // Find the header within this section (if it exists)
      const header = section.querySelector('h2[data-id^="form-sectionHeader-"], h3[data-id^="form-sectionHeader-"]') ||
                     section.querySelector('h2, h3') ||
                     section.querySelector('[data-id*="field-label"]');

      if (dragDropEnabled) {
        section.setAttribute('draggable', 'true');
        section.classList.add('nacho-draggable-section');

        // Add direct event listeners to override any Dynamics handlers
        section.addEventListener('dragstart', handleDragStart, { capture: true });
        section.addEventListener('dragend', handleDragEnd, { capture: true });
        section.addEventListener('dragover', handleDragOver, { capture: true });
        section.addEventListener('drop', handleDrop, { capture: true });
      } else {
        section.removeAttribute('draggable');
        section.classList.remove('nacho-draggable-section', 'nacho-drag-over');

        // Remove event listeners
        section.removeEventListener('dragstart', handleDragStart, { capture: true });
        section.removeEventListener('dragend', handleDragEnd, { capture: true });
        section.removeEventListener('dragover', handleDragOver, { capture: true });
        section.removeEventListener('drop', handleDrop, { capture: true });
      }
    });

    updateToggleButton();
  }


  // Save current layout state
  async function saveCurrentLayout() {
    const layout = {};
    const mainPanel = document.querySelector('[data-id="tabpanel-general"]');
    if (!mainPanel) return;

    const allSections = mainPanel.querySelectorAll('section[data-id]');
    const topLevelSections = Array.from(allSections).filter(section => {
      const dataId = section.getAttribute('data-id');
      if (!dataId) return false;
      const isFormSection = dataId.match(/^(Details|Product|FollowUp|general_section_\d+|TabsControl|Applicable SLA\(ENHANCED\))$/);
      return isFormSection;
    });

    topLevelSections.forEach((section, index) => {
      const sectionId = section.getAttribute('data-id');
      const order = parseInt(section.style.order || index);

      layout[sectionId] = {
        order
      };
    });

    await saveSectionLayout(layout);
  }

  // Handler functions for drag events
  function handleDragStart(e) {
    if (!dragDropEnabled) return;

    const section = e.target.closest('section[draggable="true"]');
    if (section) {
      draggedElement = section;
      section.classList.add('nacho-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/html', section.innerHTML);
    }
  }

  function handleDragEnd(e) {
    if (draggedElement) {
      draggedElement.classList.remove('nacho-dragging');
      draggedElement = null;
    }

    // Remove all drag-over classes
    document.querySelectorAll('.nacho-drag-over').forEach(el => {
      el.classList.remove('nacho-drag-over');
    });
  }

  function handleDragOver(e) {
    if (!dragDropEnabled || !draggedElement) return;

    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';

    // Remove all drag-over classes first
    document.querySelectorAll('.nacho-drag-over').forEach(el => {
      el.classList.remove('nacho-drag-over');
    });

    const section = e.target.closest('section[draggable="true"]');
    if (section && section !== draggedElement) {
      section.classList.add('nacho-drag-over');
    }
  }

  async function handleDrop(e) {
    if (!dragDropEnabled || !draggedElement) return;

    e.preventDefault();
    e.stopPropagation();

    const dropTarget = e.target.closest('section[draggable="true"]');

    if (dropTarget && dropTarget !== draggedElement) {
      // Ensure both sections have the same parent (the main panel)
      const mainPanel = document.querySelector('[data-id="tabpanel-general"]');
      if (!mainPanel) {
        return;
      }

      // Verify both elements are children of the main panel
      if (!mainPanel.contains(draggedElement) || !mainPanel.contains(dropTarget)) {
        return;
      }

      // Determine if we should insert before or after the drop target
      const rect = dropTarget.getBoundingClientRect();
      const midpoint = rect.top + rect.height / 2;
      const insertBefore = e.clientY < midpoint;

      // Physically move the DOM element
      if (insertBefore) {
        dropTarget.parentNode.insertBefore(draggedElement, dropTarget);
      } else {
        dropTarget.parentNode.insertBefore(draggedElement, dropTarget.nextSibling);
      }

      // Update order styles based on new DOM position
      const allSections = Array.from(mainPanel.querySelectorAll('section[draggable="true"]'));
      allSections.forEach((section, index) => {
        section.style.order = index;
      });

      // Save layout
      await saveCurrentLayout();

      dropTarget.classList.remove('nacho-drag-over');
    }
  }

  // Setup drag events
  function setupDragEvents() {
    document.addEventListener('dragstart', (e) => {
      handleDragStart(e);
    });

    document.addEventListener('dragend', (e) => {
      handleDragEnd(e);
    });

    document.addEventListener('dragover', (e) => {
      handleDragOver(e);
    });

    document.addEventListener('dragleave', (e) => {
      const section = e.target.closest('section[draggable="true"]');
      if (section) {
        section.classList.remove('nacho-drag-over');
      }
    });

    document.addEventListener('drop', async (e) => {
      await handleDrop(e);
    });
  }

  // Add toggle button to page
  async function addDragDropToggleButton() {
    // Don't add on case list pages
    if (isCaseListPage()) return;

    // Check if feature is enabled
    const sync = await chrome.storage.sync.get(['enableSectionReordering']);
    if (sync.enableSectionReordering === false) {
      return;
    }

    // Check if button already exists
    if (document.querySelector('.nacho-dragdrop-toggle-btn')) {
      return;
    }

    // Find the copy button to place this next to it
    const copyButton = document.querySelector('.dynamics-copy-btn');

    if (!copyButton) {
      return;
    }

    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'nacho-dragdrop-toggle-btn';
    toggleBtn.setAttribute('type', 'button');
    toggleBtn.setAttribute('aria-label', 'Toggle section reordering');
    toggleBtn.setAttribute('data-custom-control', 'nacho-dragdrop-toggle');
    toggleBtn.title = 'Customize layout';
    toggleBtn.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 3h7v7H3V3zm0 11h7v7H3v-7zm11-11h7v7h-7V3zm0 11h7v7h-7v-7z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;

    // Add styles
    if (!document.querySelector('#nacho-dragdrop-styles')) {
      const style = document.createElement('style');
      style.id = 'nacho-dragdrop-styles';
      style.textContent = `
        .nacho-dragdrop-toggle-btn {
          display: inline-flex !important;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
          min-width: 32px;
          min-height: 32px;
          margin-left: 8px;
          padding: 0;
          background: #0078d4;
          border: none;
          border-radius: 50%;
          cursor: pointer;
          color: white;
          transition: all 0.2s ease;
          vertical-align: middle;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
        }

        .nacho-dragdrop-toggle-btn:hover {
          background: #106ebe;
          box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
          transform: translateY(-1px);
        }

        .nacho-dragdrop-toggle-btn:active {
          background: #005a9e;
          transform: translateY(0);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
        }

        .nacho-dragdrop-toggle-btn.active {
          background: #107c10;
        }

        .nacho-dragdrop-toggle-btn.active:hover {
          background: #0e6b0e;
        }

        .nacho-dragdrop-reset-btn {
          display: inline-flex !important;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
          min-width: 32px;
          min-height: 32px;
          margin-left: 8px;
          padding: 0;
          background: #d13438;
          border: none;
          border-radius: 50%;
          cursor: pointer;
          color: white;
          transition: all 0.2s ease;
          vertical-align: middle;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
        }

        .nacho-dragdrop-reset-btn:hover {
          background: #a72f32;
          box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
          transform: translateY(-1px);
        }

        .nacho-dragdrop-reset-btn:active {
          background: #8a2629;
          transform: translateY(0);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
        }

        .nacho-draggable-section {
          cursor: move !important;
          transition: all 0.2s ease;
          position: relative;
        }

        .nacho-draggable-section::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          border: 2px dashed #0078d4;
          pointer-events: none;
          opacity: 0.5;
          border-radius: 4px;
        }

        .nacho-dragging {
          opacity: 0.5;
        }

        .nacho-drag-over {
          border: 2px solid #0078d4 !important;
          background: rgba(0, 120, 212, 0.05) !important;
        }
      `;
      document.head.appendChild(style);
    }

    // Create reset button
    const resetBtn = document.createElement('button');
    resetBtn.className = 'nacho-dragdrop-reset-btn';
    resetBtn.setAttribute('type', 'button');
    resetBtn.setAttribute('aria-label', 'Reset section layout');
    resetBtn.setAttribute('data-custom-control', 'nacho-dragdrop-reset');
    resetBtn.title = 'Reset to default layout';
    resetBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M21 3v5h-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M3 21v-5h5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;

    // Insert buttons right after the copy button
    copyButton.parentNode.insertBefore(toggleBtn, copyButton.nextSibling);
    copyButton.parentNode.insertBefore(resetBtn, toggleBtn.nextSibling);

    // Add click handler for toggle
    toggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleDragDropMode();
    });

    // Add click handler for reset
    resetBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      await resetSectionLayout();
    });

    updateToggleButton();
  }

  // Update toggle button appearance
  function updateToggleButton() {
    const btn = document.querySelector('.nacho-dragdrop-toggle-btn');
    if (btn) {
      if (dragDropEnabled) {
        btn.classList.add('active');
        btn.title = 'Exit customize mode';
      } else {
        btn.classList.remove('active');
        btn.title = 'Customize layout';
      }
    }
  }

  // Setup section customization on individual case pages
  async function setupSectionCustomization() {
    // Don't run on case list pages
    if (isCaseListPage()) return;

    // Check if feature is enabled
    const sync = await chrome.storage.sync.get(['enableSectionReordering']);
    if (sync.enableSectionReordering === false) {
      return;
    }

    // Wait for sections to load
    const checkSections = setInterval(async () => {
      const sectionHeaders = document.querySelectorAll('h2[data-id^="form-sectionHeader-"]');
      if (sectionHeaders.length > 0) {
        clearInterval(checkSections);

        // Apply saved layout
        await applySectionLayout();

        // Setup drag events
        setupDragEvents();
      }
    }, 500);

    // Stop checking after 10 seconds
    setTimeout(() => clearInterval(checkSections), 10000);
  }

  // Setup fuzzy search button for Program field
  function setupProgramFuzzySearch() {
    // Only run on individual case pages
    const url = window.location.href;
    if (!url.includes('etn=incident') || !url.includes('pagetype=entityrecord')) {
      return;
    }

    console.log('[Dynamics Helper] Setting up program search button');


    // Program categories list
    const items = [
      'Administrative: Account Question',
      'Administrative: Customer Non-Data Question',
      'Administrative: dev.socrata',
      'Administrative: Education Portal: Access',
      'Administrative: Education Portal: Content',
      'Administrative: Knowledge Base Content',
      'Administrative: Non Customer',
      'Administrative: Sales',
      'Administrative: Support Process',
      'Asset Management: Activity Log',
      'Asset Management: Approvals',
      'Asset Management: Approvals API',
      'Asset Management: Asset Manager',
      'Asset Management: Bulk Custom Tasks',
      'Asset Management: Discovery API',
      'Asset Management: Federations',
      'Asset Management: Managing Asset Collaborators',
      'Asset Management: Managing Asset Owners',
      'Asset Management: Managing Asset Viewers',
      'Asset Management: Managing Featured Content',
      'Asset Management: Metadata',
      'Asset Management: Metadata API',
      'Asset Management: Search Suggestion API',
      'Asset Management: System Datasets',
      'Data Ingress: Archival',
      'Data Ingress: Classic Esri Single layer connector',
      'Data Ingress: Datatypes',
      'Data Ingress: DSMAPI',
      'Data Ingress: DSMP',
      'Data Ingress: Geocoding',
      'Data Ingress: NET DSMAPI',
      'Data Ingress: Publishing API',
      'Data Ingress: Replication',
      'Data Ingress: Socrata-py',
      'Data Ingress: Transforms',
      'Data Ingress: Working Copies',
      'Data Integrations: Datasync',
      'Data Integrations: Deploy',
      'Data Integrations: ESRI Connector',
      'Data Integrations: FME',
      'Data Integrations: Gateways',
      'Data Integrations: JSON Connector',
      'Data Interaction: Alerts',
      'Data Interaction: Classic Map Visualizations',
      'Data Interaction: Classic Visualizations',
      'Data Interaction: Collocation / Joins',
      'Data Interaction: Customer Data Question',
      'Data Interaction: Data Exports',
      'Data Interaction: Data.json',
      'Data Interaction: Derived View Workflow',
      'Data Interaction: Exploration Canvas',
      'Data Interaction: Filtering and Rolling Up',
      'Data Interaction: Forms',
      'Data Interaction: Grid View',
      'Data Interaction: Joins',
      'Data Interaction: New Map Visualizations',
      'Data Interaction: New Visualizations',
      'Data Interaction: New Viz Embeds',
      'Data Interaction: Notifications',
      'Data Interaction: Odata',
      'Data Interaction: Primer/Overview Page',
      'Data Interaction: Resource API',
      'Data Interaction: Restore Asset',
      'Data Interaction: SDP Embeds',
      'Data Interaction: Secured Views',
      'Data Interaction: SoQL',
      'Data Interaction: SoQL Query Editor/SoQL-Based Views',
      'Data Interaction: Spatial Lens',
      'Performance & Reporting: Global Filter Bar in Stories',
      'Performance & Reporting: Measures',
      'Performance & Reporting: Perspectives',
      'Performance & Reporting: Perspectives - Custom Themes',
      'Performance & Reporting: Perspectives - Flexible Layouts',
      'Performance & Reporting: Perspectives - In-Situ Content',
      'Performance & Reporting: Perspectives - Scheduled Send/Watch',
      'Performance & Reporting: Perspectives - Story Management',
      'Performance & Reporting: Perspectives - Super Admin Actions',
      'Performance & Reporting: Perspectives - Viz and Content',
      'Platform Wide: Accessibility',
      'Platform Wide: DNS/SSL',
      'Platform Wide: Domain Creation',
      'Platform Wide: Outages',
      'Platform Wide: Security',
      'Platform Wide: Site Lockdown',
      'Platform Wide: Site Turn Downs',
      'Site Management: App Configuration',
      'Site Management: Audit API',
      'Site Management: Custom Emails',
      'Site Management: Custom Facets',
      'Site Management: Custom Header',
      'Site Management: Custom Homepage Templates',
      'Site Management: Custom Metadata',
      'Site Management: Custom Supported Tools/ETLs',
      'Site Management: Data Catalog',
      'Site Management: Dataset Suggestions',
      'Site Management: Homepage Templates',
      'Site Management: Internal Header',
      'Site Management: Localization',
      'Site Management: Organization Dashboards',
      'Site Management: Site Appearance',
      'User Account Management: Administering Users',
      'User Account Management: Configurable Roles',
      'User Account Management: Logging in and Signing Up',
      'User Account Management: Rights and Permissions',
      'User Account Management: SSO Certificate Renewal Request',
      'User Account Management: SSO Implementation',
      'User Account Management: SSO Other',
      'User Account Management: Teams',
      'User Account Management: Two Factor Authentication',
      'User Account Management: User Invites',
      'User Account Management: Users API'
    ];

    // Function to add button to Program label
    const addButtonToProgramLabel = (observer) => {
      // Try multiple selectors
      let programLabel = document.querySelector('label[id*="tyl_productdimensionid-field-label"]');

      if (!programLabel) {
        // Try alternative: look for label with text "Program"
        const allLabels = document.querySelectorAll('label');
        for (const label of allLabels) {
          if (label.textContent.trim() === 'Program') {
            programLabel = label;
            break;
          }
        }
      }

      if (!programLabel) {
        console.log('[Dynamics Helper] Program label not found');
        return false;
      }

      console.log('[Dynamics Helper] Found program label, adding button');

      if (programLabel.querySelector('.program-fuzzy-btn')) {
        console.log('[Dynamics Helper] Program button already exists');
        return false;
      }

      console.log('[Dynamics Helper] Found Program label, adding button');


      // Create button with search icon SVG
      const button = document.createElement('button');
      button.className = 'program-fuzzy-btn';
      button.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
          <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z"/>
        </svg>
      `;
      button.title = 'Search Program';

      // Add matching styles
      if (!document.head.querySelector('#program-fuzzy-btn-style')) {
        const style = document.createElement('style');
        style.id = 'program-fuzzy-btn-style';
        style.textContent = `
          .program-fuzzy-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 32px;
            height: 32px;
            margin-left: 12px;
            padding: 6px;
            background: #0078d4;
            border: none;
            border-radius: 50%;
            cursor: pointer;
            transition: all 0.2s ease;
            color: white;
            vertical-align: middle;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
          }

          .program-fuzzy-btn:hover {
            background: #106ebe;
            box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
            transform: translateY(-1px);
          }

          .program-fuzzy-btn:active {
            background: #005a9e;
            transform: translateY(0);
            box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
          }
        `;
        document.head.appendChild(style);
      }

      // Create modal HTML
      const createModal = () => {
        const modal = document.createElement('div');
        modal.className = 'program-fuzzy-modal';
        modal.style.cssText = `
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.5);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 10000;
        `;

        const modalContent = document.createElement('div');
        modalContent.style.cssText = `
          background: white;
          border-radius: 8px;
          padding: 24px;
          width: 400px;
          max-height: 500px;
          display: flex;
          flex-direction: column;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
        `;

        const title = document.createElement('h3');
        title.textContent = 'Search Program';
        title.style.cssText = `
          margin: 0 0 16px 0;
          font-size: 18px;
          font-weight: 600;
        `;

        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.placeholder = 'Type to search...';
        searchInput.style.cssText = `
          padding: 8px 12px;
          border: 1px solid #ccc;
          border-radius: 4px;
          font-size: 14px;
          margin-bottom: 12px;
        `;

        const resultsList = document.createElement('div');
        resultsList.style.cssText = `
          flex: 1;
          overflow-y: auto;
          border: 1px solid #eee;
          border-radius: 4px;
        `;

        // Improved fuzzy search function
        const fuzzySearch = (query, items) => {
          if (!query) return items;
          const lowerQuery = query.toLowerCase();

          return items
            .map(item => {
              const lowerItem = item.toLowerCase();

              // Check for exact substring match (highest priority)
              if (lowerItem.includes(lowerQuery)) {
                const index = lowerItem.indexOf(lowerQuery);
                // Prefer matches at word boundaries
                const isWordBoundary = index === 0 || lowerItem[index - 1] === ' ' || lowerItem[index - 1] === ':';
                return { item, score: 10000 + (isWordBoundary ? 1000 : 0) - index, matches: true };
              }

              // Fuzzy match - characters in order
              let score = 0;
              let queryIndex = 0;
              let lastMatchIndex = -1;

              for (let i = 0; i < lowerItem.length && queryIndex < lowerQuery.length; i++) {
                if (lowerItem[i] === lowerQuery[queryIndex]) {
                  // Bonus for consecutive characters
                  if (lastMatchIndex === i - 1) {
                    score += 10;
                  } else {
                    score += 1;
                  }

                  // Bonus for word boundary matches
                  if (i === 0 || lowerItem[i - 1] === ' ' || lowerItem[i - 1] === ':') {
                    score += 5;
                  }

                  lastMatchIndex = i;
                  queryIndex++;
                }
              }

              return { item, score, matches: queryIndex === lowerQuery.length };
            })
            .filter(result => result.matches)
            .sort((a, b) => b.score - a.score)
            .map(result => result.item);
        };

        // Group items by category
        const groupItemsByCategory = (items) => {
          const grouped = {};
          items.forEach(item => {
            const colonIndex = item.indexOf(':');
            if (colonIndex > 0) {
              const category = item.substring(0, colonIndex);
              const subcategory = item.substring(colonIndex + 2); // Skip ": "
              if (!grouped[category]) {
                grouped[category] = [];
              }
              grouped[category].push({ full: item, sub: subcategory });
            }
          });
          return grouped;
        };

        // Render hierarchical view
        const renderHierarchical = (grouped) => {
          resultsList.innerHTML = '';
          const categories = Object.keys(grouped).sort();

          categories.forEach(category => {
            // Category header
            const categoryHeader = document.createElement('div');
            categoryHeader.style.cssText = `
              padding: 10px 12px;
              cursor: pointer;
              border-bottom: 1px solid #eee;
              font-weight: 600;
              background: #f8f8f8;
              display: flex;
              align-items: center;
              gap: 8px;
            `;

            const arrow = document.createElement('span');
            arrow.textContent = '▶';
            arrow.style.cssText = `
              font-size: 10px;
              transition: transform 0.2s;
            `;

            const categoryName = document.createElement('span');
            categoryName.textContent = category;

            const count = document.createElement('span');
            count.textContent = `(${grouped[category].length})`;
            count.style.cssText = `
              color: #999;
              font-weight: normal;
              font-size: 12px;
            `;

            categoryHeader.appendChild(arrow);
            categoryHeader.appendChild(categoryName);
            categoryHeader.appendChild(count);

            // Subcategories container
            const subcategoriesContainer = document.createElement('div');
            subcategoriesContainer.style.cssText = `
              display: none;
              background: white;
            `;

            grouped[category].forEach(item => {
              const subItem = document.createElement('div');
              subItem.textContent = item.sub;
              subItem.style.cssText = `
                padding: 8px 12px 8px 32px;
                cursor: pointer;
                border-bottom: 1px solid #f0f0f0;
                transition: background 0.2s;
                font-size: 13px;
              `;

              subItem.addEventListener('mouseenter', () => {
                subItem.style.background = '#f0f0f0';
              });

              subItem.addEventListener('mouseleave', () => {
                subItem.style.background = 'white';
              });

              subItem.addEventListener('click', async () => {
                console.log('[Dynamics Helper] Selected:', item.full);

                // Copy to clipboard
                try {
                  await navigator.clipboard.writeText(item.full);

                  // Show visual confirmation
                  const originalText = subItem.textContent;
                  const originalBg = subItem.style.background;
                  subItem.textContent = '✓ Copied!';
                  subItem.style.background = '#4ade80';
                  subItem.style.color = 'white';
                  subItem.style.fontWeight = '600';

                  // Close modal after delay
                  setTimeout(() => {
                    document.body.removeChild(modal);
                  }, 800);
                } catch (err) {
                  console.error('[Dynamics Helper] Failed to copy:', err);
                  subItem.textContent = '✗ Copy failed';
                  subItem.style.background = '#ef4444';
                  subItem.style.color = 'white';
                  setTimeout(() => {
                    subItem.textContent = originalText;
                    subItem.style.background = 'white';
                    subItem.style.color = '';
                  }, 1500);
                }
              });

              subcategoriesContainer.appendChild(subItem);
            });

            // Toggle subcategories
            let isExpanded = false;
            categoryHeader.addEventListener('click', () => {
              isExpanded = !isExpanded;
              subcategoriesContainer.style.display = isExpanded ? 'block' : 'none';
              arrow.style.transform = isExpanded ? 'rotate(90deg)' : 'rotate(0deg)';
            });

            resultsList.appendChild(categoryHeader);
            resultsList.appendChild(subcategoriesContainer);
          });
        };

        // Render flat search results
        const renderFlat = (results) => {
          resultsList.innerHTML = '';

          if (results.length === 0) {
            const emptyDiv = document.createElement('div');
            emptyDiv.textContent = 'No results found';
            emptyDiv.style.cssText = `
              padding: 16px;
              text-align: center;
              color: #999;
            `;
            resultsList.appendChild(emptyDiv);
            return;
          }

          results.forEach(result => {
            const resultItem = document.createElement('div');
            resultItem.textContent = result;
            resultItem.style.cssText = `
              padding: 10px 12px;
              cursor: pointer;
              border-bottom: 1px solid #eee;
              transition: background 0.2s;
              font-size: 13px;
            `;

            resultItem.addEventListener('mouseenter', () => {
              resultItem.style.background = '#f0f0f0';
            });

            resultItem.addEventListener('mouseleave', () => {
              resultItem.style.background = 'white';
            });

            resultItem.addEventListener('click', async () => {
              console.log('[Dynamics Helper] Selected:', result);

              // Copy to clipboard
              try {
                await navigator.clipboard.writeText(result);

                // Show visual confirmation
                const originalText = resultItem.textContent;
                resultItem.textContent = '✓ Copied!';
                resultItem.style.background = '#4ade80';
                resultItem.style.color = 'white';
                resultItem.style.fontWeight = '600';

                // Close modal after delay
                setTimeout(() => {
                  document.body.removeChild(modal);
                }, 800);
              } catch (err) {
                console.error('[Dynamics Helper] Failed to copy:', err);
                resultItem.textContent = '✗ Copy failed';
                resultItem.style.background = '#ef4444';
                resultItem.style.color = 'white';
                setTimeout(() => {
                  resultItem.textContent = originalText;
                  resultItem.style.background = 'white';
                  resultItem.style.color = '';
                }, 1500);
              }
            });

            resultsList.appendChild(resultItem);
          });
        };

        // Initial render - hierarchical view
        const grouped = groupItemsByCategory(items);
        renderHierarchical(grouped);

        // Search on input
        searchInput.addEventListener('input', (e) => {
          const query = e.target.value;
          if (query.trim() === '') {
            // Show hierarchical view when search is empty
            renderHierarchical(grouped);
          } else {
            // Show flat search results when searching
            const results = fuzzySearch(query, items);
            renderFlat(results);
          }
        });

        // Auto-focus search input
        setTimeout(() => searchInput.focus(), 100);

        // Close on background click
        modal.addEventListener('click', (e) => {
          if (e.target === modal) {
            document.body.removeChild(modal);
          }
        });

        // Close on Escape key
        const handleEscape = (e) => {
          if (e.key === 'Escape') {
            document.body.removeChild(modal);
            document.removeEventListener('keydown', handleEscape);
          }
        };
        document.addEventListener('keydown', handleEscape);

        modalContent.appendChild(title);
        modalContent.appendChild(searchInput);
        modalContent.appendChild(resultsList);
        modal.appendChild(modalContent);

        return modal;
      };

      // Button click handler
      button.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const modal = createModal();
        document.body.appendChild(modal);
      });

      // Insert button next to label
      programLabel.appendChild(button);

      // Watch for button removal (similar to timeline button)
      const buttonObserver = new MutationObserver(() => {
        if (!document.contains(button)) {
          buttonObserver.disconnect();
          if (labelObserver) labelObserver.disconnect();
          setTimeout(() => {
            setupProgramFuzzySearch();
          }, 3000);
        }
      });

      // Observe the button's parent for changes
      if (programLabel) {
        buttonObserver.observe(programLabel, {
          childList: true,
          subtree: false
        });
      }

      // Also observe the label's parent section (in case whole section is replaced)
      const programSection = programLabel.closest('section');
      if (programSection) {
        const sectionObserver = new MutationObserver(() => {
          if (!document.contains(button)) {
            sectionObserver.disconnect();
            buttonObserver.disconnect();
            if (labelObserver) labelObserver.disconnect();
            setTimeout(() => {
              setupProgramFuzzySearch();
            }, 3000);
          }
        });
        sectionObserver.observe(programSection, {
          childList: true,
          subtree: true
        });
      }

      // Disconnect label observer once button is added
      if (labelObserver) {
        labelObserver.disconnect();
      }

      return true;
    };

    // Try immediately
    if (addButtonToProgramLabel(null)) {
      return;
    }

    // Use MutationObserver to watch for the label to appear
    const labelObserver = new MutationObserver((mutations, obs) => {
      // Only check when relevant changes happen (added nodes)
      const hasAddedNodes = mutations.some(mutation => mutation.addedNodes.length > 0);
      if (!hasAddedNodes) return;

      addButtonToProgramLabel(obs);
    });

    labelObserver.observe(document.body, {
      childList: true,
      subtree: true
    });

    // Safety timeout to disconnect observer
    setTimeout(() => {
      labelObserver.disconnect();
    }, 15000);
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Initialize section customization
  setupSectionCustomization();

  // Setup program fuzzy search button on individual case pages
  setupProgramFuzzySearch();

  // Watch for URL changes (Dynamics is a SPA)
  let lastUrl = window.location.href;
  const urlObserver = new MutationObserver(() => {
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;

      // Re-initialize on URL change
      setTimeout(() => {
        init();
        setupSectionCustomization();
        setupProgramFuzzySearch();

        // Check for stored message toast on portal comment pages
        showStoredMessageToast();
      }, 500);
    }
  });

  // Observe the entire document for navigation changes
  urlObserver.observe(document.body, {
    childList: true,
    subtree: true
  });
})();
