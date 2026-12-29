const { test, expect } = require('./fixtures');

// Recording-card links (Story Of Us) are deliberately outside this polish pass.
const STORY_OF_US_LINK = /the-story-of-us|B0FHPB9FN7/;

for (const [width, height] of [[375, 667], [390, 844], [844, 390]]) {
    for (const path of ['/', '/qr/']) {
        test(`${path} brand home link is a 44px touch target at ${width}x${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await page.goto(path);
            const brand = page.locator('.site-header a.brand');
            const box = await brand.boundingBox();
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(box.width).toBeGreaterThanOrEqual(44);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        });
    }
}

test('the inline venue link in the past-show card has a 44px tap area without changing its text size', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const venue = page.locator('.show-card--past .show-card__body p a', { hasText: 'The Fault Lines' });
    await venue.scrollIntoViewIfNeeded();
    const box = await venue.boundingBox();
    expect(box.height).toBeLessThan(44);
    expect(parseFloat(await venue.evaluate((el) => getComputedStyle(el).fontSize))).toBeLessThan(18);

    // Hit-test just above and below the text: the tap area must reach the link.
    const centerX = box.x + box.width / 2;
    const centerY = box.y + box.height / 2;
    for (const offset of [-19, 19]) {
        const href = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href') ?? null, [centerX, centerY + offset]);
        expect(href, `tap ${offset}px from the venue link centre`).toBe('https://www.facebook.com/thefaultlinestx');
    }
});

for (const [path, target, label] of [
    ['/tap/', '../qr/', 'Continue to the music'],
    ['/nfc/', '../qr/', 'Continue to the music'],
    ['/GPT/', '../', 'Continue to Rad Dad']
]) {
    test.describe(`${path} redirect shell without JavaScript`, () => {
        test.use({ javaScriptEnabled: false });

        test('its continue link is a 44px touch target', async ({ page }) => {
            // A 204 on the refresh target can leave Chromium waiting on navigation.
            // Assert the shipped refresh before isolating the manual fallback.
            await page.route(url => url.pathname === path, async (route) => {
                const response = await route.fetch();
                const source = await response.text();
                const refresh = `<meta http-equiv="refresh" content="0; url=${target}">`;
                expect(source).toContain(refresh);
                await route.fulfill({ response, body: source.replace(refresh, '') });
            });
            for (const [width, height] of [[375, 667], [844, 390]]) {
                await page.setViewportSize({ width, height });
                await page.goto(path);
                const link = page.getByRole('link', { name: label, exact: true });
                await expect(link).toBeVisible();
                await expect(link).toHaveAttribute('href', target);
                const box = await link.boundingBox();
                expect(box.height).toBeGreaterThanOrEqual(44);
                expect(box.width).toBeGreaterThanOrEqual(44);
            }
        });
    });
}

for (const width of [320, 375, 390, 844]) {
    test(`site navigation text is at least 12px and still fits at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/qr/');
        const nav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
        for (const link of await nav.getByRole('link').all()) {
            const fontSize = parseFloat(await link.evaluate((el) => getComputedStyle(el).fontSize));
            expect(fontSize).toBeGreaterThanOrEqual(12);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    });
}

for (const width of [320, 390, 1280]) {
    for (const path of ['/', '/qr/']) {
        test(`${path} video captions are at least 12px and cards still fit at ${width}px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 800 });
            await page.goto(path);
            const cards = page.locator('.video-card:visible');
            await expect(cards).toHaveCount(5);
            for (const card of await cards.all()) {
                const label = card.locator('.video-card__label');
                const destination = card.locator('figcaption > span:last-child');
                await expect(label).toBeVisible();
                await expect(destination).toBeVisible();
                await expect(destination).toHaveText(/Watch (here|on YouTube)/);
                for (const caption of [label, destination]) {
                    const fontSize = parseFloat(await caption.evaluate((el) => getComputedStyle(el).fontSize));
                    expect(fontSize, await caption.innerText()).toBeGreaterThanOrEqual(12);
                }
                expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        });
    }
}

// The card's whole name is its visible words in source form, then the exact
// in-page purpose sentence. Deriving the words from the card itself keeps the
// check independent of the page's copy while still comparing every character.
async function visibleWords(locator) {
    return locator.evaluate((el) => {
        const parts = [];
        const walk = (node) => {
            if (node.nodeType === Node.TEXT_NODE) {
                parts.push(node.textContent);
                return;
            }
            if (node.nodeType !== Node.ELEMENT_NODE) return;
            if (node.matches('[aria-hidden="true"], [hidden], .sr-only')) return;
            const style = getComputedStyle(node);
            if (style.display === 'none' || style.visibility === 'hidden') return;
            for (const child of node.childNodes) walk(child);
        };
        walk(el);
        return parts.join(' ').replace(/\s+/g, ' ').trim();
    });
}

async function expectInPageName(link, actionWords, purpose) {
    const visible = await visibleWords(link);
    // Guard the derivation itself: the words must be the in-page action, with
    // no decorative glyphs and no CSS capitals.
    expect(visible, 'visible words of the card').toContain(actionWords);
    expect(visible, 'decorative glyphs in the name').not.toMatch(/[▶↗↘→↓]/);
    expect(visible, 'CSS capitals in the name').not.toMatch(/\b[A-Z]{2,}\b/);
    const sentence = /[.!?]$/.test(visible) ? visible : visible + '.';
    await expect(link).toHaveAccessibleName(`${sentence} ${purpose}`);
}

test('the featured watch card keeps its full name when a phone rotates', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const card = page.locator('.hero-performance');
    const purpose = 'Play the featured video: Rad Dad performing The Middle live here (opens video player)';
    for (const [width, height] of [[390, 844], [844, 390], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await expect(card.locator('.hero-performance__label')).toBeVisible({ visible: width === 844 });
        await expectInPageName(card, 'Play here', purpose);
    }
});

for (const path of ['/', '/qr/']) {
    test(`${path} announces in-page watch cards and new tabs for every visible external link`, async ({ page }) => {
        await page.goto(path);
        const external = page.locator('a[target="_blank"]:visible');
        const count = await external.count();
        expect(count).toBeGreaterThan(0);
        for (let index = 0; index < count; index += 1) {
            const link = external.nth(index);
            const href = await link.getAttribute('href');
            if (STORY_OF_US_LINK.test(href)) continue;
            if (await link.getAttribute('data-inline-video') !== null) {
                if (await link.evaluate(node => node.matches('.hero-performance'))) {
                    await expectInPageName(link, 'Play here', 'Play the featured video: Rad Dad performing The Middle live here (opens video player)');
                } else if (await link.getAttribute('data-medley') !== null) {
                    await expectInPageName(link, 'Watch the Christmas medley', 'Watch the Christmas medley here (opens video player)');
                } else {
                    const title = (await link.locator('figcaption strong').textContent()).trim();
                    await expectInPageName(link, 'Watch here', `Watch Rad Dad perform ${title} here (opens video player)`);
                }
                await expect(link).not.toHaveAccessibleName(/opens in a new tab/);
                await expect(link).toHaveAttribute('aria-haspopup', 'dialog');
                continue;
            }
            await expect(link).toHaveAccessibleName(/\(opens in a new tab\)/);
        }
    });
}

for (const path of ['/', '/qr/']) {
    test(`${path} watch-card names match pointer and keyboard in-page activation`, async ({ page, context }) => {
        await page.goto(path);
        const originalUrl = page.url();
        const cards = page.locator('.video-grid [data-inline-video]');
        const dialog = page.getByRole('dialog');
        await expect(cards).toHaveCount(3);
        const openedPages = [];
        context.on('page', popup => openedPages.push(popup));
        for (const card of await cards.all()) {
            // Accessible names use source text; innerText includes CSS uppercase styling.
            const label = (await card.locator('.video-card__label').textContent()).trim();
            const title = (await card.locator('figcaption strong').textContent()).trim();
            const videoId = new URL(await card.getAttribute('href')).searchParams.get('v');
            await expect(card).toHaveAccessibleName(`${label} ${title} Watch here. Watch Rad Dad perform ${title} here (opens video player)`);
            for (const activation of ['pointer', 'keyboard']) {
                if (activation === 'pointer') await card.click();
                else {
                    await card.focus();
                    await page.keyboard.press('Enter');
                }
                await expect(dialog).toBeVisible();
                await expect(dialog.locator('#live-video-title')).toHaveText(title);
                await expect(dialog.locator('[data-video-frame]')).toHaveAttribute('src', `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`);
                await page.keyboard.press('Escape');
                await expect(dialog).toBeHidden();
                await expect(card).toBeFocused();
            }
        }
        expect(openedPages).toHaveLength(0);
        await expect(page).toHaveURL(originalUrl);
    });

    // The YouTube names name the recording, which the card does not show.
    const YOUTUBE_RECORDINGS = {
        '4ReFoSZHL7o': 'Tomorrow’s Another Day by MxPx live at Wildflower Festival',
        'e9mR2sgnJ00': 'Linoleum by NOFX live at Wildflower Festival'
    };

    test(`${path} featured and Linoleum watch cards open their exact YouTube links in new tabs`, async ({ page, context }) => {
        // Fulfill popup navigation locally; this does not exercise YouTube.
        await context.route('https://www.youtube.com/watch?*', route => route.fulfill({
            contentType: 'text/html', body: '<!doctype html><title>Offline YouTube destination</title>'
        }));
        await page.goto(path);
        const cards = page.locator('.video-card:not([data-inline-video])');
        await expect(cards).toHaveCount(2);
        for (const [index, videoId] of ['4ReFoSZHL7o', 'e9mR2sgnJ00'].entries()) {
            const card = cards.nth(index);
            const destination = `https://www.youtube.com/watch?v=${videoId}`;
            // The whole name: the card's visible words in source form, then the
            // exact YouTube purpose. An ending-only check would pass a name
            // that dropped the caption a voice-control user says.
            const label = (await card.locator('.video-card__label').textContent()).trim();
            const title = (await card.locator('figcaption strong').textContent()).trim();
            await expect(card).toHaveAccessibleName(`${label} ${title} Watch on YouTube. Watch Rad Dad perform ${YOUTUBE_RECORDINGS[videoId]} on YouTube (opens in a new tab)`);
            await expect(card).toHaveAttribute('href', destination);
            await expect(card).toHaveAttribute('target', '_blank');
            const popupPromise = context.waitForEvent('page');
            await card.click();
            const popup = await popupPromise;
            await expect(popup).toHaveURL(destination);
            await expect(page.locator('#live-video-dialog')).toBeHidden();
            await popup.close();
        }
    });
}
