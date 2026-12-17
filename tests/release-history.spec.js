import { test, expect } from '@playwright/test';

test('homepage integrates 2.4 features into the existing lists, not a spotlight', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#coming-next, .release-preview')).toHaveCount(0);
  const polish = page
    .locator('.feature-step')
    .filter({ has: page.getByRole('heading', { name: 'Polish', exact: true }) });
  await expect(polish).toContainText(
    'New in 2.4: bendable Classic and Tapered arrows, smooth ink, editable pointers'
  );
  await expect(page.locator('#studio')).toContainText('Multi-clip editing, new in 2.4');
  await expect(page.locator('#studio')).toContainText('Plan a video, new in 2.4');
  await expect(page.locator('.footer-links').getByRole('link', { name: "What's new" })).toHaveAttribute(
    'href',
    './whatsnew.html'
  );

  await page
    .locator('.hero')
    .getByRole('link', { name: /What's new in Tiny Clips/ })
    .click();
  await expect(page).toHaveURL(/\/whatsnew\.html$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("What's new");
});

test('release history shows the combined 2.5 release and 2.4 by default', async ({ page }) => {
  await page.goto('/whatsnew.html');
  await expect(page.locator('.release-entry:visible h2')).toHaveText([
    '2.5.0 & 2.5.1 — Sharper focus, clearer sound',
    '2.4 — Make your point. Plan your story.',
  ]);
  await expect(page.getByRole('link', { name: '2.5.0 & 2.5.1', exact: true })).toHaveAttribute('href', '#v2-5');
  await expect(page.locator('#v2-5 .release-meta')).toHaveText('Available now Windows & macOS');
  await expect(page.locator('#v2-5')).toContainText('nine shapes');
  await expect(page.locator('#v2-5')).toContainText('Fill opacity');
  for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
    await expect(page.locator(selector)).toHaveAttribute('content', /new in Tiny Clips 2\.5\.0 and 2\.5\.1/);
  }

  const release = page.locator('#v2-4');
  await expect(page.getByRole('link', { name: '2.4', exact: true })).toHaveAttribute('href', '#v2-4');
  await expect(release.locator('.release-meta')).toHaveText('Windows & macOS');
  await expect(release).not.toContainText('not part of the current store version');
  for (const text of [
    'Classic and Tapered',
    'I-beam',
    'opacity',
    'Background tool',
    'cross-dissolves',
    'MP4',
    'storyboard',
    'templates',
    'teleprompter',
    'takes',
  ]) {
    await expect(release).toContainText(text);
  }
  await expect(release.getByRole('link', { name: 'macOS changelog' })).toHaveAttribute(
    'href',
    /\/main\/CHANGELOG\.md$/
  );
  await expect(release.getByRole('link', { name: 'Windows changelog' })).toHaveAttribute(
    'href',
    /windows\/CHANGELOG\.md$/
  );
  await expect(page.locator('#v2-3')).toContainText('generally available');
  await expect(page.locator('#v2-1')).toContainText("It's off by default");
  await expect(page.locator('#v2-1')).toContainText('macOS 26 or later');
  await expect(page.locator('#v2-0')).toContainText('Studio preview');
});

test('2.5 calls out project compatibility and platform-specific capture changes', async ({ page }) => {
  await page.goto('/whatsnew.html');
  const release = page.locator('#v2-5');
  const compatibility = release.getByRole('complementary', { name: 'Before you edit: Studio project compatibility' });
  await expect(compatibility).toContainText(/format v3, which older versions of Tiny Clips can't open/);
  await expect(compatibility).toContainText('original recording rather than the edited mix');
  await expect(release.getByRole('listitem').filter({ hasText: 'Snap inside apps on macOS' })).toContainText(
    'No additional permission is needed'
  );
  await expect(release.getByRole('listitem').filter({ hasText: 'Windows multi-monitor fix' })).toContainText(
    'before you start selecting'
  );
});

test('release page is discoverable and its section links work from the keyboard', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/whatsnew.html');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://tinyclips.app/whatsnew.html');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    'content',
    'https://tinyclips.app/whatsnew.html'
  );
  const response = await page.request.get('/sitemap.xml');
  expect(await response.text()).toContain('<loc>https://tinyclips.app/whatsnew.html</loc>');
  const releases = page.getByRole('navigation', { name: 'Releases', exact: true });
  await expect(releases.getByRole('link')).toHaveCount(2);
  await releases.getByText('Past releases').press('Enter');
  for (const version of ['2.5', '2.4', '2.3', '2.1', '2.0']) {
    await releases.getByRole('link', { name: new RegExp(`^${version.replace('.', '\\.')}`) }).focus();
    await page.keyboard.press('Enter');
    const id = `v${version.replace('.', '-')}`;
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator(`#${id} h2`)).toBeInViewport();
    await expect(page.locator('.release-entry:visible')).toHaveCount(['2.5', '2.4'].includes(version) ? 2 : 3);
  }
  await page.reload();
  await expect(page.locator('#v2-0 h2')).toBeInViewport();
  await releases.getByRole('link', { name: '2.4' }).click();
  await expect(page.locator('#v2-0')).toBeHidden();
  expect(errors).toEqual([]);
});

test('2.4 covers new capture tools and clearly scopes sharing and HDR changes', async ({ page }) => {
  await page.goto('/whatsnew.html');
  const release = page.locator('#v2-4');
  for (const text of [
    'Callouts with personality',
    'rectangle, oval, or thought cloud',
    'canvas expands automatically',
    'preserving transparency',
    'Redactions stay inside',
    'pixel-grid magnifier',
    'Keep at least one output enabled',
    'Copy and paste Studio annotations',
    '1920 × 1080',
    'resize the Plan pane',
    'Video, GIF, and scrolling captures are not yet covered',
  ]) {
    await expect(release).toContainText(text);
  }
  await expect(release.locator('kbd')).toHaveText('M');
  const sharing = release.getByRole('complementary', { name: 'Before you upgrade: sharing changes' });
  await expect(sharing).toContainText('Version 2.4 removes Uploadcare uploading on Windows and macOS');
  await expect(sharing).toContainText('Existing upload links remain available');
  await expect(sharing).toContainText('previously uploaded files stay in your Uploadcare project');
  await expect(sharing).toContainText('system Share');
  await expect(sharing).toContainText('cloud-synced');
  await expect(release.getByRole('img').first()).toHaveAccessibleName(
    /thought-cloud callout extending beyond the screenshot into an expanded canvas/
  );
});

for (const theme of ['light', 'dark']) {
  for (const width of [320, 390, 1440]) {
    test(`release history fits the ${theme} theme at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.addInitScript((value) => localStorage.setItem('tiny-clips-theme', value), theme);
      await page.goto('/whatsnew.html');
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.getByText('Past releases').click();
      for (const entry of await page.locator('.release-entry').all()) {
        const id = await entry.getAttribute('id');
        await page.locator(`.release-nav a[href="#${id}"]`).click();
        await expect(entry).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        expect(await entry.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
        for (const figure of await entry.locator('.release-figure').all()) {
          await expect(figure.getByRole('img')).toHaveAccessibleName(/^Illustration:/);
          const bounds = await figure.locator('svg').boundingBox();
          expect(bounds.width).toBeGreaterThan(240);
          expect(bounds.x).toBeGreaterThanOrEqual(0);
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
        }
      }
    });
  }
}

test('every release has labeled product artwork that follows the selected theme', async ({ page }) => {
  await page.goto('/whatsnew.html');
  for (const version of ['2-5', '2-4', '2-3', '2-1', '2-0']) {
    const artwork = page.locator(`#v${version} .release-figure`);
    await expect(artwork).toHaveCount(version === '2-4' ? 2 : 1);
    for (const figure of await artwork.all()) {
      await expect(figure.locator('figcaption')).toContainText('Illustration');
    }
  }
  const surfaces = () =>
    page.locator('.release-figure .fg-win').evaluateAll((items) => items.map((item) => getComputedStyle(item).fill));
  const light = await surfaces();
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click();
  const dark = await surfaces();
  expect(light.length).toBeGreaterThan(0);
  expect(dark.every((color, index) => color !== light[index])).toBe(true);
});

test('homepage to release history navigation works without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  const link = page.getByRole('link', { name: /What's new in Tiny Clips/ });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/whatsnew\.html$/);
  const releases = page.getByRole('navigation', { name: 'Releases', exact: true });
  await releases.getByRole('link', { name: '2.5.0 & 2.5.1', exact: true }).click();
  await expect(page.locator('#v2-5 h2')).toBeInViewport();
  await releases.getByText('Past releases').click();
  await releases.getByRole('link', { name: '2.0', exact: true }).click();
  await expect(page.locator('#v2-0 h2')).toBeInViewport();
  await expect(page.locator('[data-theme-toggle]')).toBeHidden();
  await context.close();
});
