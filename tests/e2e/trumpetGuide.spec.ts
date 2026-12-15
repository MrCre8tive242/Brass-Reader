import { test, expect } from '@playwright/test';
import { seedScore, openPractice } from './helpers';
import { notationToMusicXml, parseNotation } from '../../lib/omrNotation';

test('animated trumpet follows bar changes and can be included in the video', async ({page}) => {
  const xml = notationToMusicXml(parseNotation('time: 4/4\n1: A4:w\n2: C5:w\n3: R')).xml;
  await seedScore(page,'guide','Valve test',xml);
  await page.goto('/score/guide');
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy','0',{timeout:30000});
  await openPractice(page,'trumpet');
  await page.getByRole('button',{name:'Show trumpet guide'}).click();
  const guide = page.getByTestId('trumpet-guide');
  await expect(guide).toHaveAttribute('aria-label','A · 1 + 2');
  await page.getByRole('button',{name:'Next bar'}).click();
  await expect(guide).toHaveAttribute('aria-label','C · OPEN');
  await page.getByRole('button',{name:'Next bar'}).click();
  await expect(guide).toHaveAttribute('aria-label','Rest');
  await page.getByTestId('download-video').click();
  await expect(page.getByLabel('Include animated trumpet')).toBeChecked();
});

test('an independent scan flags pitch errors and unflagged bars can also be checked', async ({page}) => {
  await page.route('**/api/omr', async route => {
    if (route.request().method() === 'GET') return route.fulfill({json:{claude:true}});
    const changed = route.request().postDataJSON().hints.crossCheck;
    const musicxml = notationToMusicXml(parseNotation('time: 4/4\n1: C5:w\n2: ' + (changed ? 'E5' : 'D5') + ':w')).xml;
    await route.fulfill({json:{musicxml,engine:'claude',warnings:[]}});
  });
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/sample-scan.pdf');
  await page.getByLabel(/Double-check notes/).check();
  await page.getByRole('button',{name:'Read PDF'}).click();
  await expect(page.getByRole('button',{name:'Check bar 2'})).toBeVisible({timeout:20000});
  await page.getByLabel('Choose a bar to compare').selectOption('1');
  await expect(page.getByText('Original page',{exact:true})).toBeVisible();
});
