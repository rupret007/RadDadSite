const { test, expect } = require('./fixtures');

const AMAZON = 'https://music.amazon.com/tracks/B0FHPB9FN7';
const CREDIT = 'Taylor Swift cover · Recorded by Jeff Story';

// Apple Music is hidden until a US link for this exact recording exists (the US track page returns 404).
for (const path of ['/', '/qr/']) {
    test(path + ' recording card keeps its title, credit and the Amazon Music link, with no Apple Music controls', async ({ page }) => {
        const appleRequests = [];
        page.on('request', request => { if (/music\.apple\.com/.test(request.url())) appleRequests.push(request.url()); });
        for (const width of [320, 390, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            await page.goto(path);
            const card = page.locator('.song-desk');
            await card.scrollIntoViewIfNeeded();
            await expect(page.getByRole('heading', { name: 'The Story Of Us', exact: true })).toHaveCount(1);
            await expect(card.locator('.song-desk__credit')).toHaveText(CREDIT);
            const links = card.getByRole('link');
            await expect(links).toHaveCount(1);
            await expect(links.first()).toHaveAttribute('href', AMAZON);
            await expect(links.first()).toHaveAttribute('rel', 'noopener noreferrer');
            expect((await links.first().boundingBox()).height).toBeGreaterThanOrEqual(44);
            await expect(card.getByRole('link', { name: /Apple Music/ })).toHaveCount(0);
            await expect(card.getByRole('button', { name: /Apple Music/ })).toHaveCount(0);
            await expect(card.locator('iframe, template')).toHaveCount(0);
            expect(await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth) <= innerWidth + 1)).toBe(true);
        }
        expect(appleRequests).toEqual([]);
    });
}

test.describe('recording card without JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    for (const path of ['/', '/qr/']) {
        test(path + ' still offers the Amazon Music link', async ({ page }) => {
            await page.goto(path);
            await expect(page.locator('.song-desk a[href="' + AMAZON + '"]')).toBeVisible();
            await expect(page.locator('.song-desk a[href*="music.apple.com"]')).toHaveCount(0);
        });
    }
});
