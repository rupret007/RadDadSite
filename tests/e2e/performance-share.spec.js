const { test, expect } = require('./fixtures');

test('QR sharing uses only public song links and does not start a player', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
        window.outgoing = [];
        Object.defineProperty(navigator, 'share', { value: async data => {
            window.outgoing.push(data);
            throw new DOMException('Dismissed', 'AbortError');
        } });
    });
    await page.goto('/qr/?source=fictional#private');
    const ids = ['our-song', 'tomorrows-another-day', 'all-the-small-things', 'she', 'the-middle', 'linoleum'];
    for (const id of ids) {
        const slot = page.locator('[data-song-link="' + id + '"]');
        const button = slot.getByRole('button', { name: /^Share / });
        await button.click();
        expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await expect(button).not.toHaveAttribute('aria-disabled', 'true');
        await expect(slot.locator('input')).toBeHidden();
        await expect(slot.locator('[aria-live]')).toHaveText(['', '']);
    }
    expect(await page.evaluate(() => window.outgoing.map(data => data.url)))
        .toEqual(ids.map(id => 'https://raddadband.com/#' + id));
    await expect(page.locator('iframe[src*="youtube"], dialog[open]')).toHaveCount(0);
});

test('QR clipboard denial exposes a selected public address at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'share', { value: undefined });
        Object.defineProperty(navigator, 'clipboard', { value: {
            writeText: async () => { throw new Error('Denied'); }
        } });
    });
    await page.goto('/qr/?ignore=1');
    const slot = page.locator('[data-song-link="our-song"]');
    await slot.getByRole('button', { name: /^Copy link to / }).press('Enter');
    const field = slot.getByRole('textbox');
    await expect(field).toBeFocused();
    expect(await field.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)))
        .toBe('https://raddadband.com/#our-song');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('QR player follows the active clip and preserves a direct fallback', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'share', { value: undefined });
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async url => { window.sharedClip = url; } } });
    });
    await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ contentType: 'text/html', body: 'Player' }));
    await page.goto('/qr/');
    for (const id of ['she', 'the-middle']) {
        await page.locator('#' + id).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: 'Copy link to this live performance' }).click();
        expect(await page.evaluate(() => window.sharedClip)).toBe('https://raddadband.com/#' + id);
        await expect(dialog.locator('[data-video-youtube]')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#' + id)).toBeFocused();
    }
});

for (const width of [390, 1366]) {
    test('unsupported native sharing offers the public address at ' + width, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.addInitScript(() => {
            window.actions = [];
            Object.defineProperty(navigator, 'canShare', { value: data => {
                window.actions.push(data.url);
                return false;
            } });
            Object.defineProperty(navigator, 'share', { value: async () => {
                window.actions.push('share');
                throw new DOMException('No targets', 'AbortError');
            } });
            Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => window.actions.push('copy') } });
        });
        await page.goto('/qr/?private=example#hidden');
        const slot = page.locator('[data-song-link="our-song"]');
        const share = slot.getByRole('button', { name: /^Share / });
        await share.press('Enter');
        const address = slot.getByRole('textbox');
        const url = 'https://raddadband.com/#our-song';
        expect(await page.evaluate(() => window.actions)).toEqual([url]);
        await expect(address).toHaveValue(url);
        await expect(address).toBeFocused();
        await expect(address).toHaveAccessibleName(/^Link to /);
        expect(await address.evaluate(el => el.readOnly && el.selectionEnd - el.selectionStart === el.value.length)).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
}

test('pending copy announces progress and respects focus changes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'share', { value: undefined });
        Object.defineProperty(navigator, 'clipboard', { value: {
            writeText: () => new Promise((_, reject) => { window.deny = () => reject(new Error('denied')); })
        } });
    });
    await page.goto('/qr/');
    const slot = page.locator('[data-song-link="our-song"]');
    await slot.getByRole('button', { name: /^Copy link/ }).press('Enter');
    await expect(slot.locator('[aria-live]').first()).toHaveText('Copying link…', { timeout: 2500 });
    const save = slot.locator('.save-song');
    await save.focus();
    await page.evaluate(() => window.deny());
    await expect(slot.getByRole('textbox')).toBeVisible();
    await expect(save).toBeFocused();
});
