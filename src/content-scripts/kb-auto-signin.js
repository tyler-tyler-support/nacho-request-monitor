// content-scripts/kb-auto-signin.js
// Automatically clicks the sign-in button on Socrata knowledge base if not logged in

(function() {
  'use strict';

  // Flag to track if user manually logged out
  const AUTO_LOGIN_DISABLED_KEY = 'nacho_auto_login_disabled_expiry';

  // Check if auto-login is enabled in settings
  async function isAutoLoginEnabledInSettings() {
    return new Promise((resolve) => {
      chrome.storage.sync.get('kbAutoLoginEnabled', (result) => {
        // Default to true if not set
        const enabled = result.kbAutoLoginEnabled ?? true;
        resolve(enabled);
      });
    });
  }

  // Check if auto-login is currently disabled (due to manual logout)
  async function isAutoLoginDisabled() {
    return new Promise((resolve) => {
      chrome.storage.local.get(AUTO_LOGIN_DISABLED_KEY, (result) => {
        const expiry = result[AUTO_LOGIN_DISABLED_KEY];

        if (expiry && Date.now() < expiry) {
          console.log('[Nacho Request] Auto-login is disabled until', new Date(expiry).toLocaleTimeString());
          resolve(true);
        } else {
          // Expired or not set, clear the flag
          if (expiry) {
            chrome.storage.local.remove(AUTO_LOGIN_DISABLED_KEY);
            console.log('[Nacho Request] Auto-login disabled flag expired');
          }
          resolve(false);
        }
      });
    });
  }

  // Disable auto-login for 5 minutes after manual logout
  function disableAutoLogin() {
    const expiryTime = Date.now() + 5 * 60 * 1000;
    chrome.storage.local.set({ [AUTO_LOGIN_DISABLED_KEY]: expiryTime }, () => {
      console.log('[Nacho Request] Auto-login disabled for 5 minutes after manual logout until', new Date(expiryTime).toLocaleTimeString());
    });
  }

  // Watch for sign-out button clicks
  function watchForSignOut() {
    // Use event delegation on document to catch the sign-out click
    document.addEventListener('click', (e) => {
      const target = e.target;
      // Check if the clicked element is the sign-out link
      if (target.matches('a[href*="/access/logout"]') ||
          target.closest('a[href*="/access/logout"]')) {
        console.log('[Nacho Request] Sign out button clicked, disabling auto-login');
        disableAutoLogin();
      }
    }, true); // Use capture phase to catch it early
  }

  // Function to show toast notification
  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'kb-notification kb-notification-success';
    toast.textContent = message;

    // Add styles if not already added
    if (!document.head.querySelector('#kb-notification-style')) {
      const style = document.createElement('style');
      style.id = 'kb-notification-style';
      style.textContent = `
        .kb-notification {
          position: fixed;
          right: 24px;
          padding: 12px 20px;
          border-radius: 4px;
          font-size: 14px;
          font-weight: 500;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          z-index: 10001;
          animation: kb-slideIn 0.3s ease;
          margin-bottom: 8px;
        }
        .kb-notification-success {
          background: #10b981;
          color: white;
        }
        @keyframes kb-slideIn {
          from { transform: translateX(400px); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes kb-slideOut {
          from { transform: translateX(0); opacity: 1; }
          to { transform: translateX(400px); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
    }

    // Position at top
    toast.style.top = '24px';

    document.body.appendChild(toast);

    // Remove after 3 seconds
    setTimeout(() => {
      toast.style.animation = 'kb-slideOut 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // Check if we're on the Zendesk login page
  function isZendeskLoginPage() {
    return window.location.href.startsWith('https://socrata.zendesk.com/auth/v2/login/signin');
  }

  // Check if we successfully logged in and are back on the knowledge base
  function isLoggedInKnowledgeBase() {
    return window.location.href.startsWith('https://support.socrata.com/hc/') &&
           !document.querySelector('a.login[data-auth-action="signin"]');
  }

  // Function to find and click the agent sign-in link on Zendesk page
  function clickAgentSignIn() {
    // Look for the agent sign-in link with class "switch_link role agent"
    const agentSignInLink = document.querySelector('a.switch_link.role.agent');

    if (agentSignInLink) {
      console.log('[Nacho Request] Found agent sign-in link on Zendesk page, clicking...');
      agentSignInLink.click();
      // Don't show toast here - wait until we're back on the knowledge base
      return true;
    }

    return false;
  }

  // Function to find and click the sign-in button
  function clickSignInButton() {
    // Look for the sign-in link with the specific attributes
    const signInButton = document.querySelector('a.login[data-auth-action="signin"]');

    if (signInButton) {
      console.log('[Nacho Request] Found sign-in button, clicking...');
      signInButton.click();
      // Don't show toast here - wait until we're back and logged in
      return true;
    }

    return false;
  }

  // Show success toast only when back on knowledge base and logged in
  function checkAndShowSuccessToast() {
    if (isLoggedInKnowledgeBase()) {
      console.log('[Nacho Request] Successfully logged in to knowledge base');
      showToast('🔐 Successfully signed in');
      return true;
    }
    return false;
  }

  // Try both actions (sign-in button and agent sign-in link)
  async function tryAutoSignIn() {
    // Check if auto-login is enabled in settings
    const enabledInSettings = await isAutoLoginEnabledInSettings();
    if (!enabledInSettings) {
      console.log('[Nacho Request] Auto-login is disabled in settings');
      return false;
    }

    // Check if auto-login is disabled (user manually logged out)
    const disabled = await isAutoLoginDisabled();
    if (disabled) {
      console.log('[Nacho Request] Auto-login is disabled after manual logout');
      return false;
    }

    // On Zendesk login page, click agent sign-in link
    if (isZendeskLoginPage()) {
      return clickAgentSignIn();
    }
    // On knowledge base, click sign-in button or check if already logged in
    return clickSignInButton() || checkAndShowSuccessToast();
  }

  // Start watching for sign-out button clicks
  watchForSignOut();

  // Try to click immediately when script loads
  tryAutoSignIn().then((success) => {
    if (success) {
      console.log('[Nacho Request] Auto sign-in triggered on page load');
    } else {
      // If button not found immediately, wait for DOM to be fully loaded
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', async () => {
          const success = await tryAutoSignIn();
          if (success) {
            console.log('[Nacho Request] Auto sign-in triggered after DOM loaded');
          }
        });
      } else {
        // DOM already loaded, but button might appear later (dynamic content)
        // Use MutationObserver to watch for the button appearing
        const observer = new MutationObserver(async (mutations, obs) => {
          const success = await tryAutoSignIn();
          if (success) {
            console.log('[Nacho Request] Auto sign-in triggered after DOM mutation');
            obs.disconnect(); // Stop observing once we've clicked
          }
        });

        // Observe changes to the body and its descendants
        observer.observe(document.body, {
          childList: true,
          subtree: true
        });

        // Stop observing after 5 seconds to avoid wasting resources
        setTimeout(() => {
          observer.disconnect();
          console.log('[Nacho Request] Auto sign-in observer stopped after timeout');
        }, 5000);
      }
    }
  });
})();
