import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

test('the Pages editor loads under /web/ and redacts a local image without uploading', async ({ page, baseURL }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    if (request.method() !== 'GET' || url.origin !== baseURL || !/^\/web(\/|$)/.test(url.pathname)) {
      errors.push(`${request.method()} ${url}`);
    }
  });

  await page.goto('/web');
  await expect(page).toHaveURL('/web/');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const chooser = page.waitForEvent('filechooser');
  await button('Open image').click();
  await (await chooser).setFiles('site/assets/app-icon-128.png');
  await button('Redact').click();
  await button('Add').click();
  await expect(button('Undo')).toBeEnabled();
  const invite = page.getByRole('dialog', { name: 'Tiny Clips for Mac and Windows' });
  await button('Export').click();
  await button('Cancel').click();
  await expect(invite).toBeHidden();
  await button('Export').click();
  const downloaded = page.waitForEvent('download');
  await button('Download').click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  const png = await readFile(await download.path());
  const center = await page.evaluate(async (base64) => {
    const image = new globalThis.Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const context = new globalThis.OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    return [...context.getImageData(image.width / 2, image.height / 2, 1, 1).data];
  }, png.toString('base64'));
  expect(center).toEqual([0, 0, 0, 255]);
  await expect(invite.getByRole('button', { name: 'Dismiss' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(invite).toBeHidden();
  await expect(button('Export')).toBeFocused();
  await button('Export').click();
  const again = page.waitForEvent('download');
  await button('Download').click();
  await again;
  await expect(invite).toBeHidden();
  await button('Back').click();
  await expect(button('Discard')).toBeVisible();
  await button('Cancel').click();
  await button('Undo').click();
  await expect(button('Redo')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('the homepage offers paste and the editor can recover from a failed start with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const link = page.getByRole('link', { name: 'Try the web editor' });
  await expect(link.locator('..')).toContainText('paste');
  await page.route(
    '**/_framework/dotnet.js',
    async (route) => {
      await expect(page.getByRole('progressbar', { name: 'Tiny Clips' })).toBeVisible();
      expect(await page.locator('#loading').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
      await route.abort();
    },
    { times: 1 }
  );
  await link.click();
  await expect(page).toHaveURL('/web/');
  await expect(page.getByRole('alert')).toContainText('load the editor');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByRole('button', { name: 'Paste image' })).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});

test('paste works without clipboard permission and cannot replace an active edit', async ({ page }) => {
  await page.addInitScript(() => {
    window.clipboardReads = 0;
    navigator.clipboard.read = async () => {
      window.clipboardReads++;
      throw new DOMException('Denied', 'NotAllowedError');
    };
  });
  await page.goto('/web/');
  const button = (name) => page.getByRole('button', { name, exact: true });
  await expect(button('Paste image')).toBeVisible();
  expect(await page.evaluate(() => window.clipboardReads)).toBe(0);
  const png = Array.from(await readFile('site/assets/app-icon-128.png'));
  const paste = () =>
    page.evaluate((bytes) => {
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([new Uint8Array(bytes)], 'screen.png', { type: 'image/png' }));
      const event = new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true });
      document.activeElement.dispatchEvent(event);
      return event.defaultPrevented;
    }, png);
  await button('Paste image').press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Ctrl+V');
  expect(await paste()).toBe(false);
  await button('OK').click();
  expect(await paste()).toBe(true);
  await button('Redact').click();
  await button('Add').click();
  expect(await paste()).toBe(false);
  await expect(button('Undo')).toBeEnabled();
  expect(await page.evaluate(() => window.clipboardReads)).toBe(1);
});

test('paste refuses text and oversized images before reading their contents', async ({ page }) => {
  await page.addInitScript(() => {
    const items = [
      { types: ['text/plain'] },
      { types: ['image/png'], getType: async () => ({ type: 'image/png', size: 128 * 1024 * 1024 + 1 }) },
    ];
    navigator.clipboard.read = async () => [items.shift()];
  });
  await page.goto('/web/');
  for (const message of ['no image on the clipboard', '128 MiB']) {
    await page.getByRole('button', { name: 'Paste image' }).click();
    await expect(page.getByRole('dialog')).toContainText(message);
    await page.getByRole('button', { name: 'OK' }).click();
  }
  await expect(page.getByRole('button', { name: 'Open image' })).toBeVisible();
});

test('a proportional shape stays at Fit and its move and color form a single edit', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 866 });
  await page.goto('/web/');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const drag = async (x, y, dx, dy) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    await page.mouse.up();
  };
  const chooser = page.waitForEvent('filechooser');
  await button('Open image').click();
  await (await chooser).setFiles('site/assets/app-icon-512.png');
  await button('Shape').click();
  await button('Rectangle').click();
  await button('Yellow').click();
  await page.getByRole('combobox', { name: 'Stroke width' }).selectOption({ label: '4 px' });
  await expect(button('Undo')).toBeDisabled();
  // At Fit the 512 px image spans 768 CSS pixels. A 120 x 60 drag should draw an 80 px square.
  await drag(383, 314, 120, 60);
  await button('1 Rectangle, selected').click();
  await expect(button('Fit')).toBeVisible();
  await button('More settings').click();
  await expect(button('Width, 80')).toBeVisible();
  await expect(button('Height, 80')).toBeVisible();
  await button('Red').click();
  // Grab the handle below the outline without waiting for the color preview.
  await drag(443, 464, 60, 75);
  await expect(button('X, 200')).toBeVisible();
  await expect(button('Y, 210')).toBeVisible();
  await button('Cancel').click();

  await button('More settings').click();
  await expect(button('Yellow, selected')).toBeVisible();
  await expect(button('X, 160')).toBeVisible();
  await button('Red').click();
  await drag(443, 374, 60, 75);
  await button('Apply').click();
  await expect(button('Red, selected')).toBeVisible();
  await button('More settings').click();
  await expect(button('Y, 210')).toBeVisible();
  await button('Cancel').click();
  await button('Undo').click();
  await button('More settings').click();
  await expect(button('Yellow, selected')).toBeVisible();
  await expect(button('X, 160')).toBeVisible();
  await expect(button('Y, 160')).toBeVisible();
});

test.describe('narrow editor', () => {
  test.use({ locale: 'de-DE', viewport: { width: 390, height: 844 } });

  test('the clipboard button opens an image and the desktop link leaves the edit in place', async ({
    page,
    context,
  }) => {
    await page.addInitScript(
      (bytes) => {
        navigator.clipboard.read = async () => [
          new ClipboardItem({ 'image/png': new Blob([new Uint8Array(bytes)], { type: 'image/png' }) }),
        ];
      },
      Array.from(await readFile('site/assets/app-icon-128.png'))
    );
    await page.goto('/web/');
    const button = (name) => page.getByRole('button', { name, exact: true });
    await button('Bild einfügen').press('Enter');
    await button('Exportieren').press('Enter');
    const downloaded = page.waitForEvent('download');
    await button('Herunterladen').press('Enter');
    await downloaded;
    const link = page.getByRole('link', { name: 'Desktop-App herunterladen' });
    await expect(link).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await context.route('https://tinyclips.app/**', (route) => route.fulfill({ body: '' }));
    const tab = page.waitForEvent('popup');
    await page.keyboard.press('Enter');
    const desktop = await tab;
    await expect(desktop).toHaveURL('https://tinyclips.app/#download');
    expect(await desktop.evaluate(() => [window.opener, document.referrer])).toEqual([null, '']);
    await desktop.close();
    await expect(link).toBeHidden();
    await expect(button('Exportieren')).toBeFocused();
  });

  test('the translated color picker keeps focus inside nested sheets and returns to the color stop', async ({
    page,
  }) => {
    await page.goto('/web/');
    const button = (name) => page.getByRole('button', { name, exact: true });
    const chooser = page.waitForEvent('filechooser');
    await button('Bild öffnen').press('Enter');
    await (await chooser).setFiles('site/assets/app-icon-128.png');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await button('Mehr').press('Enter');
    await button('Hintergrund').press('Enter');
    await button('Farbverlauf').press('Enter');
    const start = page.getByRole('button', { name: /^Anfang, #/, includeHidden: true });
    await start.press('Enter');
    const picker = page.getByRole('dialog', { name: 'Eigene Farbe' });
    await expect(picker).toBeFocused();
    await start.focus();
    await expect(picker).toBeFocused();
    await page.keyboard.press('Tab');
    const cancel = picker.getByRole('button', { name: 'Abbrechen' });
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(picker.getByRole('button', { name: 'Anwenden' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(start).toBeFocused();
    await button('Abbrechen').press('Enter');
    await expect(button('Mehr')).toBeFocused();
  });
});
