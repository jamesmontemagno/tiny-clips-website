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
  expect(errors).toEqual([]);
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
