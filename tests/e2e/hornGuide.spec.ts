import { test, expect } from '@playwright/test';
import { seedScore, openPractice } from './helpers';
import { notationToMusicXml, parseNotation } from '../../lib/omrNotation';

test('animated trumpet follows bar changes and can be included in the video', async ({page}) => {
  const xml = notationToMusicXml(parseNotation('time: 4/4\n1: A4:w\n2: C5:w\n3: R')).xml;
  await seedScore(page,'guide','Valve test',xml);
  await page.goto('/score/guide');
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy','0',{timeout:30000});
  await openPractice(page,'horn');
  await page.getByRole('button',{name:'Show trumpet guide'}).click();
  const guide = page.getByTestId('horn-guide');
  await expect(guide).toHaveAttribute('aria-label','A · 1 + 2');
  await page.getByRole('button',{name:'Next bar'}).click();
  await expect(guide).toHaveAttribute('aria-label','C · OPEN');
  await page.getByRole('button',{name:'Next bar'}).click();
  await expect(guide).toHaveAttribute('aria-label','Rest');
  await page.getByTestId('download-video').click();
  await expect(page.getByLabel('Include animated trumpet')).toBeChecked();
});

test('switches between valve and slide guides', async ({page}) => {
  const xml = notationToMusicXml(parseNotation('clef: bass\ntime: 4/4\n1: Bb2:w\n2: C3:w\n3: R')).xml;
  await seedScore(page,'lowguide','Low valve test',xml,'baritone');
  await page.goto('/score/lowguide');
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy','0',{timeout:30000});
  await openPractice(page,'horn');
  await page.getByRole('button',{name:'Show baritone guide'}).click();
  const guide = page.getByTestId('horn-guide');
  await expect(guide).toHaveAttribute('data-instrument','baritone');
  await expect(guide).toHaveAttribute('aria-label','B♭ · OPEN');
  await page.getByRole('button',{name:'Next bar'}).click();
  await expect(guide).toHaveAttribute('aria-label','C · 1 + 3');
  await page.getByLabel('Play as').selectOption('sousaphone');
  await expect(guide).toHaveAttribute('data-instrument','sousaphone');
  await page.getByLabel('Play as').selectOption('trombone');
  await expect(guide).toHaveAttribute('aria-label','C · SLIDE 6');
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
  await page.getByRole('button',{name:'Check bar 2'}).click();
  await expect(page.getByRole('heading',{name:'Independent reading'})).toBeVisible();
  await page.getByRole('button',{name:'Use new reading'}).click();
  await expect(page.getByRole('button',{name:'Check bar 2'})).toHaveCount(0);
  await page.getByRole('button',{name:'Undo last review change'}).click();
  await expect(page.getByRole('button',{name:'Check bar 2'})).toBeVisible();
  await page.getByLabel('Choose a bar to compare').selectOption('1');
  await expect(page.getByText('Original page',{exact:true})).toBeVisible();
});

test('woodwind practice and video use the selected key guide', async ({page}) => {
  const xml = notationToMusicXml(parseNotation('time: 4/4\n1: D4:w\n2: R')).xml;
  await seedScore(page,'wind','Keys',xml,'clarinet');
  await page.goto('/score/wind');
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy','0',{timeout:30000});
  await openPractice(page,'horn');
  await page.getByRole('button',{name:'Show clarinet guide'}).click();
  const guide = page.getByTestId('horn-guide');
  await expect(guide).toHaveAttribute('aria-label','D · MAIN KEYS');
  for (const id of ['altoSax','tenorSax']) {
    await page.getByLabel('Play as').selectOption(id);
    await expect(guide).toHaveAttribute('data-instrument',id);
    await expect(guide).toHaveAttribute('aria-label',/MAIN KEYS/);
  }
  await page.getByTestId('download-video').click();
  await expect(page.getByLabel('Include animated tenor sax')).toBeChecked();
});

test('learn steps across rests and perform keeps the score in view', async ({page}) => {
  const xml = notationToMusicXml(parseNotation('clef: bass\ntime: 4/4\n1: Bb2:h r:h\n2: E2:w')).xml;
  await seedScore(page,'modes','Modes',xml,'trombone');
  await page.goto('/score/modes');
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy','0',{timeout:30000});
  const toggle = (name:string) => page.getByRole('button',{name,exact:true}).click();
  await toggle('Learn');
  const guide = page.getByTestId('horn-guide');
  await expect(guide).toHaveAttribute('aria-label','B♭ · SLIDE 1');
  const digits = page.getByTestId('twobar').locator('.tb-fing text.num:visible').first();
  await expect(digits).toBeVisible({timeout:30000});
  // SVG labels must use the score's ink and computed size, even on the navy Learn screen.
  expect(await digits.evaluate(el => {
    const styles = getComputedStyle(el);
    return styles.fill === getComputedStyle(el.closest('svg')!).color &&
      Math.abs(parseFloat(styles.fontSize) - Number(el.getAttribute('font-size'))) < 0.1;
  })).toBe(true);
  await toggle('Next note');
  await expect(guide).toHaveAttribute('aria-label','E · SLIDE 7');
  await toggle('Previous note');
  await expect(guide).toHaveAttribute('aria-label','B♭ · SLIDE 1');
  await toggle('Train');
  await expect(page.locator('.coach')).toBeVisible();
  await toggle('Perform');
  await expect(guide).toHaveCount(0);
  await expect(page.getByLabel('Written for')).toBeHidden();
  await toggle('Play along');
  await expect(page.getByLabel('Written for')).toBeVisible();
});

test('edit an unflagged bar, add a lower octave and undo the change', async ({page})=>{
  await seedScore(page,'addoctave','Octaves',notationToMusicXml(parseNotation('clef: bass\ntime: 4/4\n1: G3:w\n2: F3:w')).xml,'sousaphone');
  await page.goto('/score/addoctave');
  await expect(page.getByTestId('score')).toHaveAttribute('data-busy','0',{timeout:30000});
  await openPractice(page,'edit');
  await page.getByRole('button',{name:'Edit bar 1'}).click();
  await page.getByRole('button',{name:'Add octave below'}).click();
  await expect(page.getByTestId('note-chip').nth(1)).toContainText('G2');
  await page.getByRole('button',{name:'Use my changes'}).click();
  const saved = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve=>{
      const open = indexedDB.open('keyval-store');
      open.onsuccess=()=>resolve(open.result);
    });
    const xml=await new Promise<string>(resolve=>{
      const req=db.transaction('keyval').objectStore('keyval').get('score:addoctave');
      req.onsuccess=()=>resolve(req.result.parts?.[0]?.xml ?? '');
    });
    db.close();
    return xml;
  });
  await expect.poll(saved).toContain('<chord');
  await openPractice(page,'edit');
  await page.getByRole('button',{name:'Undo last bar edit'}).click();
  await page.getByRole('button',{name:'Edit bar 1'}).click();
  await expect(page.getByTestId('note-chip')).toHaveCount(1);
  await expect.poll(saved).not.toContain('<chord');
});
