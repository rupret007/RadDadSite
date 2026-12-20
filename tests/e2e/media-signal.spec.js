const { test, expect } = require('./fixtures');

for (const width of [390, 1366]) {
    test('media recovery after signal loss at ' + width, async ({ page, context }) => {
        await page.setViewportSize({ width, height: 844 });
        let attempts = 0;
        await page.route('**/www.youtube-nocookie.com/embed/**', route => {
            attempts++;
            return route.fulfill({ contentType: 'text/html', body: '<title>Fixture</title>' });
        });
        await page.goto('/qr/');
        await page.locator('.video-grid [data-inline-video]').first().click();
        const retry = page.locator('[data-video-retry]');
        const status = page.locator('[data-video-status]');
        await expect(retry).toBeEnabled();
        await retry.focus();
        await context.setOffline(true);
        await expect(status).toContainText('offline');
        await expect(retry).toBeEnabled();
        await context.setOffline(false);
        await expect(status).not.toContainText('offline');
        await expect(retry).toBeFocused();
        expect(attempts).toBe(1);
        await retry.press('Enter');
        await expect.poll(() => attempts).toBe(2);
        await page.locator('[data-video-close]').click();
        await expect(status).toHaveText('');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
}
