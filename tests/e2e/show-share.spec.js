const { test, expect } = require('./fixtures');
async function sharing(page, mode = 'success', clipboard = 'success') {
    await page.addInitScript(({ mode, clipboard }) => {
        window.shareCalls = []; window.copyCalls = [];
        Object.defineProperty(navigator, 'share', { configurable: true, value: mode === 'missing' ? undefined : async data => {
            window.shareCalls.push(data);
            if (mode === 'cancel') throw new DOMException('Canceled', 'AbortError');
            if (mode === 'fail') throw new Error('Private provider error');
            if (mode === 'pending') return new Promise(resolve => { window.finishShare = resolve; });
        } });
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => {
            window.copyCalls.push(text); if (clipboard === 'fail') throw new Error('Private clipboard error');
        } } });
    }, { mode, clipboard });
}
for (const path of ['/', '/qr/']) {
    test(`${path} shares only the canonical band link on an explicit gesture`, async ({ page }) => {
        await sharing(page);
        await page.goto(`${path}?token=private-preview#private`);
        expect(await page.evaluate(() => window.shareCalls)).toEqual([]);
        await page.locator('[data-share-band]').click();
        expect(await page.evaluate(() => window.shareCalls)).toEqual([{ title: 'Rad Dad | DFW Cover Band', text: 'Pop-punk, punk and alternative covers from Dallas–Fort Worth.', url: 'https://raddadband.com/' }]);
        expect(await page.evaluate(() => window.copyCalls)).toEqual([]);
        await expect(page.locator('[data-share-status]')).toHaveText('Sharing options closed.');
    });
    test(`${path} cancellation never copies or claims a post was delivered`, async ({ page }) => {
        await sharing(page, 'cancel'); await page.goto(path);
        await page.locator('[data-share-band]').click();
        await expect(page.locator('[data-share-status]')).toHaveText('Sharing canceled or unavailable.');
        expect(await page.evaluate(() => window.copyCalls)).toEqual([]);
        await expect(page.locator('[data-share-fallback]')).toBeVisible();
        await expect(page.locator('[data-copy-band]')).toBeVisible();
        await expect(page.locator('#band-share-url')).toHaveValue('https://raddadband.com/');
        await page.locator('[data-copy-band]').click();
        expect(await page.evaluate(() => window.copyCalls)).toEqual(['https://raddadband.com/']);
        await expect(page.locator('[data-share-status]')).toHaveText('Band website copied.');
    });
    test(`${path} unsupported sharing waits for a separate copy click`, async ({ page }) => {
        await sharing(page, 'missing'); await page.goto(path);
        await page.locator('[data-share-band]').click();
        expect(await page.evaluate(() => window.copyCalls)).toEqual([]);
        await expect(page.locator('[data-share-fallback]')).toBeVisible();
        await page.locator('[data-copy-band]').click();
        expect(await page.evaluate(() => window.copyCalls)).toEqual(['https://raddadband.com/']);
        await expect(page.locator('[data-share-status]')).toHaveText('Band website copied.');
    });
}
test('provider and clipboard failures leave a selectable link without exposing internal errors', async ({ page }) => {
    await sharing(page, 'fail', 'fail'); await page.goto('/');
    await page.locator('[data-share-band]').click();
    const copy = page.locator('[data-copy-band]');
    await copy.focus();
    await page.keyboard.press('Enter');
    const url = page.locator('#band-share-url');
    await expect(url).toHaveValue('https://raddadband.com/');
    await expect(url).toBeFocused();
    expect(await url.evaluate(input => [input.selectionStart, input.selectionEnd]))
        .toEqual([0, 'https://raddadband.com/'.length]);
    await expect(page.locator('[data-share-status]')).toHaveText('Copy the selected website address manually.');
    await expect(page.locator('.band-share')).not.toContainText('Private');
});
test('leaving a page retires a pending share completion', async ({ page }) => {
    await sharing(page, 'pending'); await page.goto('/');
    await page.locator('[data-share-band]').click();
    await expect(page.locator('[data-share-band]')).toBeDisabled();
    await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); window.finishShare(); });
    await expect(page.locator('[data-share-status]')).toBeEmpty();
    await expect(page.locator('[data-share-band]')).toBeEnabled();
});

test('a late clipboard refusal preserves focus after the visitor moves on', async ({ page }) => {
    await sharing(page, 'missing');
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
            writeText: () => new Promise((_resolve, reject) => { window.refuseCopy = reject; })
        } });
    });
    await page.goto('/qr/');
    const share = page.locator('[data-share-band]');
    const copy = page.locator('[data-copy-band]');
    await share.click();
    await copy.focus();
    await page.keyboard.press('Enter');
    await expect(copy).toBeDisabled();
    const topLink = page.getByRole('link', { name: /^Back to top/ });
    await topLink.focus();
    await page.evaluate(() => window.refuseCopy(new Error('Clipboard denied')));
    await expect(page.locator('[data-share-status]')).toHaveText('Select the website address and copy it manually.');
    await expect(topLink).toBeFocused();
    await expect(copy).toBeEnabled();
});
