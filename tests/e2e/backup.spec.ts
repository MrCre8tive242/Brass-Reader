import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { fixture, seedScore } from './helpers';

test('the library can be saved to a file and restored after the song is gone', async ({ page }) => {
  await seedScore(page, 'bk1', 'Keep Me', fixture('scale.musicxml'));
  await page.goto('/');
  await page.getByText('Back up your music').click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^brass-reader-backup-.*\.json$/);
  const buffer = fs.readFileSync((await file.path())!);
  await page.evaluate(() => new Promise<void>((done) => { const r = indexedDB.deleteDatabase('keyval-store'); r.onsuccess = r.onblocked = () => done(); }));
  await page.reload();
  await expect(page.getByTestId('empty-library')).toBeVisible();
  await page.getByText('Back up your music').click();
  await page.getByTestId('backup-input').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer });
  await expect(page.getByTestId('library-backup')).toContainText('1 song added');
  await expect(page.getByRole('link', { name: /Keep Me/ })).toBeVisible();
});

test('the app can be installed on the home screen', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const m = await (await request.get(href!)).json();
  expect(m.display).toBe('standalone');
  for (const i of m.icons) expect((await request.get(i.src)).ok()).toBe(true);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
});
