/* global ClipboardEvent, ClipboardItem, DataTransfer, document, window */
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

function watchLocalRequests(page, baseURL) {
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

  return errors;
}

const buttons = (page) => (name) => page.getByRole('button', { name, exact: true });

async function pickImage(page, action = 'Open image', size = 128) {
  const chooser = page.waitForEvent('filechooser');
  await buttons(page)(action).click();
  await (await chooser).setFiles(`site/assets/app-icon-${size}.png`);
}

async function centerPixel(page, src) {
  return page.evaluate(async (uri) => {
    const image = new globalThis.Image();
    image.src = uri;
    await image.decode();
    const context = new globalThis.OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    return [...context.getImageData(image.width / 2, image.height / 2, 1, 1).data];
  }, src);
}

test('the Pages editor loads under /web/ and redacts a local image without uploading', async ({ page, baseURL }) => {
  const errors = watchLocalRequests(page, baseURL);
  await page.goto('/web');
  await expect(page).toHaveURL('/web/');
  const button = buttons(page);
  await pickImage(page);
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
  expect(await centerPixel(page, `data:image/png;base64,${png.toString('base64')}`)).toEqual([0, 0, 0, 255]);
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
  await expect(link.locator('..')).toContainText(/paste.*drafts.*automatically in this browser/i);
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

test.describe('browser drafts', () => {
  const saved = (page) => expect(buttons(page)('Saved')).toBeDisabled();
  const tile = (page) => page.getByRole('button', { name: /^Open draft:/ });
  const previewImage = (page) => page.locator('[data-automation-id^="Draft-"] img');
  const markers = (page) =>
    page.evaluate(() => Object.keys(window.localStorage).filter((key) => key.startsWith('tiny-clips-drafts:')));

  async function addRedaction(page) {
    await buttons(page)('Redact').click();
    await buttons(page)('Add').click();
  }

  async function expectMaskedPreview(page) {
    const preview = previewImage(page);
    await expect(preview).toHaveAttribute('src', /./);
    expect(await centerPixel(page, await preview.getAttribute('src'))).toEqual([0, 0, 0, 255]);
  }

  async function createDraft(page, name) {
    await page.goto('/web/');
    await pickImage(page);
    await saveDraft(page, name);
  }

  async function saveDraft(page, name = '') {
    await buttons(page)('Save draft').click();
    await page.getByRole('textbox').fill(name);
    await buttons(page)('Save').click();
    await saved(page);
  }

  async function expectCloseWarning(page) {
    const warning = page.waitForEvent('dialog');
    await page.close({ runBeforeUnload: true });
    const dialog = await warning;
    expect(dialog.type()).toBe('beforeunload');
    await dialog.dismiss();
  }

  async function storage(page) {
    return page.evaluate(async () => {
      const request = (op) =>
        new Promise((resolve, reject) => {
          op.onsuccess = () => resolve(op.result);
          op.onerror = () => reject(op.error);
        });
      const db = await request(globalThis.indexedDB.open('tiny-clips-drafts'));
      try {
        const tx = db.transaction([...db.objectStoreNames]);
        const [drafts, images, previews] = await Promise.all([
          request(tx.objectStore('drafts').getAll()),
          request(tx.objectStore('images').count()),
          request(tx.objectStore('previews').count()),
        ]);
        return {
          layers: drafts.map((d) => JSON.parse(new TextDecoder().decode(d.manifest)).Layers.length),
          images,
          previews,
        };
      } finally {
        db.close();
      }
    });
  }

  test('only Save opts in; editable layers, undo and redo autosave with a redacted preview and no upload', async ({
    page,
    baseURL,
  }) => {
    const errors = watchLocalRequests(page, baseURL);
    const button = buttons(page);
    await page.goto('/web/');
    await pickImage(page);
    await addRedaction(page);
    await button('Save draft').press('Enter');
    const consent = page.getByRole('dialog', { name: 'Save draft' });
    await expect(consent).toHaveAccessibleDescription(/even details you crop or redact/);
    await expect(consent.getByRole('textbox', { name: 'Draft name (optional)' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button('Save draft')).toBeFocused();
    expect(await storage(page)).toEqual({ layers: [], images: 0, previews: 0 });
    expect(await markers(page)).toEqual([]);

    await saveDraft(page);
    await button('Undo').click();
    await saved(page);
    expect((await storage(page)).layers).toEqual([0]);
    await button('Redo').click();
    await saved(page);
    await page.reload();
    await expect(tile(page)).toHaveAccessibleName(/^Open draft: Untitled,/);
    await expectMaskedPreview(page);

    await button(/^More, Untitled,/).press('Enter');
    await button('Rename').press('Enter');
    await page.getByRole('textbox').fill('Receipt');
    await button('Save').press('Enter');
    await expect(button(/^More, Receipt,/)).toBeFocused();
    await pickImage(page);
    await saveDraft(page, 'Ticket');
    await button('Back').click();
    await expect(tile(page).first()).toHaveAccessibleName(/^Open draft: Ticket,/);
    await button(/^Open draft: Receipt,/).press('Enter');
    await expect(button('Undo')).toBeDisabled();
    await button('1 Redact').click();
    await button('Duplicate').click();
    await button('Back').click();
    await expect(tile(page).first()).toHaveAccessibleName(/^Open draft: Receipt,/);
    await expect(tile(page).first()).toBeFocused();
    expect((await storage(page)).layers.sort()).toEqual([0, 2]);
    expect(errors).toEqual([]);
  });

  test('blocked site storage still allows editing and downloading without an upload', async ({ page, baseURL }) => {
    const errors = watchLocalRequests(page, baseURL);
    const button = buttons(page);
    await page.addInitScript(() => {
      const open = globalThis.IDBFactory.prototype.open;
      globalThis.IDBFactory.prototype.open = function (name, ...args) {
        if (name === 'tiny-clips-drafts') throw new DOMException('Blocked', 'SecurityError');
        return open.call(this, name, ...args);
      };
    });
    await page.goto('/web/');
    await expect(page.getByText(/Allow site storage/)).toBeVisible();
    await pickImage(page);
    await addRedaction(page);
    await button('Save draft').click();
    await button('Save').click();
    await expect(page.locator('dialog[open]')).toContainText('Allow site storage');
    await button('OK').click();
    await expect(button('Draft not saved. Retry')).toBeEnabled();
    await button('Export').click();
    const download = page.waitForEvent('download');
    await button('Download').click();
    expect(await (await download).failure()).toBeNull();
    expect(errors).toEqual([]);
  });

  test('a temporary read error does not label a healthy draft as damaged', async ({ page }) => {
    await createDraft(page);
    await buttons(page)('Back').click();
    await expect(tile(page)).toBeVisible();
    await page.evaluate(() => {
      const store = globalThis.IDBObjectStore.prototype;
      const get = store.get;
      store.get = function (...args) {
        if (this.name === 'images') {
          store.get = get;
          throw new DOMException('Blocked', 'SecurityError');
        }
        return get.apply(this, args);
      };
    });
    await tile(page).click();
    await expect(page.locator('dialog[open]')).toContainText('Allow site storage');
    await buttons(page)('OK').click();
    await tile(page).click();
    await saved(page);
  });

  async function abortRedactionSave(page, gallery) {
    const button = buttons(page);
    await createDraft(page);
    if (gallery) {
      await gallery.goto('/web/');
      await expect(previewImage(gallery)).toBeVisible();
      await page.bringToFront();
    }
    await page.evaluate(() => {
      const store = globalThis.IDBObjectStore.prototype;
      const put = store.put;
      store.put = function (...args) {
        const op = put.apply(this, args);
        if (this.name === 'drafts') {
          store.put = put;
          op.addEventListener('success', () => this.transaction.abort());
        }
        return op;
      };
    });
    await addRedaction(page);
    const retry = button('Draft not saved. Retry');
    await expect(retry).toBeEnabled();
    return retry;
  }

  test('retry offers a new draft immediately if site data was cleared without a notification', async ({ page }) => {
    const retry = await abortRedactionSave(page);
    await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const request = globalThis.indexedDB.deleteDatabase('tiny-clips-drafts');
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error);
        })
    );
    await retry.click();
    const prompt = page.getByRole('dialog', { name: 'Save draft' });
    await expect(prompt).toHaveAccessibleDescription(/new draft/);
    await buttons(page)('Save').click();
    await saved(page);
    expect(await storage(page)).toEqual({ layers: [1], images: 1, previews: 1 });
  });

  test('an aborted autosave hides the older preview and warns before leaving until retry commits', async ({
    page,
    context,
  }) => {
    await context.addInitScript(() => {
      delete globalThis.BroadcastChannel;
    });
    const gallery = await context.newPage();
    const retry = await abortRedactionSave(page, gallery);
    const preview = previewImage(gallery);
    await expect(preview).toHaveCount(0);
    await expect(tile(gallery)).toHaveAccessibleName(/Preview unavailable/);
    expect(await storage(page)).toEqual({ layers: [0], images: 1, previews: 0 });
    await expectCloseWarning(page);
    await retry.click();
    await saved(page);
    await expectMaskedPreview(gallery);
    expect(await storage(page)).toEqual({ layers: [1], images: 1, previews: 1 });
  });

  test('a full local storage quota revokes the old preview and retry can publish the mask', async ({
    page,
    context,
  }) => {
    const button = buttons(page);
    await createDraft(page);
    const gallery = await context.newPage();
    await gallery.goto('/web/');
    const preview = previewImage(gallery);
    await expect(preview).toBeVisible();
    await page.evaluate(() => {
      const set = globalThis.Storage.prototype.setItem;
      globalThis.Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('tiny-clips-drafts:')) {
          globalThis.Storage.prototype.setItem = set;
          throw new DOMException('Full', 'QuotaExceededError');
        }
        return set.call(this, key, value);
      };
    });
    await addRedaction(page);
    const retry = button('Draft not saved. Retry');
    await expect(retry).toBeEnabled();
    await expect(preview).toHaveCount(0);
    await gallery.reload();
    await expect(tile(gallery)).toHaveAccessibleName(/Preview unavailable/);
    await retry.click();
    await saved(page);
    await expectMaskedPreview(gallery);
  });

  test('losing marker access after saving retracts stored and displayed previews until retry', async ({
    page,
    context,
  }) => {
    const button = buttons(page);
    await createDraft(page);
    const gallery = await context.newPage();
    await gallery.goto('/web/');
    const preview = previewImage(gallery);
    await expect(preview).toBeVisible();
    await page.evaluate(() => {
      const access = Object.getOwnPropertyDescriptor(window, 'localStorage');
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
      window.restoreAccess = () => Object.defineProperty(window, 'localStorage', access);
    });
    await addRedaction(page);
    await expect(preview).toHaveCount(0);
    const retry = button('Draft not saved. Retry');
    await expect(retry).toBeEnabled();
    expect(await storage(page)).toEqual({ layers: [0], images: 1, previews: 0 });
    await page.evaluate(() => {
      window.restoreAccess();
    });
    await gallery.reload();
    await expect(tile(gallery)).toHaveAccessibleName(/Preview unavailable/);
    await retry.click();
    await saved(page);
    await expectMaskedPreview(gallery);
  });

  test('warns about earlier pixels if the browser denies both ways of retracting a preview', async ({ page }) => {
    const button = buttons(page);
    await createDraft(page);
    await page.evaluate(() => {
      const deny = () => {
        throw new DOMException('Blocked', 'SecurityError');
      };
      globalThis.Storage.prototype.removeItem = globalThis.Storage.prototype.setItem = deny;
      globalThis.IDBObjectStore.prototype.delete = deny;
    });
    await addRedaction(page);
    await expect(page.locator('dialog[open]')).toHaveAccessibleDescription(/preview may still show details/);
    await button('OK').press('Enter');
    await expect(button('Draft not saved. Retry')).toBeEnabled();
    await expectCloseWarning(page);
  });

  test('Back waits for a conflicted draft to retract its preview and warn about unreachable galleries', async ({
    page,
    context,
  }) => {
    await context.addInitScript(() => {
      delete globalThis.BroadcastChannel;
    });
    const button = buttons(page);
    await createDraft(page, 'Note');
    const gallery = await context.newPage();
    await gallery.goto('/web/');
    await buttons(gallery)(/^More, Note,/).click();
    await buttons(gallery)('Rename').click();
    await gallery.getByRole('textbox').fill('Renamed');
    await buttons(gallery)('Save').click();
    await expect(previewImage(gallery)).toBeVisible();
    await page.bringToFront();
    await expect(button('Draft not saved. Retry')).toBeEnabled();
    await page.evaluate(() => {
      globalThis.Storage.prototype.removeItem = () => {
        throw new DOMException('Blocked', 'SecurityError');
      };
      const store = globalThis.IDBObjectStore.prototype;
      const remove = store.delete;
      store.delete = function (...keys) {
        if (this.name === 'previews') {
          store.delete = remove;
          const tx = this.transaction;
          const complete = tx.oncomplete;
          tx.oncomplete = (event) => {
            window.releaseRetraction = () => complete.call(tx, event);
          };
        }
        return remove.apply(this, keys);
      };
    });
    await addRedaction(page);
    await page.waitForFunction(() => window.releaseRetraction !== undefined);
    await button('Back').click();
    expect(await storage(page)).toEqual({ layers: [0], images: 1, previews: 0 });
    await expect(button('Discard')).toBeHidden();
    await page.evaluate(() => window.releaseRetraction());
    await expect(page.locator('dialog[open]')).toHaveAccessibleDescription(/preview may still show details/);
    await button('OK').press('Enter');
    await button('Discard').click();
    await expect(tile(page)).toHaveAccessibleName(/^Open draft: Renamed, .*Preview unavailable/);
  });

  test('renaming and deleting at quota still refresh another gallery without allocating storage', async ({
    page,
    context,
  }) => {
    const button = buttons(page);
    await createDraft(page, 'Note');
    await button('Back').click();
    const other = await context.newPage();
    await other.goto('/web/');
    await expect(tile(other)).toHaveAccessibleName(/^Open draft: Note,/);
    await page.evaluate(() => {
      const set = globalThis.Storage.prototype.setItem;
      globalThis.Storage.prototype.setItem = function (key, value) {
        const prior = this.getItem(key);
        if (prior === null || value.length > prior.length) throw new DOMException('Full', 'QuotaExceededError');
        return set.call(this, key, value);
      };
    });
    await button(/^More, Note,/).click();
    await button('Rename').click();
    await page.getByRole('textbox').fill('New name');
    await button('Save').click();
    await expect(tile(other)).toHaveAccessibleName(/^Open draft: New name,/);
    await expect(previewImage(other)).toBeVisible();
    // A draft with no preview markers can't free any local storage to announce deletion.
    await page.evaluate((keys) => keys.forEach((key) => window.localStorage.removeItem(key)), await markers(page));
    await expect(tile(other)).toHaveAccessibleName(/Preview unavailable/);
    await button(/^More, New name,/).click();
    await button('Delete').click();
    await button('Delete').click();
    await expect(tile(other)).toHaveCount(0);
    expect(await storage(page)).toEqual({ layers: [], images: 0, previews: 0 });
    expect(await markers(page)).toEqual([]);
  });

  test('a committed draft appears in an open gallery even when its preview cannot be published', async ({
    page,
    context,
  }) => {
    const gallery = await context.newPage();
    await gallery.goto('/web/');
    await expect(buttons(gallery)('Open image')).toBeVisible();
    await page.goto('/web/');
    await pickImage(page);
    await page.evaluate(() => {
      const set = globalThis.Storage.prototype.setItem;
      globalThis.Storage.prototype.setItem = function (key, value) {
        if (value === 'preview') throw new DOMException('Full', 'QuotaExceededError');
        return set.call(this, key, value);
      };
    });
    await buttons(page)('Save draft').click();
    await page.getByRole('textbox').fill('Note');
    await buttons(page)('Save').click();
    await expect(page.locator('dialog[open]')).toContainText('Preview unavailable');
    await buttons(page)('OK').click();
    await saved(page);
    await expect(tile(gallery)).toHaveAccessibleName(/^Open draft: Note, .*Preview unavailable/);
    await tile(gallery).click();
    await saved(gallery);
  });

  test('a redaction restored during a pending save never publishes the older preview', async ({ page }) => {
    const button = buttons(page);
    await page.goto('/web/');
    await pickImage(page);
    await addRedaction(page);
    await saveDraft(page);
    await page.evaluate(() => {
      const store = globalThis.IDBObjectStore.prototype;
      const put = store.put;
      store.put = function (...args) {
        const op = put.apply(this, args);
        if (this.name === 'previews') {
          store.put = put;
          op.addEventListener('success', () => {
            document.querySelector('[data-automation-id="Redo"]').click();
            // Read after this write transaction, before the next autosave gets a chance to clean up.
            const check = this.transaction.db.transaction('previews').objectStore('previews').count();
            check.onsuccess = () => (window.intermediatePreviews = check.result);
          });
        }
        return op;
      };
    });
    await button('Undo').click();
    await page.waitForFunction(() => window.intermediatePreviews !== undefined);
    expect(await page.evaluate(() => window.intermediatePreviews)).toBe(0);
    await saved(page);
    expect(await storage(page)).toEqual({ layers: [1], images: 1, previews: 1 });
  });

  test('a preview superseded at commit stays hidden even if the next write fails', async ({ page, context }) => {
    const button = buttons(page);
    await page.goto('/web/');
    await pickImage(page);
    await addRedaction(page);
    await saveDraft(page);
    await page.evaluate(() => {
      const store = globalThis.IDBObjectStore.prototype;
      const put = store.put;
      store.put = function (...args) {
        if (this.name === 'previews') {
          store.put = put;
          const tx = this.transaction;
          const complete = tx.oncomplete;
          tx.oncomplete = (event) => {
            // The old pixels are committed. Restore the mask and deny the next preview deletion.
            const remove = store.delete;
            store.delete = function (...keys) {
              if (this.name === 'previews') {
                store.delete = remove;
                throw new DOMException('Blocked', 'SecurityError');
              }
              return remove.apply(this, keys);
            };
            document.querySelector('[data-automation-id="Redo"]').click();
            complete.call(tx, event);
          };
        }
        return put.apply(this, args);
      };
    });
    await button('Undo').click();
    const retry = button('Draft not saved. Retry');
    await expect(retry).toBeEnabled();
    const gallery = await context.newPage();
    await gallery.goto('/web/');
    await expect(tile(gallery)).toHaveAccessibleName(/Preview unavailable/);
    await expect(previewImage(gallery)).toHaveCount(0);
    await retry.click();
    await saved(page);
  });

  test('a late preview cannot restore revoked pixels or leave another editor marked Saved', async ({
    page,
    context,
  }) => {
    const button = buttons(page);
    await createDraft(page);
    const writer = await context.newPage();
    await writer.goto('/web/');
    await tile(writer).click();
    await writer.evaluate(() => {
      const storage = globalThis.Storage.prototype;
      const set = storage.setItem;
      storage.setItem = function (key, value) {
        if (String(value).startsWith('preview')) {
          // Pause the last publication write after the document commits.
          storage.setItem = set;
          window.releasePreview = () => set.call(this, key, value);
        } else set.call(this, key, value);
      };
    });
    await page.evaluate(() => {
      const store = globalThis.IDBObjectStore.prototype;
      const get = store.get;
      store.get = function (...args) {
        const tx = this.transaction;
        if (this.name === 'drafts' && tx.mode === 'readonly') {
          store.get = get;
          const complete = tx.oncomplete;
          // Hold the first serial check across a second notification from the writer.
          tx.oncomplete = (event) => {
            window.releaseCheck = () => complete.call(tx, event);
          };
        }
        return get.apply(this, args);
      };
    });
    await buttons(writer)('Arrow').click();
    await buttons(writer)('Add').click();
    await page.waitForFunction(() => window.releaseCheck !== undefined);
    await saved(writer);
    await expect(button('Checking…')).toBeDisabled();
    await expectCloseWarning(page);
    await page.evaluate(() => window.releaseCheck());
    const retry = button('Draft not saved. Retry');
    await expect(retry).toBeEnabled();
    await button('Back').click();
    await button('Discard').click();
    await tile(page).click();
    await saved(page);
    await page.evaluate(() => {
      const store = globalThis.IDBObjectStore.prototype;
      const remove = store.delete;
      store.delete = function (...args) {
        if (this.name === 'previews') {
          store.delete = remove;
          throw new DOMException('Blocked', 'SecurityError');
        }
        return remove.apply(this, args);
      };
    });
    await addRedaction(page);
    await expect(retry).toBeEnabled();
    await writer.evaluate(() => window.releasePreview());
    await buttons(writer)('Back').click();
    await expect(tile(writer)).toHaveAccessibleName(/Preview unavailable/);
    await expect(previewImage(writer)).toHaveCount(0);
    await retry.click();
    await saved(page);
  });

  test('a redaction in an older editor revokes a competing preview even if its write wins', async ({ page }) => {
    const button = buttons(page);
    await createDraft(page);
    await button('Redact').click();
    const popup = page.waitForEvent('popup');
    await page.evaluate(() => window.open('/web/'));
    const writer = await popup;
    await tile(writer).click();
    await writer.evaluate(() => {
      const store = globalThis.IDBObjectStore.prototype;
      const put = store.put;
      store.put = function (...args) {
        if (this.name === 'previews') {
          store.put = put;
          // Add a mask in the older window while this transaction holds the write lock.
          window.opener.document.querySelector('[data-automation-id="Add"]').click();
        }
        return put.apply(this, args);
      };
    });
    await buttons(writer)('Arrow').click();
    await buttons(writer)('Add').click();
    await saved(writer);
    await expect(button('Draft not saved. Retry')).toBeEnabled();
    await writer.reload();
    await expect(tile(writer)).toHaveAccessibleName(/Preview unavailable/);
    await expect(previewImage(writer)).toHaveCount(0);
    await tile(writer).click();
    await expect(buttons(writer)('1 Arrow')).toBeVisible();
    await expect(button('1 Redact, selected')).toBeVisible();
  });

  test('another tab can delete a draft without stale edits bringing it back', async ({ page, context }) => {
    const button = buttons(page);
    const other = await context.newPage();
    await other.goto('/web/');
    await expect(buttons(other)('Open image')).toBeVisible();
    await createDraft(page, 'Original');
    await buttons(other)(/^More, Original,/).click();
    await buttons(other)('Delete').click();
    await expect(other.locator('dialog[open]')).toContainText('editable layers');
    await buttons(other)('Delete').click();
    await expect(tile(other)).toHaveCount(0);
    await page.bringToFront();
    await expect(button('Draft not saved. Retry')).toBeEnabled();
    await button('Back').click();
    await expect(button('Discard')).toBeVisible();
    await button('Cancel').click();
    await addRedaction(page);
    await button('Draft not saved. Retry').click();
    await expect(page.locator('dialog[open]')).toContainText('new draft');
    expect(await storage(page)).toEqual({ layers: [], images: 0, previews: 0 });
    expect(await markers(page)).toEqual([]);
    await page.getByRole('textbox').fill('Separate copy');
    await button('Save').click();
    await saved(page);
    await expect(tile(other)).toHaveAccessibleName(/^Open draft: Separate copy,/);
  });

  test('a replaced source has no preview and needs a fresh privacy review after reopening', async ({ page }) => {
    const button = buttons(page);
    await createDraft(page);
    await button('More').click();
    await pickImage(page, 'Replace image', 512);
    await button('Apply').click();
    await saved(page);
    await button('Export').click();
    await button('I reviewed the image').click();
    await expect(button('Download')).toBeVisible();
    await button('Cancel').click();
    await page.reload();
    await expect(tile(page)).toHaveAccessibleName(/Review required/);
    expect(await storage(page)).toEqual({ layers: [0], images: 1, previews: 0 });
    await tile(page).click();
    await button('Export').click();
    await expect(button('I reviewed the image')).toBeVisible();
    await expect(button('Download')).toBeHidden();
  });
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
