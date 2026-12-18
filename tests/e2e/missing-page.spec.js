const { test, expect } = require('./fixtures');

test.use({ javaScriptEnabled: false });

test('outdated links offer direct Rad Dad destinations without forwarding private input', async ({ page }) => {
    for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        const response = await page.goto('/old/room/' + width + '/expired?invite=private-test#secret');
        expect(response.status()).toBe(404);
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        await expect(page.locator('meta[name=referrer]')).toHaveAttribute('content', 'no-referrer');
        const links = page.locator('main a');
        expect(await links.evaluateAll(items => items.map(a => a.href))).toEqual(
            ['#watch', '#shows', '#hang-out', 'play/', ''].map(path => 'https://raddadband.com/' + path)
        );
        for (const link of await links.all()) {
            const box = await link.boundingBox();
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
        }
        await page.keyboard.press('Tab');
        await expect(links.first()).toBeFocused();
    }
});
