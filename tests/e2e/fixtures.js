const { test: base, expect } = require('@playwright/test');

// These are browser fixtures, not assertions about any live provider. Every
// external response is synthetic; only this test server can receive traffic.
const test = base.extend({
    serviceWorkers: 'block',
    localFixtureOrigin: [null, { option: true }],
    // The event-first smoke tests describe the pre-show state, not the runner's
    // wall-clock date. Keep Date deterministic while leaving timers running.
    // Lifecycle tests still exercise explicit upcoming/live/complete times;
    // individual tests may replace this time or opt out with showTime: null.
    showTime: ['2026-09-10T12:00:00-05:00', { option: true }],
    page: async ({ page, showTime }, use) => {
        if (showTime !== null) {
            await page.clock.setFixedTime(new Date(showTime));
        }
        await use(page);
    },
    launchOptions: async ({ launchOptions, browserName }, use) => {
        if (browserName !== 'chromium') {
            await use(launchOptions);
            return;
        }
        await use({
            ...launchOptions,
            args: [
                ...(launchOptions.args || []),
                '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
            ]
        });
    },
    _offlineNetwork: [async ({ context, baseURL, localFixtureOrigin }, use) => {
        const localOrigins = new Set([new URL(baseURL).origin]);
        if (localFixtureOrigin) {
            const fixture = new URL(localFixtureOrigin);
            if (fixture.protocol !== 'http:' || fixture.hostname !== '127.0.0.1') {
                throw new Error('The additional fixture must use HTTP loopback.');
            }
            localOrigins.add(fixture.origin);
        }
        const unexpected = [];
        const isLocal = (value) => localOrigins.has(new URL(value, baseURL).origin);

        // APIRequestContext bypasses browser routing. Guard the direct request
        // methods used for local artifact checks as well as browser requests.
        const api = context.request;
        const originals = new Map();
        for (const method of ['fetch', 'get', 'post', 'put', 'patch', 'delete', 'head']) {
            const original = api[method];
            originals.set(method, original);
            api[method] = function localRequestOnly(input, ...args) {
                const url = typeof input === 'string' ? input : input.url();
                if (!isLocal(url)) {
                    throw new Error(`Offline browser fixture refused API request: ${url}`);
                }
                return original.call(this, input, ...args);
            };
        }

        await context.route('**/*', async (route) => {
            const request = route.request();
            const url = new URL(request.url());
            if (isLocal(url.href)) {
                await route.continue();
                return;
            }
            if (request.method() === 'GET' && url.protocol === 'https:') {
                if (url.hostname === 'fonts.googleapis.com' && request.resourceType() === 'stylesheet') {
                    await route.fulfill({ contentType: 'text/css', body: '/* Offline font fallback. */' });
                    return;
                }
                if (['img.youtube.com', 'i.ytimg.com'].includes(url.hostname) && request.resourceType() === 'image') {
                    await route.fulfill({
                        contentType: 'image/svg+xml',
                        body: '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="#18232b"/></svg>'
                    });
                    return;
                }
                if ((url.hostname === 'embed.music.apple.com' || (
                    ['www.youtube.com', 'www.youtube-nocookie.com'].includes(url.hostname) && url.pathname.startsWith('/embed/')
                )) && request.resourceType() === 'document') {
                    await route.fulfill({
                        contentType: 'text/html',
                        body: '<!doctype html><html lang="en"><title>Offline media fixture</title><body>Provider playback is not exercised by this test.</body></html>'
                    });
                    return;
                }
            }
            unexpected.push(`${request.method()} ${url.origin}${url.pathname}`);
            await route.abort('blockedbyclient');
        });
        await context.routeWebSocket('**/*', (socket) => socket.close());

        try {
            await use();
        } finally {
            // The Pages subpath tests proxy assets with page.route(). Their
            // handlers can still be fetching when the last UI assertion passes.
            // Drain them while the context's offline policy is still active.
            await Promise.all(context.pages().map(page => page.unrouteAll({ behavior: 'wait' })));
            // Let local worker-proxy requests finish before the context/API client closes.
            await context.unrouteAll({ behavior: 'wait' });
            for (const [method, original] of originals) api[method] = original;
            expect(unexpected, 'No unexpected external network requests').toEqual([]);
        }
    }, { auto: true }]
});

// The phone hand shows one page of cards at a time, so a card can be in the
// hand and still be off-screen. Page to it the way a player does before a tap.
async function showHandCard(page, card) {
    if (await card.isVisible()) return;
    const previous = page.getByRole('button', { name: 'Previous cards' });
    const next = page.getByRole('button', { name: 'Next cards' });
    for (let taps = 0; taps < 8 && await previous.isEnabled(); taps++) await previous.tap();
    for (let taps = 0; taps < 8 && !(await card.isVisible()); taps++) await next.tap();
    await expect(card).toBeVisible();
}

module.exports = { test, expect, showHandCard };
