const { test, expect } = require('./fixtures');

// Fan on a phone (390x844): every link inside a show card must be a tap target
// of at least 24x24 CSS px (WCAG 2.2 target size, minimum).
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('show card links are at least 24x24 px on a phone', async ({ page }) => {
    await page.goto('/');
    const links = page.locator('.show-card__body a');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i += 1) {
        const link = links.nth(i);
        if (!(await link.isVisible())) continue;
        const box = await link.boundingBox();
        const label = (await link.innerText()).trim();
        expect(box, `${label} has a box`).not.toBeNull();
        expect(box.height, `${label} height`).toBeGreaterThanOrEqual(24);
        expect(box.width, `${label} width`).toBeGreaterThanOrEqual(24);
    }
});

// Fan on a phone (390x844): every link on the chess credits page must be a
// tap target of at least 24x24 CSS px (WCAG 2.2 target size, minimum).
test('chess credits links are at least 24x24 px on a phone', async ({ page }) => {
    await page.goto('/play/assets/chess/credits.html');
    const links = page.locator('main a');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i += 1) {
        const link = links.nth(i);
        if (!(await link.isVisible())) continue;
        const box = await link.boundingBox();
        const label = (await link.innerText()).trim();
        expect(box, `${label} has a box`).not.toBeNull();
        expect(box.height, `${label} height`).toBeGreaterThanOrEqual(24);
        expect(box.width, `${label} width`).toBeGreaterThanOrEqual(24);
    }
});

// Fan on a phone (390x844): the chess credits page must fit the viewport so
// the reader never scrolls sideways to finish a line such as a commit hash.
test('the chess credits page does not scroll sideways on a phone', async ({ page }) => {
    await page.goto('/play/assets/chess/credits.html');
    const widths = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        page: document.documentElement.scrollWidth
    }));
    expect(widths.page, `page ${widths.page}px wide in a ${widths.viewport}px viewport`).toBeLessThanOrEqual(widths.viewport);
});

// Fan on a phone (390x844): the status on every show card ("Past show",
// "Tonight", ...) must be at least 12 px so it can be read without zooming.
test('the show card status is at least 12 px on a phone', async ({ page }) => {
    await page.goto('/');
    const statuses = page.locator('.show-card .show-status');
    const count = await statuses.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i += 1) {
        const status = statuses.nth(i);
        if (!(await status.isVisible())) continue;
        const size = await status.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        expect(size, `${(await status.innerText()).trim()} is ${size}px`).toBeGreaterThanOrEqual(12);
    }
});

// Fan on a phone (390x844): the links that play the band's cover ("Amazon
// Music", ...) are the fan's way to listen and must be at least 12 px so they
// can be read without zooming.
test('the listen links are at least 12 px on a phone', async ({ page }) => {
    await page.goto('/');
    const links = page.locator('.song-desk__actions a');
    const count = await links.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i += 1) {
        const link = links.nth(i);
        if (!(await link.isVisible())) continue;
        const size = await link.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        expect(size, `${(await link.innerText()).trim().replace(/\s+/g, ' ')} is ${size}px`).toBeGreaterThanOrEqual(12);
    }
});

// Booker on a desktop (1366x800): the band name in the header is followed by
// a one-line description ("DFW cover band"). It must be at least 12 px so it
// can be read without zooming.
test.describe('desktop header', () => {
    test.use({ viewport: { width: 1366, height: 800 }, isMobile: false, hasTouch: false });

    test('the header brand line is at least 12 px', async ({ page }) => {
        await page.goto('/');
        const small = page.locator('.site-header .brand__text small');
        await expect(small).toBeVisible();
        const size = await small.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        expect(size, `"${(await small.innerText()).trim()}" is ${size}px`).toBeGreaterThanOrEqual(12);
    });
});
