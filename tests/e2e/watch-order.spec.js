const { test, expect } = require('./fixtures');

for (const javaScriptEnabled of [true, false]) {
    test.describe(`Watch order with JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, () => {
        test.use({ javaScriptEnabled });

        for (const [path, sectionId] of [['/', 'watch'], ['/qr/', 'wildflower']]) {
            for (const width of javaScriptEnabled ? [320, 390, 1280] : [390]) {
                test(`${path} offers video cards before the channel at ${width}px`, async ({ page }) => {
                    await page.setViewportSize({ width, height: 844 });
                    await page.goto(`${path}#${sectionId}`);
                    const watch = page.locator(`#${sectionId}`);
                    await expect(watch).toHaveAccessibleName("Watch Rad Dad live");
                    const cards = watch.locator('.video-card');
                    const channel = watch.getByRole('link', { name: /More on YouTube/ });

                    await expect(watch.getByRole('heading', { name: 'Watch Rad Dad live' })).toBeInViewport();
                    let previousHeadingY = Number.POSITIVE_INFINITY;
                    await expect.poll(async () => {
                        const heading = await watch.locator('#watch-title').boundingBox();
                        const stable = Math.abs(heading.y - previousHeadingY) < 0.5;
                        previousHeadingY = heading.y;
                        return stable;
                    }).toBe(true);
                    await expect(cards).toHaveCount(5);
                    await expect(watch.locator('a, button').first()).toHaveClass(/video-card/);
                    await expect(channel).toHaveCount(1);
                    await expect(channel).toBeVisible();
                    await expect(channel).toHaveAttribute('href', 'https://www.youtube.com/@RadDadBand');
                    await expect(channel).toHaveAttribute('target', '_blank');
                    await expect(channel).toHaveAttribute('rel', /noopener/);
                    await expect(channel).toHaveAccessibleName(/More on YouTube.*\(opens in a new tab\)/);

                    const notice = channel.locator('small');
                    await expect(notice).toBeVisible();
                    await expect(notice).toHaveText('@RadDadBand (opens in a new tab)');
                    await expect(channel).toHaveAttribute('rel', /noreferrer/);
                    // Fragment scrolling can move the viewport between separate boundingBox calls.
                    // Resolve the same accessible controls, then measure every edge in one layout.
                    const items = [];
                    for (const card of await cards.all()) {
                        const id = await card.getAttribute('id');
                        const share = watch.locator(`[data-song-link="${id}"]`).getByRole('button', { name: /^(Share |Copy link to )/ });
                        items.push({ card: await card.elementHandle(), share: javaScriptEnabled ? await share.elementHandle() : null });
                    }
                    const { headingBox, channelBox, rows } = await page.evaluate(({ heading, more, items }) => {
                        const box = el => el.getBoundingClientRect().toJSON();
                        return {
                            headingBox: box(heading),
                            channelBox: box(more),
                            rows: items.map(({ card, share }) => ({ cardBox: box(card), shareBox: share && box(share) }))
                        };
                    }, { heading: await watch.locator('#watch-title').elementHandle(), more: await channel.elementHandle(), items });
                    expect(rows).toHaveLength(5);
                    expect(channelBox.height).toBeGreaterThanOrEqual(44);
                    expect(channelBox.x).toBeGreaterThanOrEqual(0);
                    expect(channelBox.x + channelBox.width).toBeLessThanOrEqual(width);
                    for (const { cardBox, shareBox } of rows) {
                        expect(cardBox.y).toBeGreaterThan(headingBox.y + headingBox.height);
                        expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(channelBox.y);
                        if (javaScriptEnabled) {
                            expect(shareBox.y).toBeGreaterThanOrEqual(cardBox.y + cardBox.height - 0.5);
                            expect(shareBox.height).toBeGreaterThanOrEqual(44);
                            expect(shareBox.y + shareBox.height).toBeLessThanOrEqual(channelBox.y);
                        }
                    }
                    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

                    // Native tab order must match the visible sequence, including without JS.
                    await watch.focus();
                    for (const card of await cards.all()) {
                        await page.keyboard.press('Tab');
                        await expect(card).toBeFocused();
                        if (javaScriptEnabled) {
                            const id = await card.getAttribute('id');
                            const share = watch.locator(`[data-song-link="${id}"]`).getByRole('button', { name: /^(Share |Copy link to )/ });
                            await page.keyboard.press('Tab');
                            await expect(share).toBeFocused();
                            await expect(share).toHaveAccessibleName(/^(Share |Copy link to )/);
                            const save = watch.locator(`[data-song-link="${id}"] .save-song`);
                            await page.keyboard.press('Tab');
                            await expect(save).toBeFocused();
                            await expect(save).toHaveAttribute('aria-pressed', 'false');
                            expect((await save.boundingBox()).height).toBeGreaterThanOrEqual(44);
                        }
                    }
                    await page.keyboard.press('Tab');
                    await expect(channel).toBeFocused();
                });
            }
        }
    });
}

for (const path of ['/', '/qr/']) {
    test(path + ' video cards use smaller phone images and recover from a failed thumbnail', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.route('**/4ReFoSZHL7o/sddefault.jpg', route => route.abort());
        await page.goto(path);
        const images = page.locator('.video-card img[src*="img.youtube.com"]');
        await expect(images).toHaveCount(3);
        for (const image of await images.all()) await image.scrollIntoViewIfNeeded();
        await expect.poll(() => images.first().evaluate(img => img.currentSrc)).toContain('/hqdefault.jpg');
        await expect.poll(() => images.nth(1).evaluate(img => img.currentSrc)).toContain('/sddefault.jpg');
        await page.setViewportSize({ width: 1366, height: 844 });
        await expect.poll(() => images.nth(1).evaluate(img => img.currentSrc)).toContain('/maxresdefault.jpg');
    });
}

for (const path of ['/', '/qr/']) {
    test(path + ' Wildflower cards keep a usable preview when the thumbnail host is unavailable', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.route('https://img.youtube.com/**', route => route.abort());
        await page.goto(path);

        for (const id of ['tomorrows-another-day', 'all-the-small-things', 'linoleum']) {
            const card = page.locator('#' + id);
            const image = card.locator('img');
            await image.scrollIntoViewIfNeeded();
            await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
            await expect(image).toHaveAttribute('alt', 'Wildflower Arts & Music Festival poster');
            await expect(card).toHaveAttribute('href', /^https:\/\/www\.youtube\.com\/watch\?v=/);
        }
    });
}
