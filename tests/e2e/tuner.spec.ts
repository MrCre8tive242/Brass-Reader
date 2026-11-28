import { test, expect } from '@playwright/test';
import { collectConsoleErrors, openPractice } from './helpers';
import { fakeMic, hzOf, toneWav } from './audio';
import { openDrone } from './pitchHelpers';

test.use({ launchOptions: fakeMic(toneWav('good', hzOf(70))) });

test.describe('tune a note: in tune', () => {
  test('listens, stops by itself, and says in tune, naming the note as the player reads it', async ({ page }) => {
    const errs = collectConsoleErrors(page);
    await openDrone(page, 'tn1');
    await openPractice(page, 'pitch');
    await page.getByTestId('tune-start').click();
    await expect(page.getByTestId('tune-listening')).toBeVisible({ timeout: 10_000 });
    const result = page.getByTestId('tune-result');
    await expect(result).toBeVisible({ timeout: 10_000 }); // stops on its own after about 3 seconds
    await expect(page.getByTestId('tune-note')).toHaveText('C (sounds Bb)'); // Bb trumpet: written C sounds Bb
    await expect(page.getByTestId('tune-verdict')).toHaveText('In tune');
    await expect(page.getByTestId('tune-start')).toHaveText(/Play again/);
    await expect(page.getByTestId('mic-live')).toBeHidden(); // the microphone is let go
    expect(errs).toEqual([]);
  });
});

