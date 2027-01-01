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
