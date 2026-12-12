# Dev notes (moved out of CLAUDE.md)

Read when packaging a release or driving Chrome via the DevTools MCP.

### Packaging for distribution

`webpack.config.js` sets `devtool: 'cheap-module-source-map'` unconditionally, so every build — dev or production — writes `.map` files into `dist/` (`popup.js.map` alone is ~2.3 MB, dwarfing the ~900 KB `popup.js` it maps). Those maps are worth keeping in `dist/` for local debugging of a "production" build via `chrome://extensions/` → service worker/popup inspect, but they have no reason to ship — end users' browsers never load them.

`npm run package` handles this: it runs `npm run build`, then zips the *contents* of `dist/` (not the `dist/` folder itself, so `manifest.json` lands at the zip root as the Chrome Web Store expects) into `nacho-request-monitor.zip` at the repo root, excluding `*.map` files. That zip is what you'd upload to the Web Store or hand off for distribution — load `dist/` directly (unpacked) for day-to-day development instead. `*.zip` is gitignored; treat it as a build artifact, not something to commit.

### Chrome DevTools MCP

**The MCP cannot load or inspect this extension.** It refuses `chrome://` URLs (so no `chrome://extensions/` reload) and, in practice, never loaded the unpacked `dist/` even with the flag below. Use it for the web demo (`dist-web/index.html`, see above). To verify the **real** extension (popup at 800px, service worker, CSP, console errors), use `npm run test:e2e` (`e2e/`, Playwright Test with a persistent-context fixture in `e2e/fixtures.ts`). It needs Playwright's bundled Chromium (`npx playwright install chromium`): branded Chrome 137+ ignores `--load-extension`. The `failOnPageIssues` auto-fixture fails any test on a console error/warning, uncaught exception, CSP block or failed request on an extension page; known, tracked noise is allow-listed in `KNOWN_NOISE` in `e2e/fixtures.ts` with its issue number (remove the entry when the issue is fixed). The reporter (`e2e/reporter.ts`) prints one line when green; on failure it prints the error and a `npx playwright show-trace` command (CI uploads `test-results/` as an artifact). Accessibility (axe) checks were removed as out of scope (#77).

The MCP has one setup gotcha that will silently break browser work if missed:

- **`--disable-extensions` is on by default.** The MCP server launches Chrome with this flag for isolation, which means an unpacked extension will not load at all through it until overridden. Fix: add `--ignoreDefaultChromeArg=--disable-extensions` to the server's args in `~/.claude/mcp.json`:
  ```json
  {
    "mcpServers": {
      "chrome-devtools": {
        "command": "npx",
        "args": ["chrome-devtools-mcp@latest", "--ignoreDefaultChromeArg=--disable-extensions"]
      }
    }
  }
  ```
  This requires a Claude Code restart to take effect.
- **Never run Claude Code with `sudo`** — the MCP Chrome profile at `~/.cache/chrome-devtools-mcp/chrome-profile/` is owned by the regular user, and running as root causes permission conflicts and "browser already running" failures.
- If you hit a stuck/locked browser ("already running" errors), clear stale lock files before retrying:
  ```bash
  rm -f ~/.cache/chrome-devtools-mcp/chrome-profile/Singleton{Lock,Cookie,Socket}
  ```

(Source: `../nacho-request/CHROME_DEVTOOLS_MCP_NOTES.md`, documented 2026-08-07.)
