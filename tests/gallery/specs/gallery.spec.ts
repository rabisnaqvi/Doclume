import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { THEMES } from '../../../packages/core/src/themes';

test('clearing a search returns focus to the field in each theme', async ({ page }) => {
  await page.goto('/gallery.html');
  await expect(page.getByRole('heading', { name: 'Theme gallery' })).toBeVisible();

  for (const theme of THEMES) {
    const preview = page.getByTitle(theme.name, { exact: true }).contentFrame();
    const search = preview.getByRole('searchbox', { name: 'Find in document' });
    await search.fill('lantern');
    await expect(preview.getByText('1 of 7', { exact: true })).toBeVisible();
    await preview.getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toHaveValue('');
    await expect(search).toBeFocused();
  }
});

test('shows feedback prompt states across themes', async ({ page }) => {
  await page.goto('/gallery.html');
  await page.getByLabel('Feedback state').selectOption({ label: 'Thumbs up' });

  for (const theme of THEMES) {
    const preview = page.getByTitle(theme.name, { exact: true }).contentFrame();
    const prompt = preview.getByRole('region', { name: 'Feedback' });
    await expect(prompt).toContainText('Glad it helps');
    await expect(prompt.getByRole('button', { name: /Give feedback/ })).toBeVisible();
  }

  await page.getByLabel('Feedback state').selectOption({ label: 'Thumbs down' });

  for (const theme of THEMES) {
    const preview = page.getByTitle(theme.name, { exact: true }).contentFrame();
    const prompt = preview.getByRole('region', { name: 'Feedback' });
    await expect(prompt).toContainText('Sorry to hear that');
    await expect(prompt.getByRole('button', { name: /Give feedback/ })).toBeVisible();
  }

  await page.getByLabel('Feedback state').selectOption({ label: 'Initial' });
  for (const theme of THEMES) {
    const preview = page.getByTitle(theme.name, { exact: true }).contentFrame();
    const prompt = preview.getByRole('region', { name: 'Feedback' });
    await expect(prompt).toContainText('Enjoying Doclume?');
    await expect(prompt.getByRole('button', { name: 'Enjoying Doclume', exact: true })).toBeVisible();
    await expect(prompt.getByRole('button', { name: 'Not enjoying Doclume', exact: true })).toBeVisible();
  }
});

test('switching examples keeps the same narrow error state across themes', async ({ page }) => {
  await page.goto('/gallery.html');
  await page.getByLabel('Width').selectOption({ label: '360 px' });
  await page.getByLabel('Search state').selectOption({ label: 'Invalid pattern' });
  await page.getByLabel('Document').selectOption({ label: 'Wide content' });

  for (const theme of THEMES) {
    const frame = page.getByTitle(theme.name, { exact: true });
    const preview = frame.contentFrame();
    await expect(frame).toHaveCSS('width', '360px');
    await expect(preview.getByRole('heading', { name: 'Scroll affordance' })).toBeVisible();
    await expect(preview.getByText('Invalid pattern', { exact: true })).toBeVisible();
  }

  const report = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(report.violations).toEqual([]);
});
