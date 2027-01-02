const { test, expect } = require('./fixtures');
const { insert, release } = require('../../scripts/medley.cjs');
const home = require('node:fs').readFileSync(require.resolve('../../index.html'), 'utf8');
const html = home.replace(/<div class="medley-ticket">[\s\S]*?<\/div>/, '').replace(/<section id="christmas"[\s\S]*?<\/section>\s*/, '');
const url = 'https://www.youtube.com/watch?v=TestClip001';

async function preview(page, embed = true) {
    await page.route('**/', route => route.request().isNavigationRequest() && route.request().frame() === page.mainFrame()
        ? route.fulfill({ contentType: 'text/html', body: insert(html, url, embed) })
        : route.fallback());
    await page.goto('/');
}

test('unconfigured or invalid medley is absent and cannot alter the live set', async ({ page }) => {
    for (const value of ['', null, 'bad', url + '&t=42', url.slice(0,-1), url.replace('www.', 'fake.'), url + 'x']) {
        expect(insert(html, value, true)).toBe(html);
    }
    await page.goto('/');
    expect(home).toBe(insert(html, release.watchUrl, release.embed));
    expect(home).not.toContain('TestClip001');
    await expect(page.locator('#christmas')).toHaveCount(release.watchUrl ? 1 : 0);
    const marker = '<div class="listen-today">';
    expect(() => insert(html.replace(marker, ''), url, true)).toThrow('Check homepage anchors');
    expect(() => insert(insert(html, url, true), url, true)).toThrow('Check homepage anchors');
    expect(insert(html, url, true).split(marker)[1]).toBe(html.split(marker)[1]);
});

test('the medley and live player reset content, sharing, link and keyboard focus', async ({ page }) => {
    const requests = [];
    await page.route('**/www.youtube-nocookie.com/embed/**', r => {
        requests.push(r.request().url());
        return r.fulfill({ contentType: 'text/html', body: '<p>Local player fixture</p>' });
    });
    await preview(page);
    await expect(page.locator('#home + #christmas + .listen-today ~ #watch #live-tapes')).toHaveCount(1);
    await expect(page.locator('.medley__slip p').first()).toContainText('our singer Jeff Story');
    await expect(page.locator('.medley__joke')).toHaveText('“I was told there’d be no strings attached.” — Picky');
    await expect(page.locator('.medley__play span')).toHaveText('▶');
    expect(requests).toEqual([]);
    const dialog = page.locator('#live-video-dialog');
    for (const lyric of [true, false, true]) {
        const card = page.locator(lyric ? '[data-medley]' : '.video-grid [data-inline-video]').first();
        const href = await card.getAttribute('href');
        const id = new URL(href).searchParams.get('v');
        await expect(card).toHaveAccessibleName(lyric ? /Watch the Christmas medley/ : /Watch Rad Dad perform/);
        await card.focus();
        await page.keyboard.press('Enter');
        await expect(dialog).toBeVisible();
        await expect(dialog.locator('.video-dialog__header span').first()).toHaveText(lyric ? 'Animated lyric video' : 'Live without losing your place');
        await expect(dialog.locator('h2')).toHaveText(lyric ? 'Punk Rock Christmas Medley' : /All the Small Things/);
        await expect(dialog.locator('iframe')).toHaveAttribute('title', lyric ? /animated lyric video/ : /Rad Dad perform/);
        const presentation = await page.evaluate(() => document.createElement('iframe').sandbox?.supports?.('allow-presentation'));
        await expect(dialog.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin' + (presentation ? ' allow-presentation' : ''));
        await expect(dialog.locator('[data-video-youtube]')).toHaveAttribute('href', href);
        await expect(dialog.locator('[data-song-link]')).toBeVisible({ visible: !lyric });
        await expect.poll(() => requests.at(-1)).toContain('/embed/' + id + '?');
        await page.keyboard.press('Escape');
        await expect(card).toBeFocused();
        await expect(dialog.locator('iframe')).not.toHaveAttribute('src', /./);
    }
    expect(requests).toHaveLength(3);
});

test('a stalled lyric embed can retry and still offers the direct band link', async ({ page }) => {
    const pending = [];
    await page.route('**/www.youtube-nocookie.com/embed/**', r => { pending.push(r); });
    try {
        await preview(page);
        await page.locator('[data-medley]').click();
        const retry = page.locator('[data-video-retry]');
        await expect(retry).toBeEnabled({ timeout: 14000 });
        await expect(page.locator('[data-video-frame]')).not.toHaveAttribute('src', /./);
        await expect(page.locator('[data-video-youtube]')).toHaveAttribute('href', url);
        await retry.click();
        await expect.poll(() => pending.length).toBe(2);
        await page.keyboard.press('Escape');
        await expect(page.locator('[data-medley]')).toBeFocused();
    } finally {
        for (const route of pending) await route.abort().catch(() => {});
    }
});

test('direct-only mode and missing high resolution poster recover', async ({ page }) => {
    await page.route('**/TestClip001/maxresdefault.jpg', r => r.fulfill({status:404,body:''}));
    await preview(page, false);
    const card = page.locator('[data-medley]');
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute('href',url);
    await expect(card).not.toHaveAttribute('aria-haspopup','dialog');
    await expect(card.locator('img')).toHaveAttribute('src', /hqdefault.jpg$/);
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('canonical watch link remains operable', async ({ page }) => {
        await preview(page);
        const card = page.locator('[data-medley]');
        await expect(card).toHaveAttribute('href', url);
        await expect(card.locator('.medley__play')).toBeVisible();
        const heading = await card.getByRole('heading').textContent();
        await expect(card).toHaveAccessibleName(
            `${heading}. Watch the Christmas medley on YouTube (opens in a new tab)`
        );
    });
});

test('the medley watch card announces its visible recording credit once', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await preview(page);
    const card = page.locator('[data-medley]');
    const credit = 'Recorded and performed by Jeff Story. Remixed for Rad Dad.';
    await expect(card.locator('.medley__slip small')).toHaveText(credit);
    await expect(card).toHaveAccessibleName(/Recorded and performed by Jeff Story\. Remixed for Rad Dad\./);
    await expect(card).not.toHaveAccessibleName(/Recorded and performed by Jeff Story\..*Recorded and performed by Jeff Story\./);
});

test('Central New Year retires the trim only, including after a tab returns', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-01T05:59:59Z'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await preview(page);
    const card = page.locator('[data-medley]');
    await card.focus();
    await expect(page.locator('.medley__wire')).toBeVisible();
    const holidayName = await card.getAttribute('aria-label');
    expect(holidayName).toMatch(/^Holiday extra credit /);
    await expect(page.locator('.medley__bulbs')).toHaveCSS('animation-name', 'none');
    await page.clock.setFixedTime(new Date('2027-01-01T06:00:00Z'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.locator('.medley__wire')).toBeHidden();
    await expect(page.locator('.medley-jump')).toBeHidden();
    await expect(page.locator('.medley__regular')).toBeVisible();
    await expect(card).toHaveAccessibleName(holidayName.replace(/^Holiday extra credit /, 'Rad Dad mascots '));
    await expect(card).toHaveAttribute('href', url);
    for (const width of [320, 390, 768, 811, 880, 1000, 1024, 1100, 1240, 1366]) {
        await page.setViewportSize({ width, height: 844 });
        const layout = await card.evaluate(a => {
            const box = selector => a.querySelector(selector).getBoundingClientRect();
            const pick = box('.medley__pick'), heading = box('h2'), play = box('.medley__play');
            return { fits: a.scrollWidth <= a.clientWidth + 10 && document.documentElement.scrollWidth <= innerWidth,
                target: play.width >= 44 && play.height >= 44, clear: pick.bottom <= heading.top || pick.left >= heading.right };
        });
        expect(layout, String(width)).toEqual({ fits: true, target: true, clear: true });
    }
});

test('holiday shortcut keeps the band, live links and first-screen activity controls clear', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-23T23:00:00Z'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await preview(page);
    const jump = page.getByRole('link', { name: 'Punk Rock Christmas special', exact: true });
    await expect(jump).toHaveAttribute('href', '#christmas');
    await expect(page.locator('#home a[href="#watch"]')).toHaveAccessibleName('Watch live covers');
    for (const [width, height] of [[320,568],[361,667],[375,667],[390,844],[761,900],[1366,900],[1920,1080]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await expect(jump).toBeInViewport({ratio: 1});
        // WebKit can update container units one layout after the resized viewport.
        await expect.poll(() => jump.evaluate(link => {
            const rect = link.getBoundingClientRect();
            const heading = document.querySelector('#band-title').getBoundingClientRect();
            const actions = document.querySelector('.band-hero__actions').getBoundingClientRect();
            return link.clientHeight >= 44 && link.clientWidth >= 44 && rect.bottom <= actions.top &&
                (rect.left >= heading.right || rect.top >= heading.bottom) && document.documentElement.scrollWidth <= innerWidth;
        }), { message: 'Shortcut clears heading and actions at ' + width }).toBe(true);
        if (width <= 390) {
            for (const label of ['Multiplayer', 'Play solo', 'Join Hang Out']) {
                await expect(page.locator('.hero-activity').getByRole('link', { name: label, exact: true })).toBeInViewport({ratio: 1});
            }
        }
    }
});

test('the hero shortcut opens the complete poster and keeps the play button next in tab order', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(new Date('2026-12-23T23:00:00Z'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await preview(page);
    await page.locator('.medley-jump').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#christmas$/);
    await expect(page.locator('#christmas')).toBeFocused();
    await expect(page.locator('.medley__poster')).toBeInViewport({ratio: 1});
    await expect(page.locator('.medley__play')).toBeInViewport({ratio: 1});
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-medley]')).toBeFocused();
});
