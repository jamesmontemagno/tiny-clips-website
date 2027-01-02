import { test, expect } from '@playwright/test';

test('homepage integrates 2.4 features into the existing lists, not a spotlight', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#coming-next, .release-preview')).toHaveCount(0);
  const polish = page
    .locator('.feature-step')
    .filter({ has: page.getByRole('heading', { name: 'Polish', exact: true }) });
  await expect(polish).toContainText('New in 2.4: bendable Classic and Tapered arrows, smooth ink, editable pointers');
  await expect(polish).toContainText('New in 3.0: annotate any video frame');
  await expect(page.locator('#studio')).toContainText('Multi-clip editing, new in 2.4');
  await expect(page.locator('#studio')).toContainText('Plan a video, new in 2.4');
  await expect(page.locator('#studio')).toContainText('Highlights, step export, and Demo Kit, new in 3.0');
  await expect(page.locator('.footer-links').getByRole('link', { name: "What's new" })).toHaveAttribute(
    'href',
    './whatsnew.html'
  );

  await page
    .locator('.hero')
    .getByRole('link', { name: /^what's new in Tiny Clips 3\.0/i })
    .click();
  await expect(page).toHaveURL(/\/whatsnew\.html#v3-0$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("What's new");
  await expect(page.locator('#v3-0 h2')).toBeInViewport();
});

test('release history shows 3.1 and 3.0 by default', async ({ page }) => {
  await page.goto('/whatsnew.html');
  await expect(page.locator('.release-entry:visible h2')).toHaveText([
    '3.1 — Spotlight it. Add music. Use your language.',
    '3.0 — One take. Every output you need.',
  ]);
  await expect(page.getByRole('link', { name: '3.1', exact: true })).toHaveAttribute('href', '#v3-1');
  await expect(page.getByRole('link', { name: '3.0', exact: true })).toHaveAttribute('href', '#v3-0');
  await expect(page.locator('#v3-1 .release-meta')).toHaveText('Available now Windows & macOS');
  await expect(page.locator('#v3-0 .release-meta')).toHaveText('Available now Windows & macOS');
  await expect(page.locator('#v2-5 .release-meta')).toHaveText('Windows & macOS');
  await expect(page.locator('#v2-5')).toContainText('nine shapes');
  await expect(page.locator('#v2-5')).toContainText('Fill opacity');
  for (const selector of [
    'meta[name="description"]',
    'meta[property="og:description"]',
    'meta[name="twitter:description"]',
  ]) {
    await expect(page.locator(selector)).toHaveAttribute(
      'content',
      /What's new in Tiny Clips 3\.1 for Windows and macOS/
    );
  }

  await page.goto('/whatsnew.html#v2-5');
  await expect(page.locator('#v2-5')).toBeVisible();

  await page.goto('/whatsnew.html#v2-4');
  const release = page.locator('#v2-4');
  await expect(release).toBeVisible();
  await page.getByText('Past releases').click();
  await expect(page.getByRole('link', { name: '2.5.0 & 2.5.1', exact: true })).toHaveAttribute('href', '#v2-5');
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
  await page.goto('/whatsnew.html#v2-5');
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
  for (const version of ['3.1', '3.0', '2.5', '2.4', '2.3', '2.1', '2.0']) {
    await releases.getByRole('link', { name: new RegExp(`^${version.replace('.', '\\.')}`) }).focus();
    await page.keyboard.press('Enter');
    const id = `v${version.replace('.', '-')}`;
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator(`#${id} h2`)).toBeInViewport();
    await expect(page.locator('.release-entry:visible')).toHaveCount(['3.1', '3.0'].includes(version) ? 2 : 3);
  }
  await page.reload();
  await expect(page.locator('#v2-0 h2')).toBeInViewport();
  await releases.getByText('Past releases').click();
  await releases.getByRole('link', { name: '2.4' }).click();
  await expect(page.locator('#v2-0')).toBeHidden();
  expect(errors).toEqual([]);
});

test('2.4 covers new capture tools and clearly scopes sharing and HDR changes', async ({ page }) => {
  await page.goto('/whatsnew.html#v2-4');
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
  for (const version of ['3-1', '3-0', '2-5', '2-4', '2-3', '2-1', '2-0']) {
    const artwork = page.locator(`#v${version} .release-figure`);
    await expect(artwork).toHaveCount(version === '3-1' ? 3 : ['3-0', '2-4'].includes(version) ? 2 : 1);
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
  const link = page.getByRole('link', { name: /what's new in Tiny Clips 3\.0/i });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/whatsnew\.html#v3-0$/);
  await expect(page.locator('#v3-0 h2')).toBeInViewport();
  const releases = page.getByRole('navigation', { name: 'Releases', exact: true });
  await releases.getByText('Past releases').click();
  await releases.getByRole('link', { name: '2.5.0 & 2.5.1', exact: true }).click();
  await expect(page.locator('#v2-5 h2')).toBeInViewport();
  await releases.getByRole('link', { name: '2.0', exact: true }).click();
  await expect(page.locator('#v2-0 h2')).toBeInViewport();
  await expect(page.locator('[data-theme-toggle]')).toBeHidden();
  await context.close();
});

test('3.0 covers platform limits and gives no release date or pre-release wording', async ({ page }) => {
  await page.goto('/whatsnew.html');
  const release = page.locator('#v3-0');
  await expect(release).not.toContainText(/coming|preview, not|unreleased|isn't in the current|release date/i);
  for (const text of [
    'Annotate this frame',
    'up to 30 seconds',
    'silent at 1x',
    'not another MP4',
    'Highlights',
    'Export Step',
    'Plan → Chapters',
    'Caption finished video',
    'Mark moment',
    'Freeze before selecting',
    'Replace Image',
  ]) {
    await expect(release).toContainText(text);
  }
  const platform = release.getByRole('complementary', { name: 'Platform differences' });
  await expect(platform).toContainText('macOS offers 1, 2, 4, 8, or 16 MB. Windows offers 1, 2, 5, or 10 MB.');
  await expect(platform).toContainText('macOS 26 or later');
  await expect(release.getByRole('complementary', { name: /Studio project compatibility/ })).toContainText(
    'project format v4'
  );
  for (const figure of await release.locator('.release-figure').all()) {
    await expect(figure.getByRole('img')).toHaveAccessibleName(/^Illustration:/);
  }

  await page.evaluate(() => (document.documentElement.dataset.platform = 'macos'));
  await expect(release.getByText('Output speed changes the saved movie')).toBeVisible();
  await expect(release.getByText('Preview speed changes playback in the trimmer only')).toBeHidden();
  await page.evaluate(() => (document.documentElement.dataset.platform = 'windows'));
  await expect(release.getByText('Preview speed changes playback in the trimmer only')).toBeVisible();
  await expect(release.getByText('Output speed changes the saved movie')).toBeHidden();
});

test('3.1 covers music, languages, Windows additions, and Agent Control, and links to real docs sections', async ({
  page,
}) => {
  await page.goto('/whatsnew.html');
  const release = page.locator('#v3-1');
  await expect(release).not.toContainText(/coming|unreleased|release date/i);
  for (const text of [
    'Music…',
    'two 5-minute songs fill a 10-minute video',
    'Choose Image…',
    'From Clipboard',
    'Take Screenshot…',
    'snap to 15° steps',
    'never the image or its rotation',
    'Spotlight what matters',
    'black at 60%',
    "Spotlight dims, it doesn't hide",
    'crossfade',
    "agents don't see it",
    'Spanish, French, German, Brazilian Portuguese, Italian, Japanese, Simplified Chinese, and Korean',
    'some screens still use English',
    'New 3D app icon',
    'Highlights lane starts hidden',
    'Print Screen',
    'Close all screenshot editors',
    '--toolsets essentials',
  ]) {
    await expect(release).toContainText(text);
  }
  await expect(release.getByRole('complementary', { name: /music in older versions/ })).toContainText(
    'plays the music as narration, without fades'
  );
  for (const figure of await release.locator('.release-figure').all()) {
    await expect(figure.getByRole('img')).toHaveAccessibleName(/^Illustration:/);
  }
  const links = await release
    .locator('a[href]')
    .evaluateAll((items) => items.map((a) => a.getAttribute('href')).filter((href) => /^\.\/[\w-]+\.html#/.test(href)));
  expect(links).toEqual(
    expect.arrayContaining([
      './docs-studio.html#music',
      './docs-editor.html#images',
      './docs-editor.html#spotlight',
      './docs-studio.html#spotlight',
      './docs-help.html#language',
      './docs-capture.html#shortcuts',
      './docs-editor.html#open',
      './agents.html#whats-new-mcp',
    ])
  );
  for (const href of new Set(links)) {
    const [file, hash] = href.slice(2).split('#');
    await page.goto(`/${file}`);
    await expect(page.locator(`[id="${hash}"]`), `${href} should exist`).toHaveCount(1);
  }
});

test('3.1 docs sections are tagged as new in 3.1', async ({ page }) => {
  for (const [path, id] of [
    ['/docs-studio.html', 'music'],
    ['/docs-help.html', 'language'],
    ['/docs-editor.html', 'images'],
    ['/docs-editor.html', 'spotlight'],
    ['/docs-studio.html', 'spotlight'],
  ]) {
    await page.goto(path);
    const heading = page.locator(`article h2#${id}`);
    await expect(heading).toHaveCount(1);
    await expect(heading.locator('xpath=following-sibling::*[1]').locator('.doc-tag')).toHaveText('New in 3.1');
  }
  await page.goto('/docs-editor.html');
  await expect(page.locator('#open ~ p .doc-tag').first()).toHaveText('New in 3.1');
  await page.goto('/docs-capture.html');
  await expect(page.locator('#shortcuts ~ p.os-windows-only .doc-tag').first()).toHaveText('New in 3.1');
});

test('3.0 docs sections exist where the site links to them and are tagged as new in 3.0', async ({ page }) => {
  const targets = [
    ['/docs-studio.html', 'demo-kit'],
    ['/docs-studio.html', 'steps'],
    ['/docs-studio.html', 'styles'],
    ['/docs-studio.html', 'voice-cleanup'],
    ['/docs-recording.html', 'trimmer-handoffs'],
    ['/docs-recording.html', 'mark-moments'],
    ['/docs-recording.html', 'gif-editor'],
    ['/docs-capture.html', 'capture-helpers'],
    ['/docs-editor.html', 'styles'],
    ['/agents.html', 'whats-new-3'],
  ];
  for (const [path, id] of targets) {
    await page.goto(path);
    const heading = page.locator(`article h2#${id}`);
    await expect(heading).toHaveCount(1);
    const section = heading.locator('xpath=following-sibling::*[1]');
    await expect(section.locator('.doc-tag')).toHaveText('New in 3.0');
  }
  for (const path of [
    '/docs.html',
    '/docs-capture.html',
    '/docs-editor.html',
    '/docs-recording.html',
    '/docs-studio.html',
  ]) {
    await page.goto(path);
    await expect(page.locator('article .doc-note').filter({ hasText: 'New in Tiny Clips 3.0' })).toContainText(
      'features added in 3.0'
    );
  }
  for (const path of [
    '/docs-help.html',
    '/docs-capture.html',
    '/docs-recording.html',
    '/docs-studio.html',
    '/docs.html',
  ]) {
    await page.goto(path);
    await expect(page.locator('article')).not.toContainText(/coming in 3\.0|isn't in the current store|3\.0 preview/i);
  }

  // Every in-page link on the homepage that points at a docs section must resolve.
  await page.goto('/');
  const links = await page
    .locator('#handoffs a[href], #features a[href], #studio a[href]')
    .evaluateAll((items) => items.map((a) => a.getAttribute('href')).filter((href) => /^\.\/[\w-]+\.html#/.test(href)));
  expect(links.length).toBeGreaterThan(0);
  for (const href of new Set(links)) {
    const [file, hash] = href.slice(2).split('#');
    await page.goto(`/${file}`);
    await expect(page.locator(`[id="${hash}"]`), `${href} should exist`).toHaveCount(1);
  }
});

test('3.0 capture highlights link to the precision region controls', async ({ page }) => {
  await page.goto('/whatsnew.html#v3-0');
  await page.getByRole('link', { name: 'all the region selection controls' }).click();
  await expect(page).toHaveURL(/\/docs-capture\.html#region-selection$/);
  const heading = page.getByRole('heading', { name: 'Aim a region precisely' });
  await expect(heading).toBeVisible();
  const controls = heading.locator('xpath=following-sibling::ul[1]').getByRole('listitem');
  await expect(controls.filter({ hasText: 'Slow the pointer' })).toContainText(
    'Ctrl on Windows or Command on macOS'
  );
  await expect(controls.filter({ hasText: 'Move the whole region' })).toContainText('Hold Space and drag');
  const toc = page.getByRole('navigation', { name: 'On this page' });
  await expect(toc.getByRole('link', { name: 'Aim a region precisely' })).toHaveAttribute('href', '#region-selection');
});

test.describe('homepage handoffs', () => {
  const watchErrors = (page) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`);
    });
    return errors;
  };
  test('one take offers three outputs, says what each uses, and works by keyboard', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => (document.documentElement.dataset.platform = 'windows'));
    const section = page.locator('#handoffs');
    await expect(section.getByRole('heading', { level: 2, name: 'One take. Every output you need.' })).toBeVisible();
    await expect(section).not.toContainText(/coming|isn't in the current|release date/i);

    const lab = section.locator('[data-handoff-lab]');
    const tabs = lab.getByRole('tab');
    await expect(tabs).toHaveText([/Annotate this frame/, /Make GIF from selection/, /Continue in Studio/]);
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await expect(lab.getByRole('tabpanel')).toHaveCount(1);
    await expect(lab.getByRole('tabpanel')).toContainText('Close the editor and the take is still paused at 0:05.');

    await tabs.nth(1).click();
    await expect(lab).toHaveAttribute('data-active', 'gif');
    await expect(lab.locator('[data-handoff-uses]')).toHaveText(
      'Make GIF from selection uses the selection, In to Out.'
    );
    await expect(lab.getByRole('tabpanel')).toContainText('30 seconds');
    await expect(lab.getByRole('tabpanel')).toContainText('silent at 1x');

    await tabs.nth(1).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(2)).toBeFocused();
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(lab.getByRole('tabpanel')).toContainText('Studio opens at 1x. Preview speed stays in the trimmer.');
    await page.keyboard.press('Home');
    await expect(tabs.first()).toBeFocused();
    await page.keyboard.press('End');
    await expect(tabs.nth(2)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');

    await page.evaluate(() => (document.documentElement.dataset.platform = 'macos'));
    await expect(tabs).toHaveText([/Annotate This Frame/, /Make GIF from Selection/, /Continue in Studio/]);
  });

  test('without JavaScript every output stays visible and nothing needs a script', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');
    const lab = page.locator('[data-handoff-lab]');
    await expect(lab.getByRole('tablist')).toBeHidden();
    for (const panel of await lab.locator('[data-handoff-panel]').all()) await expect(panel).toBeVisible();
    for (const box of await page.locator('[data-kit-output]').all()) await expect(box).toBeDisabled();
    await context.close();
  });

  test('Demo Kit lists exactly the files you choose and keeps the project private', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => (document.documentElement.dataset.platform = 'windows'));
    const kit = page.locator('[data-demo-kit]');
    const files = kit.locator('[data-kit-file]:visible');
    await expect(kit.getByRole('checkbox')).toHaveCount(5);
    await expect(kit.getByRole('checkbox', { name: /Finished video/ })).toBeChecked();
    await expect(kit.getByRole('checkbox', { name: /Reviewed subtitles/ })).not.toBeChecked();
    await expect(kit.locator('[data-kit-count]')).toHaveText('3 files will be saved');
    await expect(files).toHaveCount(3);
    await expect(kit).toContainText('Not saved: the Studio project, notes, scripts, or other takes.');

    await kit.getByRole('checkbox', { name: /Reviewed subtitles/ }).check();
    await expect(files).toHaveCount(4);
    await expect(kit.locator('[data-kit-file="subtitles"]')).toBeVisible();
    for (const name of [/Finished video/, /Step or highlight/, /Public chapters/, /Reviewed subtitles/]) {
      await kit.getByRole('checkbox', { name }).uncheck();
    }
    await expect(kit.locator('[data-kit-count]')).toHaveText('0 files will be saved');
    await expect(kit.locator('[data-kit-empty]')).toBeVisible();
    await kit.getByRole('checkbox', { name: /Finished frame/ }).check();
    await expect(kit.locator('[data-kit-count]')).toHaveText('1 file will be saved');
    await expect(kit.locator('[data-kit-empty]')).toBeHidden();
    expect(errors).toEqual([]);

    await page.evaluate(() => (document.documentElement.dataset.platform = 'macos'));
    await expect(kit).toContainText('Loop.gif');
    await expect(kit).toContainText('Demo.mp4');
  });

  for (const theme of ['light', 'dark']) {
    for (const width of [320, 390, 1440]) {
      test(`handoffs fit the ${theme} theme at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.addInitScript((value) => localStorage.setItem('tiny-clips-theme', value), theme);
        await page.goto('/', { waitUntil: 'load' });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        const lab = page.locator('[data-handoff-lab]');
        for (const tab of await lab.getByRole('tab').all()) {
          await tab.click();
          const panel = lab.getByRole('tabpanel');
          await expect(panel).toBeVisible();
          expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        }
        const kit = await page.locator('[data-demo-kit]').boundingBox();
        expect(kit.x).toBeGreaterThanOrEqual(0);
        expect(kit.x + kit.width).toBeLessThanOrEqual(width);
      });
    }
  }
});
