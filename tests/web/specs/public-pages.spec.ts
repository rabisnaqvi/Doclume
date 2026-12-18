import { expect, test } from '@playwright/test';

const SITE = 'https://doclume.rabisnaqvi.workers.dev';

test('matches the page and canonical URL when opening route aliases', async ({ page }) => {
  await page.goto('/read');
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Saved notes'),
  });
  const notes = page.getByRole('heading', { name: 'Saved notes' });
  await expect(notes).toBeVisible();
  for (const suffix of ['/', '.html']) {
    await page.goto('/brand' + suffix);
    await expect(page.getByRole('heading', { name: 'Brand kit' })).toBeVisible();
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', SITE + '/brand');
    await page.goto('/read' + suffix);
    await expect(notes).toBeVisible();
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  }
});

test('serves readable pages and metadata before JavaScript runs', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  for (const [path, title, schema] of [
    ['/', /Markdown reader/, 'SoftwareApplication'],
    ['/brand', /brand kit/, 'WebPage'],
    ['/read', /Open a Markdown document/, null],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', SITE + path);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', SITE + path);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', schema ? 'index,follow' : 'noindex');
    const data = page.locator('script[type="application/ld+json"]');
    if (schema) {
      expect(JSON.parse(await data.innerText())).toMatchObject({ '@type': schema, url: SITE + path });
    } else {
      await expect(data).toHaveCount(0);
    }
  }
  await page.close();
});

test('lists public pages and Markdown resources for crawlers', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Sitemap: ' + SITE + '/sitemap.xml');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('<loc>' + SITE + '/</loc>');
  expect(sitemap).toContain('<loc>' + SITE + '/brand</loc>');
  expect(sitemap).not.toContain(SITE + '/read');
  const guide = await (await request.get('/llms.txt')).text();
  expect(guide).toContain(SITE + '/brand');
  expect(guide).toContain('/README.md');
  expect(guide).toContain('/samples/manual.md');
});
