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
