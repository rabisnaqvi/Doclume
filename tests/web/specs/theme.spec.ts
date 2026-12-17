import { expect, test } from '@playwright/test';

test('switches to the console theme', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /try the sample/i }).click();

  await page.getByTitle('Change theme').click();
  await page.getByRole('menuitemradio', { name: /console/i }).click();
  await page.addStyleTag({ content: ':root { --reader-width: 560px !important; }' });

  await expect(page.locator('main.reader .reader__filename')).toHaveText('sample.md');
  await expect(page.getByTitle('Change theme')).toContainText('Console');

  const topbar = page.locator('.topbar');
  await expect(topbar).toHaveScreenshot('theme-topbar.png', {
    maxDiffPixelRatio: 0.02,
  });

  await expect(page).toHaveScreenshot('theme-console.png', { maxDiffPixelRatio: 0.05 });
});

test('keyboard selection persists when changing theme on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const trigger = page.getByRole('button', { name: /Change theme/ });
  await trigger.press('ArrowDown');
  const current = page.getByRole('menuitemradio', { checked: true });
  await expect(current).toBeFocused();
  await expect(current).toContainText('Library');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAccessibleName(/High Contrast/);
  await page.reload();
  await trigger.click();
  await expect(current).toContainText('High Contrast');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.press('Enter');
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Paste markdown' })).toBeFocused();
});

test('paste keeps the draft and returns focus when dismissed accidentally', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto('/');
  const paste = page.getByRole('main').getByRole('button', { name: 'Paste markdown' });
  await paste.click();
  const draft = page.getByRole('dialog').getByRole('textbox');
  await expect(draft).toBeFocused();
  await draft.fill('# My draft');
  await page.mouse.click(5, 5);
  await expect(paste).toBeFocused();
  await paste.press('Enter');
  await expect(draft).toHaveValue('# My draft');
  await page.getByRole('button', { name: 'Render' }).press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(paste).toBeFocused();
  await paste.click();
  await draft.press('ControlOrMeta+Enter');
  await expect(page.getByRole('heading', { name: 'My draft' })).toBeVisible();
  const focus = page.getByRole('button', { name: 'Focus mode' });
  await focus.press('Enter');
  await expect(page.getByRole('button', { name: 'Exit focus' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(focus).toBeFocused();
});

test('reader keeps the current document when a new file is empty', async ({ page }) => {
  await page.goto('/');
  await page.route('**/sample.md', (route) => route.abort(), { times: 1 });
  const sample = page.getByRole('button', { name: /try the sample/i });
  await sample.click();
  await expect(page.getByRole('alert')).toContainText(/sample/i);
  await sample.click();
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(page.getByRole('main')).toContainText('sample.md');
  await page.locator('input[type=file]').setInputFiles({
    name: 'blank.md', mimeType: 'text/markdown', buffer: Buffer.from(''),
  });
  await expect(page.getByRole('alert')).toContainText(/empty/i);
  await expect(page.getByRole('main')).toContainText('sample.md');
});
