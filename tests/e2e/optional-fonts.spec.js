const { test, expect } = require('./fixtures');

const fontUrl = /^https:\/\/fonts\.googleapis\.com\/css2\?/;
const css = ':root { --font-fixture-ready: yes; }';
const fontApplied = page => page.locator('html').evaluate(root =>
    getComputedStyle(root).getPropertyValue('--font-fixture-ready').trim());
const fontLink = page => page.locator('link[href^="https://fonts.googleapis.com/css2?"]');

test.use({ hasTouch: true, isMobile: true, showTime: null });

for (const [route, label, fragment] of [
    ['/', 'Videos', '#watch'],
    ['/qr/', 'Listen to the cover', '#song']
]) for (const [width, height] of [[320, 568], [390, 844]]) {
    test(route + ' paints and takes a tap with font CSS pending at ' + width, async ({ page }) => {
        await page.setViewportSize({ width, height });
        let signalRequest;
        let release;
        const requested = new Promise(resolve => { signalRequest = resolve; });
        const held = new Promise(resolve => { release = resolve; });
        await page.route(fontUrl, async interception => {
            signalRequest();
            await held;
            await interception.fulfill({ contentType: 'text/css', body: css });
        });

        try {
            await page.goto(route, { waitUntil: 'commit' });
            await requested;
            await expect.poll(() => page.evaluate(() =>
                performance.getEntriesByName('first-contentful-paint').length)).toBe(1);
            await expect.poll(() => fontApplied(page)).toBe('');
            const action = page.getByRole('link', { name: label, exact: true });
            await expect(action).toBeInViewport({ ratio: 1 });
            await action.tap({ timeout: 5000 });
            await expect(page).toHaveURL(new RegExp(fragment + '$'));
        } finally {
            release();
        }

        await expect(fontLink(page)).toHaveAttribute('media', 'all');
        await expect.poll(() => fontApplied(page)).toBe('yes');
    });
}

test('the shared initializer also adopts font CSS that loaded earlier', async ({ page }) => {
    await page.route(fontUrl, route => route.fulfill({ contentType: 'text/css', body: css }));
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route(/\/script\.js\?/, async route => {
        await held;
        await route.continue();
    });
    try {
        await page.goto('/', { waitUntil: 'commit' });
        await expect.poll(() => fontLink(page).evaluate(link => Boolean(link.sheet))).toBe(true);
        await expect.poll(() => fontApplied(page)).toBe('');
    } finally {
        release();
    }
    await expect.poll(() => fontApplied(page)).toBe('yes');
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('QR uses fallback type and the song link still works', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await page.route(fontUrl, route => route.fulfill({ contentType: 'text/css', body: css }));
        await page.goto('/qr/');
        await expect(fontLink(page)).toHaveAttribute('media', 'print');
        await expect.poll(() => fontApplied(page)).toBe('');
        await page.getByRole('link', { name: 'Listen to the cover' }).tap();
        await expect(page).toHaveURL(/#song$/);
    });
});
