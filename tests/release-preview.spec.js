import { test, expect } from '@playwright/test';

test('hero announcement links to an explicitly upcoming release preview', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });
  const teaser = page.getByRole('link', { name: /Coming next: annotation overhaul/ });
  await expect(teaser).toHaveAttribute('href', '#coming-next');
  await teaser.click();
  await expect(page).toHaveURL(/#coming-next$/);
  const preview = page.getByRole('region', { name: 'Make your point. Plan your story.' });
  await expect(preview).toBeInViewport();
  await expect(preview).toContainText('Next release preview · Windows & macOS');
  await expect(preview).toContainText('not the current store version');
  await expect(preview.getByRole('link', { name: 'macOS', exact: true })).toHaveAttribute(
    'href',
    'https://github.com/jamesmontemagno/tiny-clips/blob/main/CHANGELOG.md#unreleased'
  );
  await expect(preview.getByRole('link', { name: 'Windows', exact: true })).toHaveAttribute(
    'href',
    'https://github.com/jamesmontemagno/tiny-clips/blob/main/windows/CHANGELOG.md#unreleased'
  );
});

test('release highlights explain annotation, multi-clip editing, and planning', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });
  const features = page.locator('#coming-next article');
  await expect(features).toHaveCount(2);
  for (const text of [
    'Classic or Tapered',
    'drag to bend',
    'Smooth, tapered ink',
    'I-beam pointers',
    'opacity',
    'Background tool',
  ]) {
    await expect(features.nth(0)).toContainText(text);
  }
  for (const text of [
    'Multi-clip editing',
    'Clips Library',
    'cross-dissolves',
    'MP4',
    'Full plan mode',
    'template',
    'teleprompter',
    'take',
  ]) {
    await expect(features.nth(1)).toContainText(new RegExp(text, 'i'));
  }
  await expect(page.locator('#coming-next figcaption')).toHaveCount(2);
  await expect(page.locator('#coming-next figcaption').nth(0)).toContainText('Illustrative preview');
  await expect(page.locator('#coming-next figcaption').nth(1)).toContainText('Illustrative workflow');
});

for (const theme of ['light', 'dark']) {
  for (const width of [320, 390, 1440]) {
    test(`release illustrations fit the ${theme} theme at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.addInitScript((value) => localStorage.setItem('tiny-clips-theme', value), theme);
      await page.goto('/#coming-next', { waitUntil: 'load' });
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      for (const figure of await page.locator('#coming-next figure').all()) {
        await figure.scrollIntoViewIfNeeded();
        await expect(figure).toBeInViewport();
        expect(await figure.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      }
    });
  }
}

test('release content and announcement work without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/', { waitUntil: 'load' });
  const teaser = page.getByRole('link', { name: /Coming next: annotation overhaul/ });
  await teaser.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#coming-next$/);
  await expect(page.locator('#coming-next')).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'One story. As many clips as it takes.' })).toBeVisible();
  await context.close();
});
