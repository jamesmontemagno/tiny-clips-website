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
