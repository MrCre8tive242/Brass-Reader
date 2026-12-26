import { test, expect } from '@playwright/test';
import { collectConsoleErrors, seedScore } from './helpers';
import { notationToMusicXml, parseNotation } from '../../lib/omrNotation';

// bar 2 is short (two crotchets in 4/4): the app flags it
const XML = notationToMusicXml(parseNotation('title: Fixme\ntime: 4/4\nclef: treble\n1: C5:q D5:q E5:q F5:q\n2: G5:q A5:q\n3: C5:w')).xml;

async function open(page: import('@playwright/test').Page, id: string) {
  await seedScore(page, id, 'Fixme', XML);
  await page.goto(`/score/${id}`);
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy', '0', { timeout: 30_000 });
  await expect(page.getByTestId('bar-warnings')).toBeVisible();
}

test('a flagged bar can be fixed by hand: pick a note, move it, flatten it, make it shorter, use the changes', async ({ page }) => {
  const errs = collectConsoleErrors(page);
  await open(page, 'fx1');
  await page.getByTestId('bar-warnings').locator('summary').click();
  await page.getByRole('button', { name: 'Fix bar 2' }).click();
  const fixer = page.getByTestId('note-fix');
  await expect(fixer).toBeVisible();
  const chips = page.getByTestId('note-chip');
  await expect(chips.first()).toContainText('G');
  await chips.nth(1).click(); // A5
  await page.getByRole('button', { name: 'Move the note up' }).click(); // B
  await page.getByRole('button', { name: 'Make it flat' }).click(); // Bb
  await expect(chips.nth(1)).toContainText('Bb');
  await page.getByRole('button', { name: 'Make it shorter' }).click();
  await expect(chips.nth(1)).toContainText('quaver');
  await expect(page.getByRole('heading', { name: 'With your changes' })).toBeVisible();
  await page.getByRole('button', { name: 'Use my changes' }).click();
  await expect(page.getByTestId('bar-warnings')).toBeHidden();
  // kept after a reload
  await page.reload();
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy', '0', { timeout: 30_000 });
  await expect(page.getByTestId('bar-warnings')).toBeHidden();
  expect(errs).toEqual([]);
});

test('Leave as is: the bar stops being flagged, and stays that way', async ({ page }) => {
  await open(page, 'fx2');
  await page.getByTestId('bar-warnings').locator('summary').click();
  await page.getByRole('button', { name: 'Leave bar 2 as is' }).click();
  await expect(page.getByTestId('bar-warnings')).toBeHidden();
  await page.reload();
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy', '0', { timeout: 30_000 });
  await expect(page.getByTestId('bar-warnings')).toBeHidden();
});

test('Leave as is from inside the fix window', async ({ page }) => {
  await open(page, 'fx3');
  await page.getByTestId('bar-warnings').locator('summary').click();
  await page.getByRole('button', { name: 'Fix bar 2' }).click();
  await page.getByTestId('leave-as-is').click();
  await expect(page.getByTestId('bar-warnings')).toBeHidden();
});

test('two equal notes can be tied by hand, and untied again', async ({ page }) => {
  const tieXml = notationToMusicXml(parseNotation('title: Tie\ntime: 4/4\nclef: treble\n1: C5:w\n2: G5:q G5:q\n3: C5:w')).xml;
  await seedScore(page, 'fx-tie', 'Tie', tieXml);
  await page.goto('/score/fx-tie');
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy', '0', { timeout: 30_000 });
  await page.getByTestId('bar-warnings').locator('summary').click();
  await page.getByRole('button', { name: 'Fix bar 2' }).click();
  const chips = page.getByTestId('note-chip');
  await chips.first().click();
  await page.getByRole('button', { name: 'Tie to the next note' }).click();
  await expect(chips.first()).toContainText('tied');
  await page.getByRole('button', { name: 'Remove the tie' }).click();
  await expect(chips.first()).not.toContainText('tied');
});
