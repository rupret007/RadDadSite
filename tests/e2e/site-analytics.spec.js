const { test, expect } = require('./fixtures');

const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const script = readFileSync(require.resolve('../../site-analytics.js'));
const versionedSrc = 'site-analytics.js?v=' + createHash('sha256').update(script).digest('hex').slice(0, 16);

const countedPages = [
    ['/', '/'],
    ['/qr/', '/qr/'],
    ['/play/', '/play/'],
    ['/play/turdtris.html', '/play/turdtris.html']
];

for (const [path, pagePath] of countedPages) {
    test(`${path} serves one Rad Dad collector and does not count the test origin`, async ({ page }) => {
        const counts = [];
        page.on('request', request => {
            if (request.url().includes('goatcounter.com')) counts.push(request.url());
        });
        await page.goto(path);
        const collector = page.locator('script[data-rad-dad-analytics]');
        await expect(collector).toHaveCount(1);
        await expect(collector).toHaveAttribute('src', path === '/' ? versionedSrc : '../' + versionedSrc);
        await expect(collector).toHaveAttribute('data-rad-dad-analytics', 'https://raddad.goatcounter.com/count');
        await expect(collector).toHaveAttribute('data-page', pagePath);
        if (path.startsWith('/play/')) {
            const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
            expect(policy).toContain("connect-src 'self' https://raddad.goatcounter.com;");
        }
        await expect(page.locator('html')).not.toHaveAttribute('data-rad-dad-counting');
        expect(counts).toEqual([]);
    });
}

test('the legacy hub, chess credits, and Songbook shortcut keep a single raw collector boundary', async ({ page }) => {
    for (const path of ['/play/hub.html', '/play/assets/chess/credits.html']) {
        const response = await page.request.get(path);
        expect(response.ok()).toBe(true);
        const html = await response.text();
        expect(html, path).not.toContain('goatcounter');
        expect(html, path).not.toContain('data-rad-dad-analytics');
    }
    const songbook = await (await page.request.get('/songbook/')).text();
    expect(songbook.match(/data-rad-dad-analytics="https:\/\/raddad\.goatcounter\.com\/count"/g)).toHaveLength(1);
    expect(songbook).not.toMatch(/src\s*=\s*["'][^"']*site-analytics\.js/i);
});
