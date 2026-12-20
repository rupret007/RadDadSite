const { test, expect } = require('./fixtures');

for (const width of [390, 1366]) {
    test('live clip offers a manual retry after reconnect without replay at ' + width, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        let opens = 0;
        await page.route('https://www.youtube-nocookie.com/**', route => {
            opens++;
            return route.fulfill({ contentType: 'text/html', body: '<title>Offline simulation</title>' });
        });
        await page.goto('/');
        const connection = online => page.evaluate(value => {
            Object.defineProperty(navigator, 'onLine', { configurable: true, value });
            window.dispatchEvent(new Event(value ? 'online' : 'offline'));
        }, online);
        await connection(false);
        await page.locator('.hero-performance').click();
        const status = page.locator('[data-video-status]');
        const retry = page.getByRole('button', { name: 'Try again', exact: true });
        await expect(retry).toBeEnabled();
        await expect(status).toContainText('offline');
        await connection(true);
        await expect(status).toContainText('Connection may be back');
        expect(opens).toBe(1);
        expect((await retry.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await retry.press('Enter');
        await expect(status).toContainText('Use the player controls');
        expect(opens).toBe(2);
        await connection(false);
        await page.keyboard.press('Escape');
        await connection(true);
        await expect(status).toHaveText('');
        await expect(page.locator('.hero-performance')).toBeFocused();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
}
