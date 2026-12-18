import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

const markdown = readFileSync('tests/fixtures/scroll-affordance.md', 'utf8');
const themes = ['library', 'lamplight', 'manual', 'console', 'contrast'] as const;

async function openDocument(page: Page, theme: typeof themes[number]) {
  await page.addInitScript(
    ([md, t]) => {
      localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: t }));
      localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown: md, name: 'scroll-affordance.md' }));
    },
    [markdown, theme],
  );
  await page.goto('/read');
  await page.addStyleTag({ content: ':root { --reader-width: 560px !important; }' });
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('article.markdown .mermaid svg')).toBeVisible();
}

test('keyboard scrolls wide tables, code and equations when the reader is narrow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  await openDocument(page, 'manual');
  const reader = page.getByRole('article');
  async function scrollRight(name: string) {
    const region = reader.getByRole('group', { name });
    await expect(region).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  }

  await reader.getByRole('separator', { name: 'Resize Column A column' }).press('Shift+Tab');
  await scrollRight('Scrollable table');
  await reader.getByRole('button', { name: 'Copy' }).first().press('Tab');
  await scrollRight('Scrollable code');
  await page.keyboard.press('Tab');
  await scrollRight('Scrollable equation');
  await page.keyboard.press('Tab');
  await expect(reader.getByRole('button', { name: 'Open diagram' })).toBeFocused();
});

test('last column stays in view when closing the full table', async ({ page }) => {
  await openDocument(page, 'library');
  const last = page.getByRole('separator', { name: 'Resize Column J column' });
  await last.focus();
  await expect(last).toBeInViewport();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Table detail viewer' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(last).toBeInViewport();
});

for (const theme of themes) {
  test(`scroll fade shows only on overflowing blocks (${theme})`, async ({ page }) => {
    await openDocument(page, theme);

    const reader = page.locator('article.markdown');
    // Fixed-size clip: element height differs by ~1px between macOS and Linux font metrics,
    // and Playwright cannot compare images of different sizes.
    const box = await reader.boundingBox();
    expect(box).not.toBeNull();
    await expect(page).toHaveScreenshot(`scroll-affordance-${theme}.png`, {
      clip: { x: box!.x, y: box!.y, width: 560, height: 900 },
      maxDiffPixelRatio: 0.05,
    });

    // Table, code and math overflow; mermaid scales to fit; the "Fits" blocks fit.
    const scrollers = reader.locator('.markdown-table-wrap, .code-block__scroll, .math-block, .mermaid');
    const flags = await scrollers.evaluateAll((els) =>
      els.map((el) => ({
        left: el.hasAttribute('data-scroll-left'),
        right: el.hasAttribute('data-scroll-right'),
      })),
    );
    expect(flags.filter((f) => f.right)).toHaveLength(3);
    expect(flags.filter((f) => f.left)).toHaveLength(0);

    // Scrolling to the end swaps the flags on the first table.
    const table = reader.locator('.markdown-table-wrap').first();
    await table.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
    await expect(table).toHaveAttribute('data-scroll-left', '');
    await expect(table).not.toHaveAttribute('data-scroll-right', '');
  });
}

test('keeps authored math names, roles and tab stops when the reader resizes', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'math.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(
      '<span class="math-inline" role="math" aria-label="Total" tabindex="0">x</span>\n\n' +
      `<span class="math-inline" role="math" aria-label="Sum" style="white-space: nowrap">${'x+'.repeat(23)}y</span>`,
    ),
  });
  const total = page.getByRole('math', { name: 'Total' });
  const sum = page.getByRole('math', { name: 'Sum' });
  await expect(total).toHaveAttribute('tabindex', '0');
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(sum).toHaveAttribute('tabindex', '0');
  await page.setViewportSize({ width: 1440, height: 800 });
  await expect(sum).toBeVisible();
  await expect(sum).not.toHaveAttribute('tabindex');
  await expect(total).toHaveAttribute('tabindex', '0');
});
