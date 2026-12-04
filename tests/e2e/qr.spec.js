const { test, expect } = require('./fixtures');
for (const alias of ['/tap/', '/tap/index.html', '/nfc/', '/nfc/index.html']) {
    test(`${alias} keeps printed and legacy links working with query and fragment`, async ({ page }) => {
        await page.goto(`${alias}?utm_source=sticker#song`);
        await expect(page).toHaveURL(/\/qr\/\?utm_source=sticker#song$/);
        await expect(page.locator('#song')).toContainText('Taylor Swift cover');
    });
}
test('aliases retain no-JavaScript redirects and canonical QR metadata', async ({ page }) => {
    for (const path of ['/tap/index.html', '/nfc/index.html']) {
        const html = await (await page.request.get(path)).text();
        expect(html).toContain('content="0; url=../qr/"');
        expect(html).toContain('href="https://raddadband.com/qr/"');
        expect(html).toContain('href="../qr/"');
    }
});
test('relative QR redirects work beneath a project-site prefix', async ({ page }) => {
    const html = await (await page.request.get('/tap/index.html')).text();
    await page.route('**/project/tap/**', route => route.fulfill({ contentType: 'text/html', body: html }));
    await page.route('**/project/qr/**', route => route.fulfill({ contentType: 'text/html', body: '<title>QR destination</title>' }));
    await page.goto('/project/tap/?source=printed#song');
    await expect(page).toHaveURL(/\/project\/qr\/\?source=printed#song$/);
});
test('QR is a cover-first landing page with accurate metadata, streaming links and live videos', async ({ page }) => {
    await page.goto('/qr/');
    await expect(page).toHaveTitle('Rad Dad | Listen to the Covers & Watch Live');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('#song')).toContainText('Taylor Swift cover');
    await expect(page.locator('#song')).toContainText('Jeff Story');
    await expect(page.locator('.video-grid a')).toHaveCount(5);
    await expect(page.locator('.header-socials a')).toHaveCount(3);
    await expect(page.locator('body')).not.toContainText(/no upcoming|no shows|no dates posted/i);
    await expect(page.locator('#qr-shows-title')).not.toContainText(/catch|come to the next|next one|next show/i);
    const choices = page.getByRole('region', { name: 'Games & Hang Out' });
    await expect(choices).toContainText('nine free Arcade games');
    await expect(choices.getByRole('heading')).toHaveCSS('-webkit-text-fill-color', 'rgb(244, 240, 230)');
    expect(await choices.evaluate(section => Boolean(
        section.compareDocumentPosition(document.querySelector('#wildflower')) & Node.DOCUMENT_POSITION_FOLLOWING
    ))).toBe(true);
    await expect(choices.getByRole('link', { name: 'Play solo' })).toHaveAttribute('href', '../play/#hub-games');
    await expect(choices.getByRole('link', { name: 'Join Hang Out' })).toHaveAttribute('href', 'https://stalemate-hangout-demo.jeffstory007.workers.dev/?via=rad-dad');
    await expect(page.locator('#next-show a[href="../play/#hub-games"]')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('September 19');
    await expect(page.locator('body')).not.toContainText('our song');
    await expect(page.locator('a[href*="show-night"], a[download]')).toHaveCount(0);
});
for (const width of [320, 390, 800, 1440]) {
    test(`QR remains overflow-free and reachable at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/qr/');
        for (const section of ['#song', '#wildflower', '#next-show', '#follow']) {
            await page.locator(section).scrollIntoViewIfNeeded();
            expect(await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth) <= innerWidth + 1)).toBe(true);
        }
        for (const a of await page.locator('.header-socials a').all()) {
            const rect = await a.boundingBox();
            expect(rect.width).toBeGreaterThanOrEqual(44);
            expect(rect.height).toBeGreaterThanOrEqual(44);
            expect(rect.x).toBeGreaterThanOrEqual(0);
            expect(rect.x + rect.width).toBeLessThanOrEqual(width);
        }
    });
}
test.describe('QR without JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('streaming and video destinations stay usable with no false playback controls', async ({ page }) => {
        await page.goto('/qr/');
        await expect(page.locator('#song a[href^="https://music.apple.com"]')).toBeVisible();
        await expect(page.locator('#song a[href^="https://music.amazon.com"]')).toBeVisible();
        await expect(page.locator('[data-video-frame]')).not.toHaveAttribute('src');
        await expect(page.locator('[data-load-preview]')).toBeHidden();
        await expect(page.locator('#next-show')).not.toContainText('September');
    });
});

test('QR skip and section links move keyboard focus to their destinations', async ({ page }) => {
    await page.goto('/qr/');
    for (const [name, selector] of [
        ['Skip to main content', '#main-content'],
        ['Listen', '#song'],
        ['Watch', '#wildflower'],
        ['Games & Hang Out', '#next-show']
    ]) {
        await page.getByRole('link', { name, exact: true }).focus();
        await page.keyboard.press('Enter');
        await expect(page.locator(selector)).toBeFocused();
        expect(new URL(page.url()).hash).toBe(selector);
    }
});

test('the printed QR landing keeps a compact logo when styles fail', async ({ page }) => {
    await page.route(url => url.pathname.endsWith('.css'), route => route.abort('blockedbyclient'));
    await page.goto('/qr/');
    const logo = page.locator('#logo');
    await expect(logo).toBeVisible();
    await expect(logo).toHaveJSProperty('width', 56);
    await expect(logo).toHaveJSProperty('height', 56);
    await expect(page.getByRole('link', { name: 'Play solo', exact: true })).toBeVisible();
});

test('legacy printed show link leads to the Rad Dad show history', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tap/?utm_source=printed#join-show');
    await expect(page).toHaveURL(/\/qr\/\?utm_source=printed#join-show$/);
    const pastShows = page.getByRole('link', { name: 'Past shows', exact: true });
    await expect(pastShows).toHaveAttribute('id', 'join-show');
    await expect(pastShows).toBeInViewport({ ratio: 1 });
    await pastShows.click();
    await expect(page).toHaveURL(/\/#join-show$/);
    await expect(page.getByRole('heading', { name: /Past shows/ })).toBeVisible();
});

test('on a compact phone Listen to the cover brings the music controls into view', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('https://fonts.googleapis.com/**', route => route.abort());
    await page.goto('/tap/?source=printed');
    await expect(page).toHaveURL(/\/qr\/\?source=printed$/);
    const listen = page.getByRole('link', { name: 'Listen to the cover', exact: true });
    await expect(listen).toBeInViewport({ ratio: 1 });
    await listen.click();
    await expect(page).toHaveURL(/#song$/);
    const song = page.getByRole('region', { name: 'The Story Of Us' });
    await expect(song).toBeFocused();
    const preview = song.getByRole('button', { name: 'Load Apple Music preview' });
    await expect(preview).toBeInViewport({ ratio: 1 });
    await expect(song.getByRole('link', { name: /Apple Music/ })).toBeInViewport({ ratio: 1 });
    const headerBottom = await page.locator('.site-header').evaluate(header => header.getBoundingClientRect().bottom);
    expect((await preview.boundingBox()).y).toBeGreaterThanOrEqual(headerBottom);
});
