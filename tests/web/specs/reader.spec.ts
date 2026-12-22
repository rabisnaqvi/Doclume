import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import { inspectTableMatch } from '../../table-journey';

const longMarkdown = [
  '# Long read',
  '',
  ...Array.from({ length: 60 }, (_, i) => [
    `## Section ${i + 1}`,
    '',
    'Doclume renders Markdown locally in your browser without sending the document anywhere else at all today.',
    '',
  ].join('')),
].join('\n');
const scrollableMarkdown = readFileSync('tests/fixtures/scrollable-code.md', 'utf8');
const mermaidMarkdown = readFileSync('tests/fixtures/mermaid.md', 'utf8');
const resizableTableMarkdown = readFileSync('tests/fixtures/resizable-table.md', 'utf8');

test('keeps the matched row and search options when returning from table detail', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/resizable-table.md');
  await expect(page.getByRole('cell', { name: 'Alpha' })).toBeVisible();
  await inspectTableMatch(page);
});

test('invites feedback once after a long read, records the thumb, then never again', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'long.md' }));
    const w = window as unknown as { __beacons: string[]; navigator: Navigator };
    w.__beacons = [];
    w.navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
      if (data instanceof Blob) void data.text().then((text) => w.__beacons.push(`${String(url)} ${text}`));
      return true;
    };
  }, longMarkdown);

  await page.goto('/read');
  await expect(page.locator('article.markdown')).toContainText('Section 60');

  await page.clock.fastForward(1_000);
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  // Playwright's clock fires an interval once per fastForward call; step through the dwell.
  for (let i = 0; i < 92; i++) await page.clock.fastForward(500);

  const prompt = page.getByRole('region', { name: 'Feedback' });
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText('Enjoying Doclume?');

  await prompt.getByRole('button', { name: 'Not enjoying Doclume' }).click();
  await expect(prompt).toContainText('Sorry to hear that');
  await expect(prompt.getByRole('button', { name: /Give feedback/ })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __beacons: string[] }).__beacons[0] ?? ''))
    .toContain('{\"v\":1,\"thumb\":\"down\",\"host\":\"web\"}');

  await page.reload();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.clock.fastForward(46_000);
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeHidden();
});

async function loadLongDoc(page: Page): Promise<void> {
  await page.clock.install();
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'long.md' }));
  }, longMarkdown);
  await page.goto('/read');
  await expect(page.locator('article.markdown')).toContainText('Section 60');
}

async function showPrompt(page: Page): Promise<void> {
  const prompt = page.getByRole('region', { name: 'Feedback' });
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await page.clock.fastForward(500);
    if (await prompt.isVisible()) return;
  }
  await expect(prompt).toBeVisible();
}

test('feedback footer link present, and dismiss settles the prompt forever', async ({ page }) => {
  await loadLongDoc(page);

  const footerLink = page.getByRole('link', { name: 'Give feedback' });
  await expect(footerLink).toBeVisible();
  expect(await footerLink.getAttribute('href')).toContain('discussions/new?category=feedback');

  await showPrompt(page);
  await page.getByRole('button', { name: 'Dismiss feedback prompt' }).click();
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeHidden();

  await page.reload();
  await showPrompt(page).catch(() => {});
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeHidden();
});

test('switching documents settles an unanswered feedback prompt', async ({ page }) => {
  await loadLongDoc(page);
  await showPrompt(page);

  await page.locator('input[type=file]').setInputFiles({
    name: 'second.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(longMarkdown),
  });
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeHidden();

  await page.reload();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  for (let i = 0; i < 4; i++) await page.clock.fastForward(500);
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeHidden();
});

test('never invites feedback for a short document', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown: '# Short\n\nTiny doc.', name: 'short.md' }));
  });
  await page.goto('/read');
  await expect(page.locator('article.markdown')).toContainText('Tiny doc.');

  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  for (let i = 0; i < 92; i++) await page.clock.fastForward(500);
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeHidden();
});

test('Give feedback opens the prefilled GitHub composer for thumbs up', async ({ page }) => {
  await loadLongDoc(page);
  await showPrompt(page);

  const prompt = page.getByRole('region', { name: 'Feedback' });
  await prompt.getByRole('button', { name: 'Enjoying Doclume', exact: true }).click();
  await expect(prompt).toContainText('Glad it helps');

  const popupPromise = page.waitForEvent('popup');
  await prompt.getByRole('button', { name: /Give feedback/ }).click();
  const popup = await popupPromise;
  // Logged-out browsers detour via /login?return_to=<encoded composer URL>; decode once either way.
  await expect.poll(() => decodeURIComponent(popup.url())).toContain('discussions/new?category=feedback&body=');
  const body = decodeURIComponent(popup.url()).split('&body=')[1]!;
  expect(decodeURIComponent(body)).toContain('What worked well while reading in Doclume.\n\nHost - web');
  await popup.close();
});

test('records one anonymous usage milestone for a qualifying day and honors opt-out', async ({ page }) => {
  await page.clock.install();
  const milestonePosts: string[] = [];
  await page.route('**/api/usage-milestone', async (route) => {
    milestonePosts.push(route.request().postData() ?? '');
    await route.fulfill({ status: 204 });
  });
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'long.md' }));
  }, longMarkdown);

  await page.goto('/read');
  await expect(page.locator('article.markdown')).toContainText('Section 60');
  // Usage bar is dwell-only: no scrolling needed.
  for (let i = 0; i < 92; i++) await page.clock.fastForward(500);
  await expect.poll(() => milestonePosts.length).toBe(1);
  expect(milestonePosts[0]).toContain('{"v":1,"milestone":1,"host":"web"}');
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('doclume-usage-v1') ?? 'null'));
  expect(stored).toMatchObject({ count: 1, pending: [], reported: [1], optedOut: false });

  await page.getByRole('contentinfo').getByRole('button', { name: 'Privacy' }).click();
  const dialog = page.getByRole('dialog', { name: 'Privacy' });
  await dialog.getByRole('checkbox', { name: 'Share anonymous usage counts' }).setChecked(false);
  await expect.poll(() => page.evaluate(() =>
    (JSON.parse(localStorage.getItem('doclume-usage-v1') ?? 'null') as { optedOut?: boolean }).optedOut))
    .toBe(true);
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.reload();
  await expect(page.locator('article.markdown')).toContainText('Section 60');
  for (let i = 0; i < 92; i++) await page.clock.fastForward(500);
  expect(milestonePosts).toHaveLength(1);
});

test('retries a pending usage milestone on the next visit after a server failure', async ({ page }) => {
  await page.clock.install();
  const milestonePosts: string[] = [];
  let status = 500;
  await page.route('**/api/usage-milestone', async (route) => {
    milestonePosts.push(route.request().postData() ?? '');
    await route.fulfill({ status });
  });
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'long.md' }));
  }, longMarkdown);

  await page.goto('/read');
  await expect(page.locator('article.markdown')).toContainText('Section 60');
  for (let i = 0; i < 92; i++) await page.clock.fastForward(500);
  await expect.poll(() => milestonePosts.length).toBe(1);
  const pending = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('doclume-usage-v1') ?? 'null'));
  expect(pending).toMatchObject({ count: 1, pending: [1], reported: [] });

  status = 204;
  await page.reload();
  await expect(page.locator('article.markdown')).toContainText('Section 60');
  await expect.poll(() => milestonePosts.length).toBe(2);
  await expect.poll(() => page.evaluate(() =>
    (JSON.parse(localStorage.getItem('doclume-usage-v1') ?? 'null') as { reported?: number[] }).reported))
    .toEqual([1]);
});

test('does not count usage when the browser sends Do Not Track', async ({ page }) => {
  await page.clock.install();
  const milestonePosts: string[] = [];
  await page.route('**/api/usage-milestone', async (route) => {
    milestonePosts.push(route.request().postData() ?? '');
    await route.fulfill({ status: 204 });
  });
  await page.addInitScript((markdown) => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1' });
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'long.md' }));
  }, longMarkdown);

  await page.goto('/read');
  await expect(page.locator('article.markdown')).toContainText('Section 60');
  for (let i = 0; i < 92; i++) await page.clock.fastForward(500);
  await expect.poll(() => milestonePosts.length).toBe(0);
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('doclume-usage-v1') ?? '{"count":0}'));
  expect(stored.count).toBe(0);

  await page.getByRole('contentinfo').getByRole('button', { name: 'Privacy' }).click();
  const dialog = page.getByRole('dialog', { name: 'Privacy' });
  await expect(dialog.getByRole('checkbox', { name: 'Share anonymous usage counts' })).toBeDisabled();
  await expect(dialog.getByText('Your browser’s Do Not Track setting keeps this off.')).toBeVisible();
});

test('does not count usage for a built-in sample document', async ({ page }) => {
  await page.clock.install();
  const milestonePosts: string[] = [];
  await page.route('**/api/usage-milestone', async (route) => {
    milestonePosts.push(route.request().postData() ?? '');
    await route.fulfill({ status: 204 });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Try a sample' }).first().click();
  await expect(page.getByRole('heading', { name: 'The architecture of attention' })).toBeVisible();
  for (let i = 0; i < 92; i++) await page.clock.fastForward(500);
  await expect.poll(() => milestonePosts.length).toBe(0);
});

test('keeps code block controls pinned while scrolling horizontally', async ({ page }) => {
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'scrollable-code.md' }));
  }, scrollableMarkdown);

  await page.goto('/read');
  await page.evaluate(() => document.fonts.ready);

  const reader = page.locator('main.reader');
  const codeBlock = reader.locator('article.markdown pre').first();
  const overlay = codeBlock.locator('.code-block__overlay');
  const copyButton = codeBlock.locator('button.code-block__copy');
  const copyIcon = codeBlock.locator('.code-block__copy-icon');
  const languageLabel = codeBlock.locator('.code-block__label');
  const scroll = codeBlock.locator('.code-block__scroll').first();

  await expect(overlay).toBeVisible();
  await expect(copyIcon).toBeVisible();
  await expect(languageLabel).toHaveText('typescript');
  await expect(copyButton).toHaveText('Copy');

  const overlayBox = await overlay.boundingBox();
  const scrollBox = await scroll.boundingBox();
  expect(overlayBox).not.toBeNull();
  expect(scrollBox).not.toBeNull();
  expect(Math.abs((overlayBox?.x ?? 0) - (scrollBox?.x ?? 0))).toBeLessThan(4);
  expect((overlayBox?.y ?? 0)).toBeLessThan((scrollBox?.y ?? 0));

  const before = await copyButton.boundingBox();

  await scroll.evaluate((el) => {
    const node = el as HTMLElement;
    node.scrollLeft = Math.min(240, Math.max(0, node.scrollWidth - node.clientWidth));
  });

  const after = await copyButton.boundingBox();
  await expect(copyButton).toBeVisible();
  expect(Math.abs((after?.x ?? 0) - (before?.x ?? 0))).toBeLessThan(5);
});

test.describe('mobile code blocks', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('lays code block controls out in flow on touch screens', async ({ page }) => {
    await page.addInitScript((markdown) => {
      localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
      localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'scrollable-code.md' }));
    }, scrollableMarkdown);

    await page.goto('/read');
    await page.evaluate(() => document.fonts.ready);

    const codeBlock = page.locator('article.markdown pre').first();
    const overlay = codeBlock.locator('.code-block__overlay');
    const copyButton = codeBlock.locator('button.code-block__copy');
    const copyIcon = codeBlock.locator('.code-block__copy-icon');
    const languageLabel = codeBlock.locator('.code-block__label');
    const scroll = codeBlock.locator('.code-block__scroll').first();

    await expect(overlay).toBeVisible();
    await expect(copyIcon).toBeVisible();
    await expect(copyButton).toHaveText('Copy');
    await expect(languageLabel).toHaveText('typescript');

    const overlayBox = await overlay.boundingBox();
    const scrollBox = await scroll.boundingBox();

    expect(overlayBox).not.toBeNull();
    expect(scrollBox).not.toBeNull();
    expect(Math.abs((overlayBox?.x ?? 0) - (scrollBox?.x ?? 0))).toBeLessThan(4);
    expect((overlayBox?.y ?? 0)).toBeLessThan((scrollBox?.y ?? 0));
  });
});

test('highlights only the resized column until the next click', async ({ page }) => {
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'resizable-table.md' }));
  }, `# Column widths\n\n${resizableTableMarkdown}`);

  await page.goto('/read');
  await page.evaluate(() => document.fonts.ready);

  const wrapper = page.locator('.markdown-table-wrap').first();
  const handle = wrapper.getByRole('separator', { name: 'Resize Name column' });
  const column = wrapper.getByRole('columnheader').first();
  const cellColors = () => wrapper.getByRole('row').evaluateAll((rows) =>
    rows.map((row) => Array.from((row as HTMLTableRowElement).cells, (cell) => getComputedStyle(cell).backgroundColor)),
  );
  await expect(handle).toBeVisible();
  await expect(wrapper).not.toHaveAttribute('data-scroll-right', '');

  const handleBox = await handle.boundingBox();
  const initialWidth = (await column.boundingBox())!.width;
  const initialColors = await cellColors();
  expect(handleBox).not.toBeNull();

  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox!.x + 600, handleBox!.y + handleBox!.height / 2, { steps: 4 });

  const resizedColors = await cellColors();
  for (const [index, colors] of resizedColors.entries()) {
    expect(colors[0]).not.toBe(initialColors[index][0]);
    expect(colors.slice(1)).toEqual(initialColors[index].slice(1));
  }

  await page.mouse.up();

  expect((await column.boundingBox())!.width).toBeGreaterThan(initialWidth);
  expect(await wrapper.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  await expect(wrapper).toHaveAttribute('data-scroll-right', '');
  expect(await cellColors()).toEqual(resizedColors);

  await page.getByRole('heading', { name: 'Column widths' }).click();
  expect(await cellColors()).toEqual(initialColors);
});

test('shows resize grips under their own labels before the user hovers', async ({ page }) => {
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'lamplight' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'resizable-table.md' }));
  }, resizableTableMarkdown);

  await page.goto('/read');
  await page.evaluate(() => document.fonts.ready);

  const handles = page.locator('.markdown-table-wrap').getByRole('separator');
  await expect(handles).toHaveCount(3);

  for (const handle of await handles.all()) {
    await expect(handle).toBeVisible();
    const { gapBelowLabel, offsetFromLabel, glyph } = await handle.evaluate((element) => {
      const label = document.createRange();
      label.selectNode(element.closest('th')!.firstChild!);
      const labelBox = label.getBoundingClientRect();
      const gripBox = element.getBoundingClientRect();
      return {
        gapBelowLabel: gripBox.top - labelBox.bottom,
        offsetFromLabel: gripBox.left - labelBox.left,
        glyph: getComputedStyle(element, '::after').content,
      };
    });
    expect(gapBelowLabel).toBeGreaterThanOrEqual(0);
    expect(Math.abs(offsetFromLabel)).toBeLessThan(3);
    expect(glyph).toContain('↔');
  }
});

test('aligns headers with their authored column alignment', async ({ page }) => {
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'alignment.md' }));
  }, `# Alignment

| Left head | Center head | Right head | Plain head |
|:----------|:-----------:|-----------:|------------|
| left cell | center cell | right cell | plain cell |

<table><tr><th align="center">HTML head</th></tr><tr><td>HTML cell</td></tr></table>
`);

  await page.goto('/read');
  await page.evaluate(() => document.fonts.ready);

  await expect(page.getByRole('columnheader', { name: 'Left head' })).toHaveCSS('text-align', 'left');
  await expect(page.getByRole('columnheader', { name: 'Center head' })).toHaveCSS('text-align', 'center');
  await expect(page.getByRole('columnheader', { name: 'Right head' })).toHaveCSS('text-align', 'right');
  await expect(page.getByRole('columnheader', { name: 'Plain head' })).toHaveCSS('text-align', 'left');
  await expect(page.getByRole('cell', { name: 'left cell' })).toHaveCSS('text-align', 'left');
  await expect(page.getByRole('cell', { name: 'center cell' })).toHaveCSS('text-align', 'center');
  await expect(page.getByRole('cell', { name: 'right cell' })).toHaveCSS('text-align', 'right');
  await expect(page.getByRole('cell', { name: 'plain cell' })).toHaveCSS('text-align', 'left');
  await expect(page.getByRole('columnheader', { name: 'HTML head' })).toHaveCSS('text-align', 'center');
  await expect(page.getByRole('cell', { name: 'HTML cell' })).toHaveCSS('text-align', 'left');

  const header = page.getByRole('columnheader', { name: 'Right head' });
  const handleBox = await header.getByRole('separator').boundingBox();
  const headerBox = await header.boundingBox();
  expect(handleBox).not.toBeNull();
  expect(headerBox).not.toBeNull();
  expect(Math.abs((handleBox!.x + handleBox!.width) - (headerBox!.x + headerBox!.width))).toBeLessThan(20);
});

test('preserves neighboring widths when shrinking a column after the viewport changes', async ({ page }) => {
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'lamplight' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'widths.md' }));
  }, '| Name | Details | Status |\n| --- | --- | --- |\n| Alpha | Bravo | Charlie |');

  await page.goto('/read');
  await page.evaluate(() => document.fonts.ready);
  const table = page.getByRole('table');
  const handle = table.getByRole('separator', { name: 'Resize Name column' });
  await expect(handle).toBeVisible();
  await page.setViewportSize({ width: 490, height: 850 });

  const widths = () => table.getByRole('columnheader').evaluateAll((cells) =>
    cells.map((cell) => Math.round(cell.getBoundingClientRect().width)),
  );
  const [name, details, status] = await widths();

  await handle.press('Shift+ArrowLeft');
  expect(await widths()).toEqual([name - 32, details, status]);
  await expect(handle).toHaveAttribute('aria-valuetext', `${name - 32} pixels`);

  await handle.dblclick();
  expect(await widths()).toEqual([name, details, status]);
});

test('uses automatic widths when opening another Markdown document', async ({ page }) => {
  const markdown = '| Name | Details | Status |\n| --- | --- | --- |\n| Alpha | Bravo | Charlie |';
  await page.addInitScript((initialMarkdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'lamplight' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown: initialMarkdown, name: 'widths.md' }));
  }, markdown);

  await page.goto('/read');
  await page.evaluate(() => document.fonts.ready);
  const table = page.getByRole('table');
  const name = table.getByRole('columnheader').first();
  const handle = table.getByRole('separator', { name: 'Resize Name column' });
  const initialWidth = (await name.boundingBox())!.width;
  await handle.press('Shift+ArrowRight');
  expect((await name.boundingBox())!.width).toBeGreaterThan(initialWidth + 30);

  await page.locator('input[type="file"]').setInputFiles({
    name: 'widths.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(`Second document\n\n${markdown}`),
  });
  await expect(page.getByText('Second document')).toBeVisible();
  expect(Math.abs((await name.boundingBox())!.width - initialWidth)).toBeLessThan(2);
});

test('keeps long inline math scrollable inside a narrowed column', async ({ page }) => {
  const formula = String.raw`\frac{${Array.from({ length: 28 }, () => 'x').join('+')}}{y}`;
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'math-table.md' }));
  }, `| Formula | Result |\n| --- | --- |\n| $${formula}$ | Ready |`);

  await page.goto('/read');
  const table = page.getByRole('table');
  const math = table.locator('.math-inline').first();
  await expect(math.locator('.katex')).toBeVisible();
  const handle = table.getByRole('separator', { name: 'Resize Formula column' });
  for (let i = 0; i < 3; i++) await handle.press('Shift+ArrowLeft');

  const { scrollWidth, clientWidth, right, cellRight } = await math.evaluate((element) => {
    const cell = element.closest('td')!;
    return {
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      right: element.getBoundingClientRect().right,
      cellRight: cell.getBoundingClientRect().right,
    };
  });
  expect(scrollWidth).toBeGreaterThan(clientWidth);
  expect(right).toBeLessThanOrEqual(cellRight);
});

test('renders Mermaid on first open', async ({ page }) => {
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'mermaid.md' }));
  }, mermaidMarkdown);

  await page.goto('/read');
  await page.evaluate(() => document.fonts.ready);

  const article = page.locator('article.markdown');
  const mermaid = article.locator('.mermaid').first();
  await expect(mermaid.locator('svg')).toBeVisible();
  await expect(mermaid).not.toContainText('flowchart TD');
  await page.addStyleTag({ content: 'article.markdown .mermaid { box-sizing: border-box !important; height: 374px !important; overflow: hidden !important; }' });
  await expect(mermaid).toHaveScreenshot('reader-mermaid.png', {
    maxDiffPixelRatio: 0.02,
  });
});

test('opens Mermaid diagrams with readable fit and scrollable zoom', async ({ page }) => {
  const markdown = `# Wide diagram

\`\`\`mermaid
flowchart TD
  A["Start with a long readable label"] --> B["Inspect every corner of the rendered diagram"]
  B --> C["Keep the diagram crisp while zooming"]
  C --> D["Finish with another long readable label"]
  D --> E["Move upward and downward through the full diagram"]
  E --> F["Reach the final corner without clipping"]
\`\`\``;
  await page.addInitScript((source) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown: source, name: 'wide-diagram.md' }));
  }, markdown);

  await page.setViewportSize({ width: 720, height: 900 });
  await page.goto('/read');
  await page.evaluate(() => document.fonts.ready);

  const article = page.locator('article.markdown');
  const mermaid = article.locator('.mermaid').first();
  await expect(mermaid.locator('svg')).toBeVisible();
  await expect(mermaid).toHaveCSS('cursor', 'zoom-in');

  const openDiagram = article.getByRole('button', { name: /open diagram/i });
  await expect(openDiagram).toHaveText('Open diagram');
  expect((await openDiagram.boundingBox())!.y).toBeLessThan((await mermaid.boundingBox())!.y);
  await openDiagram.click();
  const dialog = page.getByRole('dialog', { name: 'Diagram detail viewer' });
  const viewport = dialog.locator('.doclume-media-viewer__viewport');
  const svg = dialog.locator('.mermaid svg');

  await dialog.getByRole('button', { name: 'Fit content to viewport' }).click();
  const viewportBox = (await viewport.boundingBox())!;
  expect((await svg.boundingBox())!.width).toBeCloseTo(viewportBox.width - 48, 0);

  await dialog.getByRole('button', { name: 'Zoom in' }).click();
  const zoomed = (await svg.boundingBox())!;
  expect(zoomed.x).toBeGreaterThan(viewportBox.x);
  expect(zoomed.y).toBeGreaterThan(viewportBox.y);
  expect(zoomed.width).toBeGreaterThan(viewportBox.width);
  await page.mouse.move(viewportBox.x + 150, viewportBox.y + 150);
  await page.mouse.wheel(10000, 10000);
  await expect.poll(async () => {
    const box = (await svg.boundingBox())!;
    return Math.max(box.x + box.width - viewportBox.x - viewportBox.width,
      box.y + box.height - viewportBox.y - viewportBox.height);
  }).toBeLessThanOrEqual(1);
  expect((await svg.boundingBox())!.width).toBeCloseTo(zoomed.width, 0);
  await page.mouse.wheel(-10000, -10000);
  await expect.poll(async () => (await svg.boundingBox())!.x).toBeCloseTo(zoomed.x, 0);
  await expect.poll(async () => (await svg.boundingBox())!.y).toBeCloseTo(zoomed.y, 0);
  await page.keyboard.press('f');
  await expect.poll(async () => (await svg.boundingBox())!.width).toBeCloseTo(viewportBox.width - 48, 0);
  expect((await svg.boundingBox())!.y).toBeGreaterThan(viewportBox.y);
});

test('keeps a wide sequence diagram readable at Fit in a narrow viewer', async ({ page }) => {
  const markdown = `\`\`\`mermaid
sequenceDiagram
  participant A as Application gateway
  participant B as Identity verification service
  participant C as Query processor
  participant D as Persistent storage backend
  participant E as Async notification service
  A->>B: Validate inbound request
  B->>C: Run the requested query
  C->>D: Fetch the data
  D->>E: Send response notification
\`\`\``;
  await page.setViewportSize({ width: 720, height: 900 });
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(markdown),
  });
  await expect(page.locator('article .mermaid svg')).toBeVisible();
  await page.getByRole('button', { name: /open diagram/i }).click();
  const dialog = page.getByRole('dialog', { name: 'Diagram detail viewer' });
  await dialog.getByRole('button', { name: 'Fit content to viewport' }).click();
  const viewportBox = (await dialog.locator('.doclume-media-viewer__viewport').boundingBox())!;
  const svgBox = (await dialog.locator('svg').boundingBox())!;
  expect(svgBox.x).toBeGreaterThan(viewportBox.x);
  expect(svgBox.width).toBeGreaterThan(viewportBox.width);
  await expect(dialog.getByRole('button', { name: 'Reset zoom to 100 percent' })).toBeVisible();
});

test('grows a large image after fitting its authored thumbnail to the viewer width', async ({ page }) => {
  const image = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><rect width="1600" height="1000" fill="#204060"/></svg>').toString('base64');
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'image.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(`<img alt="Corner markers" style="width: 80px; zoom: 1.5 !important;" src="data:image/svg+xml;base64,${image}">`),
  });
  const thumbnail = page.getByRole('button', { name: 'Open image: Corner markers' });
  expect((await thumbnail.boundingBox())!.width).toBe(120);
  await thumbnail.click();
  const dialog = page.getByRole('dialog', { name: 'Image detail viewer' });
  const preview = dialog.locator('img');
  const viewport = dialog.locator('.doclume-media-viewer__viewport');
  await dialog.getByRole('button', { name: 'Fit content to viewport' }).click();
  const width = (await viewport.boundingBox())!.width;
  await expect.poll(async () => (await preview.boundingBox())!.width).toBeCloseTo(width - 48, 0);
  await dialog.getByRole('button', { name: 'Zoom in' }).click();
  expect((await preview.boundingBox())!.width).toBeGreaterThan(width);
  await page.keyboard.press('Escape');
  expect((await thumbnail.boundingBox())!.width).toBe(120);
  expect(await thumbnail.evaluate((image) => image.style.getPropertyPriority('zoom'))).toBe('important');
});

test('restores the same reader position and focus after opening a tall image at the end', async ({ page }) => {
  const image = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="580" height="940"><rect width="580" height="940" fill="#204060"/></svg>').toString('base64');
  const paragraphs = Array.from({ length: 42 }, (_, index) => `Paragraph ${index + 1}.`).join('\n\n');
  await page.setViewportSize({ width: 900, height: 700 });
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'tall-image.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(`${paragraphs}\n\n![Tall](data:image/svg+xml;base64,${image})`),
  });
  const opener = page.getByRole('button', { name: 'Open image: Tall' });
  await opener.evaluate((image: HTMLImageElement) => image.decode());
  await opener.focus();
  const before = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    return window.scrollY;
  });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

test('keeps untouched table columns stable when resizing a zoomed column', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'table.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(resizableTableMarkdown),
  });
  await page.getByRole('button', { name: 'Open full table' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Zoom in' }).click();
  const name = dialog.getByRole('columnheader', { name: /^Name/ });
  const details = dialog.getByRole('columnheader', { name: /^Details/ });
  const handle = dialog.getByRole('separator', { name: 'Resize Name column' });
  const nameBefore = (await name.boundingBox())!.width;
  const detailsBefore = (await details.boundingBox())!.width;
  await handle.press('ArrowRight');
  const nameAfterKey = (await name.boundingBox())!.width;
  expect(nameAfterKey).toBeGreaterThan(nameBefore);
  expect((await details.boundingBox())!.width).toBeCloseTo(detailsBefore, 0);

  const grip = (await handle.boundingBox())!;
  const x = grip.x + grip.width / 2;
  const y = grip.y + grip.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y);
  await page.mouse.up();
  expect((await name.boundingBox())!.width - nameAfterKey).toBeCloseTo(50, 0);
  expect((await details.boundingBox())!.width).toBeCloseTo(detailsBefore, 0);

  await page.keyboard.press('Escape');
  const inlineDetails = page.locator('article').getByRole('columnheader', { name: /^Details/ });
  expect((await inlineDetails.boundingBox())!.width).toBeCloseTo(detailsBefore / 1.25, 0);
});

test('fits a raw HTML table inline and allows keyboard access to its disclosure in the viewer', async ({ page }) => {
  const image = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="400"><rect width="1600" height="400" fill="#204060"/></svg>').toString('base64');
  const markdown = `<table><tr><td><img alt="Large" src="data:image/svg+xml;base64,${image}"></td><td><details><summary>Read more</summary><p>Table details</p></details></td></tr></table>`;
  await page.setViewportSize({ width: 720, height: 900 });
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'raw-table.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(markdown),
  });
  const article = page.locator('article.markdown');
  const inlineTable = article.getByRole('table');
  await inlineTable.locator('img').evaluate((image: HTMLImageElement) => image.decode());
  expect((await inlineTable.boundingBox())!.width).toBeLessThanOrEqual((await article.boundingBox())!.width);

  await article.getByRole('button', { name: 'Open full table' }).click();
  const dialog = page.getByRole('dialog');
  const summary = dialog.locator('summary');
  await page.keyboard.press('Shift+Tab');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText('Table details')).toBeVisible();
});

test('follows a mixed text and image link with a click or Enter', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'links.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('[Read more ![Preview](https://example.test/preview.png)](#section)\n\n## Section'),
  });
  const link = page.getByRole('link', { name: /Read more/ });
  await link.click();
  await expect(page).toHaveURL(/#section$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goBack();
  await link.press('Enter');
  await expect(page).toHaveURL(/#section$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('opens an image when activated inside a table detail viewer', async ({ page }) => {
  const image = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50" fill="#204060"/></svg>').toString('base64');
  const src = `data:image/svg+xml;base64,${image}`;
  const markdown = `| Images |\n| --- |\n| ![Thumbnail](${src}) |\n| [![Linked thumbnail](${src})](#destination) |\n\n## Destination`;
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'table-images.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(markdown),
  });
  const opener = page.getByRole('button', { name: 'Open full table' });
  const tableDialog = page.getByRole('dialog', { name: 'Table detail viewer' });
  const imageDialog = page.getByRole('dialog', { name: 'Image detail viewer' });
  const inlineTable = page.locator('article.markdown').getByRole('table');
  await opener.click();
  await tableDialog.getByRole('button', { name: 'Open image: Thumbnail' }).press('Enter');
  await expect(imageDialog).toBeVisible();
  await expect(tableDialog).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(inlineTable.getByRole('button', { name: 'Open image: Thumbnail' })).toBeFocused();

  await opener.click();
  await tableDialog.getByRole('link', { name: 'Linked thumbnail' }).click();
  await expect(imageDialog.getByRole('link', { name: 'Open link in a new tab' })).toHaveAttribute('href', '#destination');
  await expect(page).toHaveURL('/read');
  await page.keyboard.press('Escape');
  await expect(inlineTable.getByRole('link', { name: 'Linked thumbnail' })).toBeFocused();
});

test('keeps both ends of a wide table reachable at readable Fit', async ({ page }) => {
  const columns = Array.from({ length: 10 }, (_, index) => `Column ${index + 1}`);
  const markdown = [
    `| ${columns.join(' | ')} |`,
    `| ${columns.map(() => '---').join(' | ')} |`,
    `| ${columns.map((_, index) => `long_unbroken_content_for_column_${index + 1}`).join(' | ')} |`,
  ].join('\n');
  await page.setViewportSize({ width: 720, height: 900 });
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'wide-table.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(markdown),
  });
  const opener = page.getByRole('button', { name: 'Open full table' });
  const inlineFirst = page.getByRole('columnheader', { name: /^Column 1\b/ }).first();
  await expect(opener).toBeVisible();
  await expect(inlineFirst).toBeVisible();
  const openerBeforeScroll = (await opener.boundingBox())!;
  const inlineFirstBox = (await inlineFirst.boundingBox())!;
  await page.mouse.move(inlineFirstBox.x + 10, inlineFirstBox.y + 10);
  await page.mouse.wheel(10000, 0);
  await expect.poll(async () => (await inlineFirst.boundingBox())?.x).toBeLessThan(inlineFirstBox.x - 100);
  await expect.poll(async () => (await opener.boundingBox())?.x).toBeCloseTo(openerBeforeScroll.x, 0);
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Table detail viewer' });
  const viewportBox = (await dialog.locator('.doclume-media-viewer__viewport').boundingBox())!;
  const first = dialog.getByRole('columnheader', { name: /^Column 1\b/ }).first();
  const last = dialog.getByRole('columnheader', { name: /^Column 10\b/ });
  await dialog.getByRole('button', { name: 'Fit content to viewport' }).click();
  expect((await first.boundingBox())!.x).toBeGreaterThan(viewportBox.x);
  await page.mouse.move(viewportBox.x + 150, viewportBox.y + 150);
  await page.mouse.wheel(10000, 0);
  await expect.poll(async () => {
    const box = (await last.boundingBox())!;
    return box.x + box.width;
  }).toBeLessThanOrEqual(viewportBox.x + viewportBox.width + 1);
  await page.mouse.wheel(-10000, 0);
  await expect.poll(async () => (await first.boundingBox())!.x).toBeGreaterThan(viewportBox.x);
});

test('does not double-divider headings after horizontal rules', async ({ page }) => {
  await page.addInitScript((markdown) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown, name: 'divider.md' }));
  }, `# CARE GitLab-based code review workflow

**Date:** 2026-06-02  
**Status:** Draft  
**Scope:** CARE workflow only

---

## Goal

Move the CARE \`code-review\` stage from Jira comments to GitLab MR comments.`);

  await page.goto('/read');
  await page.evaluate(() => document.fonts.ready);

  const article = page.locator('article.markdown');
  const goal = article.locator('h2').filter({ hasText: 'Goal' }).first();

  await expect(article.locator('hr')).toHaveCount(1);
  await expect(goal).toBeVisible();
  expect(await goal.evaluate((el) => {
    const style = getComputedStyle(el);
    return { borderTopWidth: style.borderTopWidth, borderBottomWidth: style.borderBottomWidth };
  })).toEqual({ borderTopWidth: '0px', borderBottomWidth: '0px' });
});

test('loads the sample document', async ({ page }) => {
  await page.goto('/read');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => undefined },
    });
  });
  await page.locator('input[type=file]').setInputFiles('packages/web/public/sample.md');

  const reader = page.locator('main.reader');
  const firstCodeBlock = reader.locator('article.markdown pre').first();
  const copyButton = firstCodeBlock.locator('button.code-block__copy');
  const languageLabel = firstCodeBlock.locator('.code-block__label');
  await page.addStyleTag({ content: ':root { --reader-width: 560px !important; }' });

  await expect(reader.locator('.reader__filename')).toHaveText('sample.md');
  await expect(reader.locator('article.markdown')).toBeVisible();
  const overlay = firstCodeBlock.locator('.code-block__overlay');
  const copyIcon = firstCodeBlock.locator('.code-block__copy-icon');

  await expect(overlay).toBeVisible();
  await expect(copyIcon).toBeVisible();
  await expect(copyButton).toBeVisible();
  await expect(languageLabel).toHaveText('typescript');

  await page.evaluate(() => document.fonts.ready);
  await firstCodeBlock.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await firstCodeBlock.boundingBox())!;
  // Round the position and size independently so the page offset cannot add a pixel to the crop.
  await expect(page).toHaveScreenshot('reader-sample-code-block.png', {
    clip: { x: Math.round(x), y: Math.round(y), width: Math.ceil(width), height: Math.ceil(height) },
    maxDiffPixelRatio: 0.07,
  });
  await page.addStyleTag({ content: 'article.markdown .mermaid { box-sizing: border-box !important; height: 374px !important; overflow: hidden !important; }' });
  await page.addStyleTag({ content: 'main.reader { height: 1400px !important; overflow: hidden !important; }' });
  await page.addStyleTag({ content: `
    .topbar {
      display: none !important;
    }
  ` });

  await expect(reader).toHaveScreenshot('reader-sample.png', { maxDiffPixelRatio: 0.11 });

  await copyButton.focus();
  await expect(copyButton).toBeFocused();
  await expect(copyButton).toBeVisible();

  await copyButton.click();
  await expect(copyButton).toHaveText('Copied ✓');
  await expect(reader.locator('article.markdown .mermaid svg')).toHaveCount(2);
});

test('opens images and tables in the accessible detail viewer', async ({ page }) => {
  const markdown = `[![Linked image](https://example.test/image.png)](https://example.test/source)\n\n| Name | Details |\n| --- | --- |\n| Alpha | A wide table value that remains selectable |\n\n<table><tr><th>Raw</th></tr><tr><td>HTML</td></tr></table>`;
  await page.addInitScript((source) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown: source, name: 'viewer.md' }));
  }, markdown);

  await page.goto('/read');
  const article = page.locator('article.markdown');
  const image = article.locator('img').first();
  await image.click();

  const imageDialog = page.getByRole('dialog', { name: 'Image detail viewer' });
  await expect(imageDialog).toBeVisible();
  await expect(imageDialog.getByRole('link', { name: 'Open link in a new tab' })).toHaveAttribute('href', 'https://example.test/source');
  await expect(imageDialog.getByRole('button', { name: 'Zoom in' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+f');
  await page.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  await expect(imageDialog.getByRole('button', { name: 'Close detail viewer' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(imageDialog).toHaveCount(0);

  const tableButtons = article.getByRole('button', { name: 'Open full table' });
  await expect(tableButtons).toHaveCount(2);
  await tableButtons.first().click();

  const tableDialog = page.getByRole('dialog', { name: 'Table detail viewer' });
  await expect(tableDialog).toBeVisible();
  await expect(tableDialog.locator('table')).toContainText('Alpha');
  await tableDialog.getByRole('button', { name: 'Zoom in' }).click();
  const reset = tableDialog.getByRole('button', { name: /125% .*Reset zoom to 100 percent/ });
  await expect(reset).toHaveText('125%');
  await reset.click();
  await expect(tableDialog.getByRole('button', { name: 'Reset zoom to 100 percent' })).toHaveText('100%');
  await page.keyboard.press('Escape');
  await expect(tableDialog).toHaveCount(0);
});

test('opens a rendered Mermaid diagram when the SVG is clicked', async ({ page }) => {
  await page.addInitScript((source) => {
    localStorage.setItem('doclume-prefs-v1', JSON.stringify({ theme: 'manual' }));
    localStorage.setItem('doclume-last-doc-v1', JSON.stringify({ markdown: source, name: 'diagram.md' }));
  }, mermaidMarkdown);

  await page.goto('/read');
  const diagram = page.locator('.markdown .mermaid').first();
  await expect(diagram.locator('svg')).toBeVisible();
  await diagram.locator('svg').click();

  const dialog = page.getByRole('dialog', { name: 'Diagram detail viewer' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('svg')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('keeps the native checkbox label when opening HTML in a list', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'tasks.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('<ul><li><input type="checkbox" id="a" disabled></li></ul>\n<label for="a">Send</label>'),
  });
  await expect(page.getByRole('checkbox')).toHaveAccessibleName('Send');
});

test('keeps the newer document when an older tab closes its copy', async ({ page, context }) => {
  await page.goto('/read');
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# First draft'),
  });
  await expect(page.getByRole('heading', { name: 'First draft' })).toBeVisible();
  const newer = await context.newPage();
  await newer.goto('/read');
  await newer.locator('input[type=file]').setInputFiles({
    name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Final draft'),
  });
  const heading = newer.getByRole('heading', { name: 'Final draft' });
  await expect(heading).toBeVisible();
  await page.getByRole('button', { name: 'Close document' }).click();
  await newer.reload();
  await expect(heading).toBeVisible();
});

test('warns without replacing the saved document when a file exceeds browser storage', async ({ page }) => {
  await page.goto('/read');
  const file = page.locator('input[type=file]');
  await file.setInputFiles({
    name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Saved notes'),
  });
  const notes = page.getByRole('heading', { name: 'Saved notes' });
  await expect(notes).toBeVisible();
  await file.setInputFiles({
    name: 'large.md', mimeType: 'text/markdown',
    buffer: Buffer.from('# Large document\n\n<!--' + 'x'.repeat(6 * 1024 * 1024) + '-->'),
  });
  await expect(page.getByRole('alert')).toContainText('couldn’t save this document');
  await page.getByRole('button', { name: /Doclume, back to start/ }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Try a sample' }).first().click();
  const back = page.getByRole('button', { name: 'Back to your document' });
  await expect(back).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await back.click();
  await expect(page.getByRole('alert')).toContainText('couldn’t save this document');
  await page.getByRole('button', { name: 'Dismiss error' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Large document' })).toBeVisible();
  await page.reload();
  await expect(notes).toBeVisible();
});

test('resumes the document and its reading position when returning from home', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.md', mimeType: 'text/markdown',
    buffer: Buffer.from('# Notes\n\n' + 'A page of notes.\n\n'.repeat(60) + 'Last line.'),
  });
  const lastLine = page.getByText('Last line.');
  await expect(lastLine).toBeVisible();
  await expect(page).toHaveURL('/read');
  await lastLine.scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Doclume, back to start/ }).click();
  await expect(page).toHaveURL('/');
  await page.reload();
  const resume = page.getByRole('main').getByRole('button', { name: 'Continue reading' }).first();
  await resume.click();
  await expect(lastLine).toBeInViewport();
  await page.goto('/');
  await expect(resume).toBeInViewport();
  await resume.click();
  await expect(page).toHaveURL('/read');
  await expect(lastLine).toBeInViewport();
  await page.getByRole('button', { name: 'Close document' }).click();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Someone has to read/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Continue reading/ })).toHaveCount(0);
});

test('opens a sample in one step when visiting for the first time', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const sample = page.getByRole('button', { name: 'Try a sample' }).first();
  await page.getByRole('link', { name: 'Explore themes' }).click();
  await expect(page.getByRole('region', { name: 'Library preview' })).toBeInViewport();
  await page.goBack();
  await expect(sample).toBeInViewport();
  await sample.click();
  await expect(page).toHaveURL('/read');
  await expect(page.getByRole('heading', { name: 'The architecture of attention' })).toBeVisible();
  await page.goBack();
  await expect(sample).toBeInViewport();
});

test('restores the selected preview when returning to a shared themes link', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/#themes');
  const manual = page.getByRole('button', { name: 'Manual', exact: true });
  await expect(manual).toBeInViewport();
  await manual.click();
  const pin = page.getByRole('switch', { name: 'Keep this document' });
  await pin.press('Space');
  await page.getByRole('button', { name: 'Console', exact: true }).click();
  await page.getByRole('button', { name: /Open in reader/ }).click();
  await expect(page.getByTitle('Change theme')).toHaveAccessibleName(/Console/);
  await expect(page.getByRole('heading', { name: 'Designing for midnight' })).toBeVisible();
  await page.goBack();
  const preview = page.getByRole('region', { name: 'Console preview' });
  await expect(preview.getByRole('heading', { name: 'Designing for midnight' })).toBeInViewport();
  await expect(pin).toBeChecked();
  await pin.click();
  await expect(preview.getByRole('heading', { name: 'Midnight departures' })).toBeInViewport();
});

test('keeps the expanded table inside the Manual preview', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Manual' }).click();
  const preview = page.getByRole('region', { name: 'Manual preview' });
  const expand = preview.getByRole('button', { name: 'Open full table' });
  const header = preview.getByRole('columnheader').first();
  const font = await header.evaluate((cell) => getComputedStyle(cell).fontFamily);
  await expand.click();
  const viewer = preview.getByRole('dialog', { name: 'Table detail viewer' });
  await expect(viewer).toBeVisible();
  await expect(header).toHaveCSS('font-family', font);
  expect((await viewer.boundingBox())!.height).toBeLessThanOrEqual((await preview.boundingBox())!.height);
  await page.keyboard.press('Escape');
  await expect(expand).toBeFocused();
  await expect(expand).toBeInViewport({ ratio: 0.99 });
});

test('returns to the same passage and theme when leaving a temporary sample', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'draft.md', mimeType: 'text/markdown',
    buffer: Buffer.from('# Draft\n\n' + 'Another paragraph.\n\n'.repeat(60) + 'My bookmark.'),
  });
  const bookmark = page.getByText('My bookmark.');
  await bookmark.scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Doclume, back to start/ }).click();
  await page.getByRole('link', { name: /Explore themes/ }).first().click();
  for (const [theme, heading] of [
    ['Library', 'The architecture of attention'],
    ['Lamplight', 'The last train home'],
    ['Manual', 'Designing for midnight'],
    ['High Contrast', 'Getting home after dark'],
    ['Console', 'Midnight departures'],
  ] as const) {
    await page.getByRole('button', { name: theme, exact: true }).click();
    const preview = page.getByRole('region', { name: theme + ' preview' });
    await expect(preview.getByRole('heading', { name: heading })).toBeInViewport();
  }
  await page.getByRole('button', { name: /Open in reader/ }).click();
  await expect(page.getByRole('heading', { name: 'Midnight departures' })).toBeVisible();
  await page.reload();
  await expect(page.getByTitle('Change theme')).toHaveAccessibleName(/Console/);
  await page.getByTitle('Change theme').click();
  await page.getByRole('menuitemradio', { name: /Manual/ }).click();
  await page.getByRole('button', { name: 'Back to your document' }).click();
  await expect(bookmark).toBeInViewport();
  await expect(page.getByTitle('Change theme')).toHaveAccessibleName(/Library/);
  await page.reload();
  await expect(bookmark).toBeInViewport();
});

test('keeps the document available when visiting the brand kit and navigating back', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/basic.md');
  const heading = page.getByRole('heading', { name: 'Basic document' });
  await expect(heading).toBeVisible();
  await page.getByRole('link', { name: 'Brand kit', exact: true }).click();
  await expect(page).toHaveURL('/brand');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Brand kit' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue reading' }).click();
  await expect(heading).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Brand kit' })).toBeVisible();
  await page.goForward();
  await expect(heading).toBeVisible();
});

test('shows the film player when a visitor follows the brand kit film link', async ({ page }) => {
  await page.goto('/brand');
  await page.getByRole('link', { name: 'Watch the film' }).click();
  await expect(page.getByRole('button', { name: 'Play film · 0:30' })).toBeInViewport();
});

test('downloads the selected illustration when a visitor chooses a Morris pose', async ({ page }) => {
  await page.goto('/brand');
  await page.getByRole('button', { name: 'Asleep' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download Asleep (PNG)' }).click();
  expect((await download).suggestedFilename()).toBe('morris-asleep.png');
});

test('returns to Morris and the top of the page when using the privacy and footer links', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/');
  const policy = page.getByRole('button', { name: 'privacy policy' });
  await policy.click();
  const dialog = page.getByRole('dialog', { name: 'Privacy' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(policy).toBeFocused();
  const footer = page.getByRole('contentinfo');
  await footer.getByRole('button', { name: 'Privacy' }).click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await footer.getByRole('link', { name: /Back to top/ }).click();
  await expect(page.getByRole('heading', { name: /Someone has/ })).toBeInViewport();
});

test('opens a local document from the landing page on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/');
  const picker = page.waitForEvent('filechooser');
  const invitation = page.getByRole('region', { name: 'Start reading' });
  await invitation.getByRole('button', { name: 'Open a document' }).click();
  await (await picker).setFiles('tests/fixtures/basic.md');
  await expect(page).toHaveURL('/read');
  const heading = page.getByRole('heading', { name: 'Basic document' });
  await expect(heading).toBeVisible();
  await page.getByRole('button', { name: /Doclume, back to start/ }).click();
  await invitation.getByRole('button', { name: 'Continue reading' }).click();
  await expect(heading).toBeVisible();
});

test('tries Find, diagram zoom and Focus when exploring features on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#features');
  const button = (name: RegExp) => page.getByRole('button', { name });
  await button(/Find “Saturday”/).click();
  const search = page.getByRole('search');
  await expect(search.getByRole('status')).toHaveText('1 of 3');
  await expect(search.getByRole('searchbox')).not.toBeFocused();
  await button(/Next match/).click();
  await expect(search.getByRole('status')).toHaveText('2 of 3');
  await page.goBack();

  await button(/See the route/).click();
  const diagram = button(/Open diagram/i);
  await diagram.click();
  await button(/Zoom in/).click();
  await page.keyboard.press('Escape');
  await expect(diagram).toBeFocused();
  await page.goBack();

  const focus = button(/Read in Focus/);
  await focus.click();
  await expect(page.getByRole('heading', { name: 'The last train home' })).toBeVisible();
  await button(/Exit focus/i).click();
  await expect(button(/Focus mode/)).toBeVisible();
  await page.goBack();
  await expect(focus).toBeInViewport();
});

test('compares Markdown and finds the IDE downloads on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Raw Markdown' }).click();
  await expect(page.getByText('# The last train home', { exact: false })).toBeVisible();
  await expect(page.getByText('| Fri 23:58 | Sat 00:04 | 6 min |', { exact: false })).toBeVisible();
  const divider = page.getByRole('slider', { name: 'Comparison divider' });
  await divider.press('End');
  await expect(divider).toHaveValue('100');
  await page.getByRole('button', { name: 'Standard preview' }).click();
  await expect(page.getByRole('heading', { name: 'The last train home' }).first()).toBeVisible();

  await divider.press('Home');
  const comparison = page.getByRole('region', { name: 'Doclume comparison' });
  const expand = comparison.getByRole('button', { name: 'Open full table' });
  await expand.click();
  const table = comparison.getByRole('dialog', { name: 'Table detail viewer' });
  await expect(table.getByRole('cell', { name: '6 min' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(expand).toBeFocused();

  const source = page.getByRole('textbox', { name: 'Edit Markdown' });
  const result = page.getByRole('region', { name: 'IDE preview' });
  await source.fill('# Platform change');
  await expect(result.getByRole('heading', { name: 'Platform change' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset example' }).click();
  await expect(result.getByRole('heading', { name: 'Midnight departures' })).toBeVisible();
  await expect(source).toHaveValue(/^# Midnight departures/);

  const choose = page.getByRole('button', { name: /Choose your IDE/ });
  await choose.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('link', { name: /VS Code/ })).toHaveAttribute('href', /marketplace.visualstudio.com/);
  await expect(dialog.getByRole('link', { name: /Open VSX/ })).toHaveAttribute('href', /open-vsx.org/);
  await expect(dialog.getByRole('link', { name: /Suggest an IDE/ })).toHaveAttribute('href', /issues\/new/);
  await page.keyboard.press('Escape');
  await expect(choose).toBeFocused();
});

test('plays the short film on request when a visitor follows the hero link', async ({ page }) => {
  const media: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'media') media.push(request.url());
  });
  await page.goto('/');
  await page.getByRole('link', { name: 'Watch the film' }).click();
  const play = page.getByRole('button', { name: 'Play film · 0:30' });
  await expect(play).toBeInViewport();
  expect(media).toEqual([]);
  await play.press('Enter');
  const film = page.getByLabel('Doclume in 30 seconds');
  const finishFilm = () => film.evaluate((video: HTMLVideoElement) => {
    video.currentTime = video.duration - 0.3;
  });
  await expect(film).toBeFocused();
  await expect(film).toHaveJSProperty('playsInline', true);
  await expect(film).toHaveJSProperty('muted', false);
  await expect.poll(() => film.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  await film.evaluate((video: HTMLVideoElement) => { video.muted = true; });
  await finishFilm();
  const invitation = page.getByRole('region', { name: 'Anyway, what are we reading?' });
  const open = invitation.getByRole('button', { name: 'Open a document' });
  await expect(open).toBeFocused();
  await invitation.getByRole('button', { name: 'Replay film' }).click();
  await expect(film).toHaveJSProperty('muted', true);
  await expect(film).toHaveJSProperty('paused', false);
  await finishFilm();
  const picker = page.waitForEvent('filechooser');
  await open.click();
  await (await picker).setFiles('tests/fixtures/basic.md');
  await expect(page.getByRole('heading', { name: 'Basic document' })).toBeVisible();

  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('button', { name: /Doclume, back to start/ }).click();
  await play.click();
  await expect.poll(() => film.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  await finishFilm();
  await expect(invitation.getByRole('button', { name: 'Replay film' })).toBeInViewport({ ratio: 1 });
  await invitation.getByRole('button', { name: 'Try a sample' }).click();
  await expect(page.getByRole('heading', { name: 'The architecture of attention' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to your document' }).click();
  await expect(page.getByRole('heading', { name: 'Basic document' })).toBeVisible();
  await expect(page.getByTitle('Change theme')).toHaveAccessibleName(/Library/);
});
