import { expect, type Page } from '@playwright/test';

export async function inspectTableMatch(page: Page) {
  await page.keyboard.press('ControlOrMeta+f');
  const search = page.getByRole('search');
  const field = search.getByLabel(/Find in (document|preview)/);
  const matchCase = search.getByRole('button', { name: /Match case/ });
  await matchCase.click();
  await field.fill('Alpha');
  await expect(search.getByRole('status')).toHaveText('1 of 1');

  const column = page.getByRole('columnheader').first();
  const width = (await column.boundingBox())!.width;
  await page.getByRole('separator', { name: 'Resize Name column' }).press('ArrowRight');
  expect((await column.boundingBox())!.width).toBeGreaterThan(width);

  const opener = page.getByRole('button', { name: 'Open full table' });
  const row = page.getByRole('cell', { name: 'Alpha' });
  const top = (await row.boundingBox())!.y;
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Table detail viewer' });
  const first = dialog.getByRole('cell', { name: 'Alpha' });
  await first.hover();
  const left = (await first.boundingBox())!.x;
  await page.mouse.wheel(250, 0);
  await expect.poll(async () => (await first.boundingBox())!.x).toBeLessThan(left);
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect(row).toBeInViewport();
  expect((await row.boundingBox())!.y).toBeCloseTo(top, 0);
  await expect(search.getByRole('status')).toHaveText('1 of 1');
  await search.getByRole('button', { name: 'Clear search' }).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('');
  await expect(matchCase).toHaveAttribute('aria-pressed', 'true');
}
