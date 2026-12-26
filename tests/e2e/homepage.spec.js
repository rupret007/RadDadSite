const { release } = require('../../scripts/medley.cjs');
const { brandName } = require('../helpers/brand-name');
const { test, expect } = require('./fixtures');

test('homepage leads with a cover band, live videos and booking rather than an expired event', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Rad Dad | DFW Pop-Punk Cover Band');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('#band-title')).toContainText('Rad Dad');
    await expect(page.locator('#home')).toContainText('Cover band');
    await expect(page.locator('#home a[href="#watch"]')).toBeVisible();
    await expect(page.locator('#home').getByRole('link', { name: 'Watch live covers' })).toHaveAttribute('href', '#watch');
    const footer = page.getByRole('navigation', { name: 'Footer navigation' });
    await expect(footer.getByRole('link', { name: 'Play solo', exact: true })).toHaveAttribute('href', 'play/#hub-games');
    await expect(footer.getByRole('link', { name: 'Music & videos', exact: true })).toHaveAttribute('href', 'qr/');
    await expect(page.locator('#home a[href="#contact"]')).toBeVisible();
    const ids = await page.locator('main > section').evaluateAll(nodes => nodes.map(n => n.id));
    expect(ids).toEqual(['home', ...(release.watchUrl ? ['christmas'] : []), 'watch', 'hang-out', 'arcade', 'covers', 'band', '', 'shows', 'contact', 'press-kit']);
    const metadata = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    expect(metadata['@type']).toBe('MusicGroup');
    expect(metadata.name).toBe('Rad Dad');
    expect(metadata).not.toHaveProperty('startDate');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://raddadband.com/RadDad_Logo.jpg');
    await expect(page.locator('[data-show-primary-action], [data-show-share], a[download]')).toHaveCount(0);
});

test('all fourteen covered artists remain visible and the band has its own identity section', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.artist-wall > li')).toHaveCount(14);
    await expect(page.locator('.artist-wall a')).toHaveCount(0);
    for (const artist of ['Green Day', 'blink-182', 'Jimmy Eat World', 'Nirvana', 'Taylor Swift']) {
        await expect(page.locator('#covers')).toContainText(artist);
    }
    await expect(page.locator('.band-members dt')).toHaveText(['Jeff','Travis','Lucky','Che']);
    await expect(page.locator('#band')).toContainText('cover band');
});

test('the Taylor Swift cover has an accurate credit and only the working Amazon Music link', async ({ page }) => {
    const requested = [];
    page.on('request', request => { if (request.url().includes('music.apple.com')) requested.push(request.url()); });
    await page.goto('/');
    const song = page.locator('#our-song');
    await song.scrollIntoViewIfNeeded();
    await expect(song).toContainText('Taylor Swift cover');
    await expect(song).toContainText('Jeff Story');
    await expect(song.locator('iframe')).toHaveCount(0);
    await expect(song.getByRole('button', { name: /Apple Music/ })).toHaveCount(0);
    await expect(song.getByRole('link', { name: /Apple Music/ })).toHaveCount(0);
    await expect(song.getByRole('link', { name: /Amazon Music/ })).toHaveAttribute('href', 'https://music.amazon.com/tracks/B0FHPB9FN7');
    expect(requested).toEqual([]);
});

test('booking is an honest direct inquiry with the existing email and phone', async ({ page }) => {
    await page.goto('/');
    await page.locator('#home a[href="#contact"]').click();
    const booking = page.getByRole('group', { name: 'Show booking' });
    await expect(booking.getByRole('link', { name: 'Email about a show' })).toHaveAttribute('href', /^mailto:rad\.dad\.band@gmail\.com\?subject=Rad%20Dad%20booking/);
    await expect(booking.getByRole('link', { name: /Call/ })).toHaveAttribute('href', 'tel:+12146970584');
    await expect(page.locator('#contact')).toContainText('does not confirm a booking');
    await expect(page.locator('form')).toHaveCount(0);
    await expect(page.locator('#contact .social-nav a')).toHaveCount(3);
});

test('hero lede keeps a space after alternative on a 390x844 phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const lede = page.locator('.band-hero__lede');
    await expect(lede).not.toContainText('alternative.The');
    await expect(lede).toContainText('Pop-punk hooks. Punk anthems. ’90s alternative. The songs you know, played loud.');
});

test('homepage activity and Hang Out shortcuts remain usable at twice the text size', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // Apply the preference before layout. Some WebKit builds kept a computed
    // 16px root even after accepting an inline 200% declaration.
    await page.route(url => url.pathname === '/styles.css', async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()) + '\nhtml { font-size: 200% !important; }' });
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveCSS('font-size', '32px');
    await expect(page.locator('.site-header')).toHaveCSS('position', 'static');
    await expect(page.locator('html')).toHaveCSS('scroll-padding-top', '0px');
    const brand = page.getByRole('link', { name: brandName, exact: true });
    await expect(brand).toBeVisible();
    const clearance = await brand.evaluate(element => {
        const icons = document.querySelector('.header-socials').getBoundingClientRect();
        const content = document.createRange();
        content.selectNodeContents(element);
        return icons.left - Math.max(element.getBoundingClientRect().right, content.getBoundingClientRect().right);
    });
    expect(clearance).toBeGreaterThanOrEqual(5);
    await expect.poll(() => page.evaluate(() => Math.max(
        document.body.scrollWidth, document.documentElement.scrollWidth
    ))).toBeLessThanOrEqual(321);

    const spotlight = page.getByRole('region', { name: 'Hang Out & Arcade' });
    const nav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
    const hangOut = page.getByRole('region', { name: 'Hang Out', exact: true });

    for (const link of [
        spotlight.getByRole('link', { name: 'Multiplayer', exact: true }),
        spotlight.getByRole('link', { name: 'Play solo', exact: true }),
        spotlight.getByRole('link', { name: 'Join Hang Out', exact: true }),
        nav.getByRole('link', { name: 'Hang Out', exact: true }),
        hangOut.getByRole('link', { name: 'Open Hang Out', exact: true }),
        hangOut.getByRole('link', { name: 'Play online', exact: true }),
        hangOut.getByRole('link', { name: 'Play solo', exact: true }),
        hangOut.getByRole('link', { name: 'House rules & reporting', exact: true })
    ]) {
        await link.evaluate(element => element.scrollIntoView({ block: 'center' }));
        await expect(link).toBeInViewport({ ratio: 1 });
        const usable = await link.evaluate(element => {
            const bounds = element.getBoundingClientRect();
            const label = document.createRange();
            label.selectNodeContents(element);
            const hit = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
            return bounds.width >= 44 && bounds.height >= 44 && element.contains(hit)
                && [...label.getClientRects()].every(line => line.left >= bounds.left - 1 && line.right <= bounds.right + 1);
        });
        expect(usable, await link.textContent()).toBe(true);
    }

    await nav.getByRole('link', { name: 'Hang Out', exact: true }).press('Enter');
    await expect(hangOut).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(hangOut.getByRole('link', { name: 'Open Hang Out', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(hangOut.getByRole('link', { name: 'Play online', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(hangOut.getByRole('link', { name: 'Play solo', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    const help = hangOut.getByRole('link', { name: 'House rules & reporting', exact: true });
    await expect(help).toBeFocused();
    await expect(help).toHaveAttribute('href', 'https://stalemate-hangout-demo.jeffstory007.workers.dev/beta/privacy?via=rad-dad');
});

for (const width of [320, 390, 768, 980, 981, 1440]) {
    test(`homepage remains usable without overlap at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/');
        for (const section of ['#home', '#watch', '#hang-out', '#arcade', '#covers', '#band', '#our-song', '#shows', '#contact']) {
            await page.locator(section).scrollIntoViewIfNeeded();
            expect(await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth) <= innerWidth + 1)).toBe(true);
        }
        const nav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
        for (const link of await nav.getByRole('link').all()) {
            const box = await link.boundingBox();
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(box.width).toBeGreaterThanOrEqual(44);
            const titleFits = await link.evaluate(element => {
                const text = document.createRange();
                text.selectNodeContents(element);
                const linkBounds = element.getBoundingClientRect();
                const textBounds = text.getBoundingClientRect();
                return text.getClientRects().length === 1
                    && textBounds.left >= linkBounds.left - 1
                    && textBounds.right <= linkBounds.right + 1;
            });
            expect(titleFits, await link.textContent()).toBe(true);
        }
        await nav.getByRole('link', { name: 'Videos', exact: true }).click();
        await expect.poll(async () => {
            const section = await page.locator('#watch').boundingBox();
            const heading = await page.locator('#watch-title').boundingBox();
            const header = await page.locator('.site-header').boundingBox();
            const headerBottom = header.y + header.height;
            // The fragment targets the section, not the heading below its padding.
            // Verify the target clears the sticky header and its heading is in view.
            return section.y >= headerBottom - 1 && section.y < headerBottom + 20
                && heading.y >= section.y && heading.y + heading.height <= 900;
        }).toBe(true);
        if (width === 1440) {
            const lede = page.locator('.band-hero__lede');
            await expect(lede.locator('br')).toHaveCSS('display', 'inline');
            const lineCount = await lede.evaluate((el) => {
                const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
                return Math.round(el.getBoundingClientRect().height / lineHeight);
            });
            expect(lineCount).toBeGreaterThanOrEqual(2);
        }
    });
}

test.describe('homepage without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('booking and navigation are readable when stylesheets are blocked', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await page.route(url => url.pathname.endsWith('.css'), route => route.abort('blockedbyclient'));
        await page.goto('/');
        await expect(page.locator('#logo')).toHaveJSProperty('width', 56);
        const nav = page.getByRole('navigation', { name: 'Primary navigation' });
        expect(await nav.textContent()).toMatch(/Videos\s+Hang Out\s+Arcade/);
        await nav.getByRole('link', { name: 'Book', exact: true }).press('Enter');
        await expect(page.locator('#contact')).toBeFocused();
        const actions = page.getByRole('group', { name: 'Show booking' });
        expect(await actions.textContent()).toMatch(/Email about a show\s+Call[^\n]*\s+rad\.dad\.band@gmail\.com/);
        await expect(actions.getByRole('link', { name: /Call/ })).toHaveAttribute('href', 'tel:+12146970584');
    });

    test('the Hang Out menu and announcement lead to guest entry, with separate arcade access', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        const destination = 'https://stalemate-hangout-demo.jeffstory007.workers.dev/?via=rad-dad';
        const onlineDestination = 'https://stalemate-hangout-demo.jeffstory007.workers.dev/multiplayer/?via=rad-dad&from=home';
        await page.route(url => [destination, onlineDestination].includes(url.href), route => route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><html lang="en"><title>Hang Out</title><h1>Pick a nickname</h1></html>'
        }));
        await page.goto('/');
        const spotlight = page.getByRole('region', { name: 'Hang Out & Arcade' });
        const join = spotlight.getByRole('link', { name: 'Join Hang Out', exact: true });
        await expect(spotlight.getByRole('link', { name: 'Multiplayer', exact: true })).toHaveAttribute('href',
            'https://stalemate-hangout-demo.jeffstory007.workers.dev/multiplayer/?via=rad-dad&from=home');
        await expect(join).toBeVisible();
        await expect(join).toHaveAttribute('href', destination);
        await expect(spotlight.getByRole('link', { name: 'Play solo', exact: true })).toHaveAttribute('href', 'play/#hub-games');
        await join.click();
        await expect(page).toHaveURL(destination);
        await expect(page.getByRole('heading', { name: 'Pick a nickname' })).toBeVisible();
        await page.goBack();

        const nav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
        await nav.getByRole('link', { name: 'Hang Out', exact: true }).click();
        await expect(page).toHaveURL(/#hang-out$/);
        const announcement = page.getByRole('region', { name: 'Hang Out', exact: true });
        await expect(announcement).toContainText('New on the site');
        const open = announcement.getByRole('link', { name: 'Open Hang Out', exact: true });
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        const online = announcement.getByRole('link', { name: 'Play online', exact: true });
        const solo = announcement.getByRole('link', { name: 'Play solo', exact: true });
        await expect(announcement.getByRole('link')).toHaveCount(4);
        for (const link of [open, online, solo]) {
            await expect(link).toBeInViewport({ ratio: 1 });
        }
        await expect(announcement.getByRole('link', { name: 'House rules & reporting', exact: true })).toHaveAttribute(
            'href', 'https://stalemate-hangout-demo.jeffstory007.workers.dev/beta/privacy?via=rad-dad'
        );
        const rect = await open.boundingBox();
        expect(rect.height).toBeGreaterThanOrEqual(44);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(320);
        await expect(page.locator('#arcade').getByRole('link', { name: /Enter the arcade/ })).toHaveAttribute('href', 'play/');
        await expect(online).toHaveAccessibleDescription('Friends or computer players');
        await online.click();
        await expect(page).toHaveURL(onlineDestination);
        await page.goBack();
        await expect(page).toHaveURL(/#hang-out$/);
        await open.click();
        await expect(page).toHaveURL(destination);
        await expect(page.getByRole('heading', { name: 'Pick a nickname' })).toBeVisible();
    });

    test('the solo Arcade opens Hang Out with multiplayer instructions without JavaScript', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 });
        const destination = 'https://stalemate-hangout-demo.jeffstory007.workers.dev/multiplayer/?via=rad-dad';
        await page.route(url => url.href === destination, route => route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><html lang="en"><title>Hang Out</title><h1>Pick a nickname</h1></html>'
        }));
        await page.goto('/#hang-out');
        const announcement = page.getByRole('region', { name: 'Hang Out', exact: true });
        await announcement.getByRole('link', { name: 'Play solo', exact: true }).click();
        await expect(page).toHaveURL(/\/play\/#hub-games$/);
        await expect(page.getByRole('region', { name: 'Single-player games' })).toBeFocused();
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        await expect(page.getByRole('heading', { name: 'Single-player games' })).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('heading', { name: 'Rad Dad Arcade' })).toBeVisible();
        const online = page.getByRole('group', { name: 'Game modes' }).getByRole('link', { name: 'Multiplayer online', exact: true });
        expect((await online.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await online.click();
        await expect(page).toHaveURL(destination);
        await expect(page.getByRole('heading', { name: 'Pick a nickname' })).toBeVisible();
    });
    test('keeps cover credits, social links, booking and all five native video links', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('#home')).toContainText('Cover band');
        await expect(page.locator('#our-song')).toContainText('Taylor Swift cover');
        await expect(page.locator('.video-grid a')).toHaveCount(5);
        await expect(page.locator('[data-load-preview]')).toBeHidden();
        await expect(page.locator('[data-share-band]')).toBeHidden();
        await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
        await expect(page.locator('.header-socials a')).toHaveCount(3);
    });
});

for (const [width, height] of [[320, 568], [361, 667], [375, 667], [390, 844]]) test(`a ${width}px phone shows all three activity shortcuts on the first screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const poster = page.locator('.hero-performance__image');
    await expect(poster).toBeInViewport({ ratio: 1 });
    const image = await poster.boundingBox();
    expect(image.y + image.height / 2).toBeLessThanOrEqual(620);
    const spotlight = page.getByRole('region', { name: 'Hang Out & Arcade' });
    const boxes = [];
    for (const label of ['Multiplayer', 'Play solo', 'Join Hang Out']) {
        const link = spotlight.getByRole('link', { name: label, exact: true });
        await expect(link).toBeInViewport({ ratio: 1 });
        const box = await link.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
        const labelFits = await link.evaluate(element => {
            const label = document.createRange();
            label.selectNodeContents(element);
            const text = label.getBoundingClientRect();
            const target = element.getBoundingClientRect();
            return text.left >= target.left && text.right <= target.right;
        });
        expect(labelFits, label).toBe(true);
        boxes.push(box);
    }
    const [multiplayer, solo, hangOut] = boxes;
    expect(solo.y).toBe(hangOut.y);
    if (width > 360) {
        expect(multiplayer.y).toBe(solo.y);
        expect(multiplayer.x + multiplayer.width).toBeLessThanOrEqual(solo.x);
    } else {
        expect(multiplayer.y + multiplayer.height).toBeLessThanOrEqual(solo.y);
    }
    expect(solo.x + solo.width).toBeLessThanOrEqual(hangOut.x);
});

test('music and booking shortcuts stay tappable and the logo clears the performance credit', async ({ page }) => {
    await page.goto('/');
    const cover = page.getByRole('link', { name: 'Hear our cover of The Story Of Us', exact: true });
    const book = page.locator('#home').getByRole('link', { name: 'Book the band', exact: true });
    for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => document.fonts.ready);
        for (const link of [cover, book]) {
            const rect = await link.boundingBox();
            expect(rect.height).toBeGreaterThanOrEqual(44);
            expect(rect.width).toBeGreaterThanOrEqual(44);
            expect(rect.x).toBeGreaterThanOrEqual(0);
            expect(rect.x + rect.width).toBeLessThanOrEqual(width + 1);
        }
        const badge = await page.locator('.hero-logo').boundingBox();
        const credit = await page.locator('.hero-performance__caption > span').first().boundingBox();
        expect(badge.y, 'credit above logo at ' + width).toBeGreaterThanOrEqual(credit.y + credit.height);
    }
    await cover.press('Enter');
    await expect(page.locator('#our-song')).toBeFocused();
    await expect(page.locator('#our-song')).toBeInViewport();
    await expect(page.locator('#our-song iframe')).toHaveCount(0);
    await expect(page.locator('#our-song').getByRole('link', { name: /Amazon Music/ })).toBeVisible();
});

test('keyboard navigation focuses the main content and names the Videos destination', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading').first()).toHaveAttribute('id', 'band-title');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    await skip.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    await page.getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('link', { name: 'Videos', exact: true }).press('Enter');
    await expect(page.getByRole('region', { name: 'Watch Rad Dad live', exact: true })).toBeFocused();
    await page.getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('link', { name: 'Book', exact: true }).press('Enter');
    await expect(page.locator('#contact')).toBeFocused();
    const showsLink = page.locator('#home').getByRole('link', { name: 'See past shows' });
    expect((await showsLink.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await showsLink.press('Enter');
    await expect(page.locator('#shows')).toBeFocused();
    await expect(page.locator('#shows').getByRole('heading', { name: /Past shows/ })).toBeVisible();
    await page.evaluate(() => { location.hash = 'join-show'; });
    await expect(page.getByRole('heading', { name: /Past shows/ })).toBeFocused();
});

test('Rad Dad homepage keeps keyboard focus on Play options during slow startup', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    let sawStartup;
    let releaseStartup;
    const startupRequested = new Promise(resolve => { sawStartup = resolve; });
    const startupHeld = new Promise(resolve => { releaseStartup = resolve; });
    await page.route(url => url.pathname.endsWith('/script.js'), async route => {
        sawStartup();
        await startupHeld;
        await route.continue();
    }, { times: 1 });
    const multiplayer = page.locator('.hero-activity').getByRole('link', { name: 'Multiplayer', exact: true });
    try {
        await page.goto('/', { waitUntil: 'commit' });
        await startupRequested;
        await expect(multiplayer).toBeVisible();
        await page.keyboard.press('Tab');
        await expect(page.getByRole('link', { name: 'Skip to main content', exact: true })).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('main')).toBeFocused();
        await expect(page).not.toHaveURL(/#main-content$/);
        await page.keyboard.press('Tab');
        if (release.watchUrl) {
            await expect(page.locator('.medley-jump')).toBeFocused();
            await page.keyboard.press('Tab');
        }
        await expect(page.locator('.band-hero__actions a[href="#watch"]')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator('.band-hero__actions a[href="#contact"]')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator('.hero-performance')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(multiplayer).toBeFocused();
    } finally {
        releaseStartup();
    }

    await page.waitForLoadState('load');
    await expect(multiplayer).toBeVisible();
    await expect(multiplayer).toBeFocused();
});

test('short phone landscape keeps the focused booking section below the header', async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto('/');
    await expect(page.locator('.site-header')).toHaveCSS('position', 'static');
    await page.getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('link', { name: 'Book', exact: true }).press('Enter');
    await expect(page.locator('#contact')).toBeFocused();
    await expect(page.locator('#contact-title')).toBeInViewport();
});

test('sharing keeps keyboard focus and prevents duplicate native requests', async ({ page }) => {
    await page.addInitScript(() => {
        window.testShareCalls = 0;
        Object.defineProperty(navigator, 'share', {
            configurable: true,
            value: () => {
                window.testShareCalls += 1;
                return new Promise((resolve, reject) => { window.cancelTestShare = reject; });
            }
        });
    });
    await page.goto('/');
    const share = page.locator('[data-share-band]');
    await share.press('Enter');
    await expect(share).toHaveAttribute('aria-disabled', 'true');
    await expect(share).toBeFocused();
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => window.testShareCalls)).toBe(1);
    await page.evaluate(() => window.cancelTestShare(new DOMException('Canceled', 'AbortError')));
    await expect(page.locator('[data-copy-band]')).toBeVisible();
    await expect(share).not.toHaveAttribute('aria-disabled', 'true');
    await expect(share).toBeFocused();
});

test('a compact phone shows the band identity before the activity promotion', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.route('https://fonts.googleapis.com/**', route => route.abort());
    await page.goto('/');
    const title = page.locator('#band-title');
    const activity = page.getByRole('region', { name: 'Hang Out & Arcade' });
    await expect(title).toBeInViewport({ ratio: 1 });
    expect((await title.boundingBox()).y).toBeLessThan((await activity.boundingBox()).y);

    // The wordmark should stay readable when its surrounding text has a dark fill.
    await page.addStyleTag({ content: '.brand__text { color: #000; }' });
    await expect(page.locator('.brand__text strong')).toHaveCSS('color', 'rgb(243, 242, 238)');
});

test.describe('mobile artwork', () => {
    test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });

    for (const path of ['/', '/qr/']) {
        test(`loads smaller artwork with the original band and video links on ${path}`, async ({ page }) => {
            await page.goto(path);
            const logo = page.locator('.site-header #logo');
            await expect.poll(() => logo.evaluate(image => image.complete && image.naturalWidth)).toBe(256);
            await expect(logo).toHaveAttribute('src', /rad-dad-mark-256\.jpg$/);
            await expect(page.locator('[property="og:image"]')).toHaveAttribute('content', 'https://raddadband.com/RadDad_Logo.jpg');

            const thumbnail = page.locator('img[src$="the-middle-jimmy-eat-world-thumbnail.webp"]').first();
            await thumbnail.scrollIntoViewIfNeeded();
            await expect.poll(() => thumbnail.evaluate(image =>
                image.complete && image.naturalWidth > 0 ? new URL(image.currentSrc).pathname : ''
            )).toBe('/assets/the-middle-jimmy-eat-world-thumbnail-768.webp');
            await expect(thumbnail.locator('xpath=ancestor::a[1]')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=iMrxzCQ7lVs');
        });
    }
});

test('song links always point to the selected cover, never the current private URL', async ({ page }) => {
    await page.addInitScript(() => {
        window.sent = [];
        Object.defineProperty(navigator, 'share', { value: async data => window.sent.push(data) });
    });
    await page.route('https://www.youtube-nocookie.com/**', route =>
        route.fulfill({ contentType: 'text/html', body: '<title>Local player</title>' }));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?from=discard#contact');
    await page.getByRole('button', { name: 'Share The Story Of Us', exact: true }).click();
    const dialog = page.locator('#live-video-dialog');
    for (const [card, id] of [['.hero-performance', 'the-middle'], ['#she', 'she'],
        ['#all-the-small-things', 'all-the-small-things']]) {
        await page.locator(card).click();
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('[data-video-frame]')).toHaveAttribute('loading', 'eager');
        const button = dialog.getByRole('button', { name: 'Share this live performance' });
        expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await button.press('Enter');
        await expect.poll(() => page.evaluate(() => window.sent.at(-1)?.url)).toBe('https://raddadband.com/#' + id);
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await page.keyboard.press('Escape');
        await expect(dialog).not.toBeVisible();
        await expect(page.locator(card)).toBeFocused();
    }
    expect(await page.evaluate(() => window.sent)).toEqual([
        { title: 'The Story Of Us · Rad Dad', url: 'https://raddadband.com/#our-song' },
        { title: 'The Middle · Rad Dad', url: 'https://raddadband.com/#the-middle' },
        { title: 'She · Rad Dad', url: 'https://raddadband.com/#she' },
        { title: 'All the Small Things · Rad Dad', url: 'https://raddadband.com/#all-the-small-things' }
    ]);
    await page.goto('/#she');
    await expect(page.locator('#she:target')).toBeInViewport();
    await expect(dialog).not.toBeVisible();
});

test('song links support manual selection if clipboard access is denied', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'share', { value: undefined });
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw Error('denied'); } } });
    });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/?ignore=private#our-song');
    await page.getByRole('button', { name: 'Copy link to The Story Of Us' }).press('Enter');
    const field = page.getByRole('textbox', { name: 'Link to The Story Of Us' });
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('https://raddadband.com/#our-song');
    expect(await field.evaluate(el => el.selectionStart === 0 && el.selectionEnd === el.value.length)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('daily music stays on Chicago time through the evening and rolls at midnight', async ({ page }) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.emulateMedia({reducedMotion: 'reduce'});
    const choices = { '#the-middle':'The Middle', '#all-the-small-things':'All the Small Things', '#she':'She' };
    const pick = page.locator('[data-daily-pick]');
    const inspect = async instant => {
        await page.clock.setFixedTime(new Date(instant));
        await page.goto('/');
        await expect(pick).toBeVisible();
        const anchor = await pick.getAttribute('href');
        expect(Object.keys(choices)).toContain(anchor);
        await expect(pick.locator('strong')).toHaveText(choices[anchor]);
        const size = await pick.boundingBox();
        expect(Math.min(size.height, size.width)).toBeGreaterThanOrEqual(44);
        expect(size.x).toBeGreaterThanOrEqual(0);
        expect(size.x + size.width).toBeLessThanOrEqual(390);
        expect(await page.evaluate(() => [...document.querySelectorAll('audio,video')].every(item => item.paused))).toBe(true);
        return anchor;
    };
    for (const [day, tomorrow, offset] of [['2026-12-13','2026-12-14','-06:00'], ['2027-06-04','2027-06-05','-05:00']]) {
        const noon = await inspect(day + 'T12:00:00' + offset);
        expect(await inspect(day + 'T19:00:00' + offset)).toBe(noon);
        expect(await inspect(day + 'T23:59:59' + offset)).toBe(noon);
        const next = await inspect(tomorrow + 'T00:00:00' + offset);
        expect(next).not.toBe(noon);
        await pick.click();
        await expect.poll(() => new URL(page.url()).hash).toBe(next);
        await expect(page.locator(next)).toBeInViewport();
    }
});

for (const denied of [false, true]) test('phone booking email stays usable with clipboard ' + (denied ? 'blocked' : 'available'), async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(blocked => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => {
            if (blocked) throw new Error('denied');
            window.copiedAddress = text;
        } } });
    }, denied);
    await page.goto('/');
    await page.locator('.band-hero__actions').getByRole('link', { name: 'Book the band' }).click();
    await expect(page.locator('#contact')).toBeInViewport();
    const copy = page.getByRole('button', { name: 'Copy email', exact: true });
    expect((await copy.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await copy.press('Enter');
    await expect(page.locator('[data-booking-feedback]')).toHaveText(denied ? /Select the address/ : 'Email address copied.');
    expect(await page.evaluate(blocked => blocked ? getSelection().toString() : window.copiedAddress, denied))
        .toBe(await page.locator('.booking-address .contact-email').textContent());
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('booking cannot copy a protected-address placeholder while the edge decodes it', async ({ page }) => {
    await page.route('http://127.0.0.1:*/', async route => {
        const response = await route.fetch();
        const html = (await response.text()).replace(/<span class="contact-email">[^<]+<\/span>/,
            '<span class="contact-email"><a class="__cf_email__">[email protected]</a></span>');
        await route.fulfill({ response, body: html });
    });
    await page.goto('/');
    const copy = page.locator('[data-copy-booking]');
    await expect(copy).toBeHidden();
    await page.locator('.booking-address .contact-email').evaluate(el => { el.textContent = 'booking@example.invalid'; });
    await expect(copy).toBeVisible();
});

test('a late clipboard denial preserves text selected while waiting', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => new Promise((_, reject) => { window.denyCopy = reject; }) }
    }));
    await page.goto('/');
    const copy = page.locator('[data-copy-booking]');
    await copy.click();
    await expect(copy).toHaveCSS('cursor', 'progress');
    const selected = await page.evaluate(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector('h1'));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        const original = getSelection().toString();
        window.denyCopy(new Error('denied'));
        return original;
    });
    await expect(page.locator('[data-booking-feedback]')).toHaveText(/Select the address/);
    expect(selected).toMatch(/rad dad/i);
    expect(await page.evaluate(() => getSelection().toString())).toBe(selected);
});

test('the phone offers live covers and booking before the arcade without hiding its shortcuts', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const games = page.locator('.hero-activity__online');
    await expect(games).toBeInViewport({ ratio: 1 });
    for (const target of ['#watch', '#contact']) {
        const link = page.locator('.band-hero__actions a[href="' + target + '"]');
        await expect(link).toBeInViewport({ ratio: 1 });
        const box = await link.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.y + box.height).toBeLessThanOrEqual((await games.boundingBox()).y);
    }
});

test('saved music persists locally, syncs across tabs and returns to the song without playing', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const sibling = await context.newPage();
    await sibling.goto('/');
    const save = page.getByRole('button', { name: 'Save The Story Of Us', exact: true });
    const shelf = page.getByRole('complementary', { name: 'Saved songs' });
    const bookmark = shelf.getByRole('link', { name: 'Find The Story Of Us on this page' });
    await expect(save).toHaveAttribute('aria-pressed', 'false');
    expect((await save.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await save.click();
    await expect(save).toHaveAttribute('aria-pressed', 'true');
    await expect(sibling.locator('[data-fan-picks] a[href="#our-song"]')).toBeVisible();
    await page.reload();
    await expect(bookmark).toBeVisible();
    await bookmark.click();
    await expect(page.locator('#our-song')).toBeInViewport();
    expect(await page.evaluate(() => [...document.querySelectorAll('audio,video')].every(el => el.paused))).toBe(true);
    await shelf.getByRole('button', { name: 'Remove The Story Of Us from saved songs' }).click();
    await expect(shelf).toBeFocused();
    await expect(save).toHaveAttribute('aria-pressed', 'false');
    await expect(sibling.locator('[data-fan-picks] a[href="#our-song"]')).toBeHidden();
    await sibling.close();
});

test('saved music remains usable with storage blocked and discloses temporary saves', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Denied', 'SecurityError'); }
    }));
    await page.goto('/');
    const save = page.getByRole('button', { name: 'Save The Story Of Us', exact: true });
    await save.click();
    await expect(page.locator('[data-save-hint]')).toContainText('only on this page');
    await expect(page.locator('[data-fan-picks] a[href="#our-song"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await page.reload();
    await expect(save).toHaveAttribute('aria-pressed', 'false');
});

test('saved live performances follow the current clip when the player is reused', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ body: 'demo' }));
    await page.goto('/');
    const dialog = page.locator('#live-video-dialog');
    for (const [card, title, active] of [['.hero-performance', 'The Middle', false],
        ['#she', 'She', false], ['#the-middle', 'The Middle', true]]) {
        await page.locator(card).click();
        const save = dialog.getByRole('button', { name: 'Save ' + title, exact: true });
        await expect(save).toHaveAttribute('aria-pressed', String(active));
        if (!active) await save.click();
        await expect(save).toHaveAttribute('aria-pressed', 'true');
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
    }
    await expect(page.locator('[data-fan-picks] li:visible')).toHaveCount(2);
});

for (const denied of [false, true]) test('webmail inquiry is local and editable with clipboard ' + (denied ? 'blocked' : 'available'), async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(blocked => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
            async writeText(value) {
                if (blocked) throw new DOMException('Denied', 'NotAllowedError');
                window.copiedInquiry = value;
            }
        } });
    }, denied);
    const leaks = [];
    page.on('request', request => {
        if ((request.url() + request.postData()).includes('DemoHall')) leaks.push(request.method());
    });
    await page.goto('/#contact');
    await page.locator('.booking-draft summary').press('Enter');
    const text = page.getByLabel('Show inquiry', { exact: true });
    const mailto = new URL(await page.locator('[data-analytics-action="booking-email-click"]').getAttribute('href'));
    expect((await text.inputValue()).trim()).toBe(mailto.searchParams.get('body').trim());
    const draft = 'DemoHall & friends?\nMay 1–3';
    await text.fill(draft);
    const copy = page.getByRole('button', { name: 'Copy message', exact: true });
    await copy.click();
    if (denied) {
        await expect(text).toBeFocused();
        await expect(page.locator('[data-message-status]')).toContainText('by hand');
        expect(await text.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe(draft);
    } else {
        await expect(page.locator('[data-message-status]')).toContainText('Message copied');
        expect(await page.evaluate(() => window.copiedInquiry)).toBe(draft);
    }
    await text.fill('   ');
    await expect(copy).toBeDisabled();
    await expect(page.locator('[data-message-status]')).toHaveText('');
    expect(leaks).toEqual([]);
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('DemoHall');
});

test.describe('cold phone artwork', () => {
    test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });

    for (const path of ['/', '/qr/']) {
        test('retina phones avoid the full-size live thumbnails on ' + path, async ({ page }) => {
            const large = [];
            page.on('request', request => {
                if (/\/(wildflower-she-green-day|the-middle-jimmy-eat-world-thumbnail)\.webp$/.test(request.url()))
                    large.push(request.url());
            });
            await page.goto(path);
            const images = page.locator('picture img[srcset*="-768.webp"]');
            await expect(images).toHaveCount(path === '/' ? 3 : 2);
            for (const image of await images.all()) {
                await image.scrollIntoViewIfNeeded();
                await expect.poll(() => image.evaluate(el =>
                    el.complete && el.naturalWidth > 0 && el.currentSrc.endsWith('-768.webp')
                )).toBe(true);
                const size = await image.boundingBox();
                expect(size.width).toBeGreaterThan(100);
                expect(size.height).toBeGreaterThan(50);
            }
            expect(large).toEqual([]);
            if (path === '/qr/') await expect(page.locator('.song-desk__art img')).toHaveAttribute('loading', 'eager');
        });
    }
});

test('saved music undo restores focus and does not reverse a newer save in another tab', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const shelf = page.locator('[data-fan-picks]');
    const save = page.getByRole('button', { name: 'Save The Story Of Us', exact: true });
    await save.click();
    const remove = shelf.getByRole('button', { name: 'Remove The Story Of Us from saved songs' });
    const undo = shelf.getByRole('button', { name: 'Undo removing The Story Of Us' });
    await remove.click();
    await expect(shelf).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(undo).toBeFocused();
    await expect(page.locator('.undo-song:visible')).toHaveCount(1);
    expect((await undo.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Enter');
    await expect(shelf.locator('a[href="#our-song"]')).toBeFocused();
    await expect(save).toHaveAttribute('aria-pressed', 'true');
    await expect(undo).toBeHidden();
    await page.reload();
    await remove.click();
    await expect(undo).toBeVisible();
    const sibling = await context.newPage();
    await sibling.goto('/');
    await sibling.getByRole('button', { name: 'Save The Story Of Us', exact: true }).click();
    await expect(undo).toBeHidden();
    await expect(save).toHaveAttribute('aria-pressed', 'true');
    await sibling.close();
    expect(await page.evaluate(() => [...document.querySelectorAll('audio,video')].every(el => el.paused))).toBe(true);
});

test('saved music undo works beside Save with storage blocked', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('Blocked', 'SecurityError'); }
    }));
    await page.goto('/');
    const slot = page.locator('[data-song-link="our-song"]');
    const save = slot.locator('.save-song');
    await save.click();
    await save.click();
    await slot.getByRole('button', { name: 'Undo removing The Story Of Us' }).click();
    await expect(save).toBeFocused();
    await expect(save).toHaveAttribute('aria-pressed', 'true');
    await expect(slot.locator('.save-note')).toContainText('this page only');
    await expect(page.locator('[data-fan-picks] a[href="#our-song"]')).toBeVisible();
});

test('saved music undo stays in the video dialog', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ body: 'demo' }));
    await page.goto('/');
    await page.locator('#she').click();
    const dialog = page.locator('#live-video-dialog');
    const save = dialog.getByRole('button', { name: 'Save She', exact: true });
    await save.click();
    await save.click();
    await dialog.getByRole('button', { name: 'Undo removing She' }).click();
    await expect(save).toBeFocused();
    await expect(save).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-fan-picks] a[href="#she"]')).toBeVisible();
});
