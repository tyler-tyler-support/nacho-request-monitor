import type { Page } from '@playwright/test';

export const NAV_TABS = ['dashboard', 'requests', 'api', 'tools', 'cases', 'calendar', 'automate'] as const;

export const clickTab = async (page: Page, name: string) => {
  await page.locator(`forge-tab[name=${name}]`).evaluate((el) => (el as HTMLElement).click());
  await page.waitForTimeout(500);
};

/** Elements that scroll horizontally although they should fit (the 800px-popup overflow bugs #39/#40). */
export const horizontalOverflow = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) out.push(`document ${root.scrollWidth}>${root.clientWidth}`);
    document.querySelectorAll('body *').forEach((el) => {
      const cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowX) && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
        out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} ${el.scrollWidth}>${el.clientWidth}`);
      }
    });
    return out;
  });

export const undefinedForgeElements = (page: Page) =>
  page.evaluate(() =>
    [...new Set([...document.querySelectorAll('*')].map((e) => e.tagName.toLowerCase()))].filter(
      (t) => t.startsWith('forge-') && !customElements.get(t)
    )
  );

/** Clicks the first button-like element whose aria-label or text equals `label`. */
export const clickButton = (page: Page, label: string) =>
  page.evaluate((l) => {
    const btn = [...document.querySelectorAll<HTMLElement>('button, forge-button, forge-icon-button')].find(
      (b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === l
    );
    btn!.click();
  }, label);

/**
 * Layout invariants as text, one line per violation ("tag.class: reason"). Walks open shadow roots.
 * Flags: elements past the viewport's right edge, scrollable horizontal overflow, and visible text in a zero-size box.
 */
export const layoutViolations = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    const name = (el: Element) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''}`;
    const walk = (root: Document | ShadowRoot | Element) => {
      root.querySelectorAll('*').forEach((el) => {
        if (el.shadowRoot) walk(el.shadowRoot);
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[hidden]')) return;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > vw + 1 && !el.closest('[style*="position: fixed"]') && cs.position !== 'fixed' && cs.position !== 'absolute') {
          out.push(`${name(el)}: extends ${Math.round(r.right - vw)}px past viewport (${vw}px)`);
        }
        if (/(auto|scroll)/.test(cs.overflowX) && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
          out.push(`${name(el)}: scrolls horizontally ${el.scrollWidth}>${el.clientWidth}`);
        }
        if (['option', 'optgroup', 'style', 'script', 'title', 'template'].includes(el.tagName.toLowerCase())) return;
        const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim());
        if (ownText && (r.width === 0 || r.height === 0) && cs.position !== 'absolute') out.push(`${name(el)}: has text but zero size`);
      });
    };
    walk(document);
    return [...new Set(out)];
  });
