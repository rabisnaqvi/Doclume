import { expect, test } from '@playwright/test';

test('switches to the console theme', async ({ page }) => {
  await page.goto('/read');
  await page.locator('input[type=file]').setInputFiles('packages/web/public/sample.md');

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
  await page.goto('/read');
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
  await expect(page.getByRole('banner').getByRole('button', { name: 'Paste Markdown' })).toBeFocused();
  await page.getByRole('button', { name: 'Try a sample' }).click();
  await expect(page.getByRole('heading', { name: 'The architecture of attention' })).toBeVisible();
  await expect(trigger).toHaveAccessibleName(/High Contrast/);
});

test('paste keeps the draft and returns focus when dismissed accidentally', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto('/');
  const paste = page.getByRole('main').getByRole('button', { name: 'Paste Markdown' }).first();
  await paste.click();
  const draft = page.getByRole('dialog').getByRole('textbox');
  await expect(draft).toBeFocused();
  await draft.fill('# My draft');
  await page.mouse.click(5, 5);
  await expect(paste).toBeFocused();
  await paste.press('Enter');
  await expect(draft).toHaveValue('# My draft');
  await page.getByRole('dialog').getByRole('button', { name: 'Open in reader' }).press('Tab');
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
  await page.goto('/read');
  await page.getByRole('button', { name: 'Try a sample' }).click();
  const heading = page.getByRole('heading', { name: 'The architecture of attention' });
  await expect(heading).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({
    name: 'blank.md', mimeType: 'text/markdown', buffer: Buffer.from(''),
  });
  await expect(page.getByRole('alert')).toContainText(/empty/i);
  await expect(heading).toBeVisible();
});

test('offers the reader tour once and lets readers replay it from the theme menu', async ({ page }) => {
  await page.goto('/read');
  await page.getByRole('button', { name: 'Try a sample' }).click();
  const invitation = page.getByRole('button', { name: 'Take a tour' });
  await expect(invitation).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss tour invitation' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'The architecture of attention' })).toBeVisible();
  await expect(invitation).toBeHidden();
  const themes = page.getByTitle('Change theme');
  await themes.click();
  await page.getByRole('menuitem', { name: 'Reader tour' }).click();
  await expect(page.getByText(/1 of 3 · Choose/)).toBeVisible();
  await themes.click();
  await page.getByRole('menuitemradio', { name: /Manual/ }).click();
  await expect(page.getByText(/2 of 3 · Find/)).toBeVisible();
  await page.getByRole('searchbox').fill('the');
  await expect(page.getByText(/3 of 3 · Focus/)).toBeVisible();
  await page.getByRole('button', { name: 'Focus mode' }).click();
  await page.getByRole('button', { name: 'Exit focus' }).click();
  await expect(page.getByRole('button', { name: 'End tour' })).toBeHidden();
  await expect(invitation).toBeHidden();
});
