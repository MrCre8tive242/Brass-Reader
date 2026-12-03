import { test, expect, type Page } from '@playwright/test';
import { collectConsoleErrors, openPractice } from './helpers';
import { openDrone } from './pitchHelpers';

const act = (o: Record<string, unknown>) => ({ type: null, tonic: null, minor: null, semitones: null, octaves: null, from: null, to: null, scope: null, bpm: null, on: null, instrument: null, mode: null, ...o });

/** Stand in for the AI: answer every request with `body`, and remember what the app sent. */
async function fakeAssist(page: Page, body: unknown) {
  const sent: { text: string; context: { writtenKey: string; bars: number } }[] = [];
  await page.route('**/api/assist', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return sent;
}

test('Ask: "change the key to F" moves the music, is kept after a reload, and can be undone', async ({ page }) => {
  const errs = collectConsoleErrors(page);
  await openDrone(page, 'as1');
  await openPractice(page, 'ask');
  const box = page.getByTestId('assist');
  await expect(box).toHaveAttribute('data-written-key', 'C major');
  const sent = await fakeAssist(page, { reply: 'Changed to F major.', actions: [act({ type: 'key', tonic: 'F', minor: false, scope: 'all' })] });
  await page.getByLabel('Ask the assistant').fill('change the key to F');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByTestId('assist-reply')).toContainText('Changed to F major.');
  await expect(box).toHaveAttribute('data-written-key', 'F major');
  // the app told the AI what it needs, and nothing more
  expect(sent[0].text).toBe('change the key to F');
  expect(sent[0].context.writtenKey).toBe('C major');
  expect(sent[0].context.bars).toBe(4);
  await page.reload();
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy', '0', { timeout: 30_000 });
  await openPractice(page, 'ask');
  await expect(page.getByTestId('assist')).toHaveAttribute('data-written-key', 'F major');
  // undo (in a fresh visit: ask, then undo)
  await fakeAssist(page, { reply: 'Up a whole step.', actions: [act({ type: 'transpose', semitones: 2, scope: 'all' }), act({ type: 'tempo', bpm: 80 })] });
  await page.getByLabel('Ask the assistant').fill('up a whole step at 80');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByTestId('assist')).toHaveAttribute('data-written-key', 'G major');
  await expect(page.getByTestId('assist')).toHaveAttribute('data-bpm', '80');
  await page.getByTestId('assist-undo').click();
  await expect(page.getByTestId('assist')).toHaveAttribute('data-written-key', 'F major');
  await expect(page.getByTestId('assist')).not.toHaveAttribute('data-bpm', '80');
  expect(errs).toEqual([]);
});

test('Ask: a question gets an answer; a server problem shows a plain message', async ({ page }) => {
  await openDrone(page, 'as2');
  await openPractice(page, 'ask');
  await fakeAssist(page, { reply: 'It is in C major, 4 bars long.', actions: [] });
  await page.getByRole('button', { name: 'What key is this in?' }).click();
  await expect(page.getByTestId('assist-reply')).toContainText('C major');
  await page.unroute('**/api/assist');
  await page.route('**/api/assist', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'The assistant is busy. Try again in a minute.' }) }));
  await page.getByLabel('Ask the assistant').fill('up an octave');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'busy' })).toBeVisible();
});
