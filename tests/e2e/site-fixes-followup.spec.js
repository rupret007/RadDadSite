const { test, expect } = require('./fixtures');

const arcadePages = ['/play/', '/play/chess.html', '/play/hub.html', '/play/assets/chess/credits.html'];

for (const path of arcadePages) {
    test(path + ' allows only the versioned Cloudflare beacon path in script-src', async ({ page }) => {
        await page.goto(path);
        const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
        const scriptSrc = policy.split(';').map(part => part.trim()).find(part => part.startsWith('script-src '));
        expect(scriptSrc.split(/\s+/)).toEqual(['script-src', "'self'", "'unsafe-inline'", 'https://static.cloudflareinsights.com/beacon.min.js/']);
    });
}

test('the chess credits back link is at least 44px tall', async ({ page }) => {
    for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/play/assets/chess/credits.html');
        const back = page.getByRole('link', { name: /Back to chess/ });
        await expect(back).toBeVisible();
        expect((await back.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
});
