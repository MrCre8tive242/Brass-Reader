import { test, expect } from '@playwright/test';
import { seedScore, fixture } from './helpers';

test('organize and find music across reloads and choose an outdoor theme', async ({page}) => {
  await seedScore(page, 's1', 'Sunday Song', fixture('scale.musicxml'));
  await seedScore(page, 's2', 'Second Song', fixture('scale.musicxml'));
  await page.reload();
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  await button('Favorite Sunday Song').click();
  await expect(button('Favorite Sunday Song')).toHaveAttribute('aria-pressed','true');
  await button('Organize Sunday Song').click();
  await page.getByLabel('New setlist').fill('Rehearsal');
  await button('Create & add').click();
  await expect(page.locator('.organize')).toContainText('Rehearsal');
  await page.getByLabel('Display theme').selectOption('Outdoor');
  await page.reload();
  await expect(page.getByLabel('Display theme')).toHaveValue('Outdoor');
  await button('Rehearsal').click();
  await expect(page.getByText('Second Song')).toHaveCount(0);
  await button('★ Favorites').click();
  await expect(page.getByText('Sunday Song')).toBeVisible();
  await button('All').click();
  await page.getByLabel('Search music').fill('second');
  await expect(page.getByText('Sunday Song')).toHaveCount(0);
  await expect(page.getByText('Second Song')).toBeVisible();
});
