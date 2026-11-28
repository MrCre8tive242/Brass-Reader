import { test, expect } from '@playwright/test';
import { openPractice } from './helpers';
import { fakeMic, hzOf, toneWav } from './audio';
import { openDrone } from './pitchHelpers';

test.use({ launchOptions: fakeMic(toneWav('sharp40', hzOf(70.4))) });

test.describe('tune a note: sharp', () => {
  test('a note 40 cents high is sharp, with what to do about it', async ({ page }) => {
    await openDrone(page, 'tn2');
    await openPractice(page, 'pitch');
    await page.getByTestId('tune-start').click();
    await expect(page.getByTestId('tune-result')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('tune-verdict')).toHaveText('Sharp');
    await expect(page.getByTestId('tune-result')).toContainText(/pull the main tuning slide out/i);
  });
});
