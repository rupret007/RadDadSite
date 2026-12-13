const fs = require('node:fs/promises');
const http = require('node:http');
const { once } = require('node:events');
const path = require('node:path');
const { Readable } = require('node:stream');
const { test: base, expect } = require('./fixtures');

const CALENDAR_PATH = '/assets/rad-dad-friends-guitars-growlers-2026.ics';
const FLYER_PATH = '/assets/rad-dad-friends-guitars-growlers-2026-v2-full.png';
const BEFORE_SHOW = new Date('2026-09-10T12:00:00-05:00');

// Let the browser follow actual HTTP redirects. Intercepted Playwright
// responses cannot model redirect chains in every browser.
const test = base.extend({
    missingWorkerAssets: [[], { option: true }],
    recoveryWorker: async ({ baseURL, missingWorkerAssets }, use) => {
        const source = await fs.readFile(path.resolve(__dirname, '../../worker/index.js'), 'utf8');
        const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
        const requests = [];
        const missing = new Set(missingWorkerAssets);
        let origin;
        const assets = {
            async fetch(request) {
                const url = new URL(request.url);
                if (url.origin !== origin) throw new Error('Worker fixture refused a nonlocal request.');
                if (missing.has(url.pathname)) return new Response('Missing fixture asset', { status: 404 });

                const target = new URL(baseURL);
                target.pathname = url.pathname;
                target.search = url.search;
                const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
                const response = await fetch(target, {
                    method: request.method,
                    headers: { accept: request.headers.get('accept') || '*/*' },
                    body: hasBody ? Buffer.from(await request.arrayBuffer()) : undefined,
                    redirect: 'manual'
                });
                const headers = new Headers(response.headers);
                for (const name of ['content-encoding', 'content-length', 'transfer-encoding']) headers.delete(name);
                return new Response(response.body, { status: response.status, headers });
            }
        };

        let fixtureError;
        const server = http.createServer(async (incoming, outgoing) => {
            try {
                const url = new URL(incoming.url, origin);
                if (url.origin !== origin) throw new Error('Worker fixture refused a nonlocal route.');
                const { method, headers } = incoming;
                requests.push({ url: url.href, method, headers });
                const hasBody = method !== 'GET' && method !== 'HEAD';
                const request = new Request(url, {
                    method, headers, body: hasBody ? Readable.toWeb(incoming) : undefined, duplex: 'half'
                });
                const response = await worker.fetch(request, { ASSETS: assets });
                outgoing.writeHead(response.status, Object.fromEntries(response.headers));
                outgoing.end(Buffer.from(await response.arrayBuffer()));
            } catch (error) {
                fixtureError = error;
                if (!outgoing.headersSent) outgoing.writeHead(500);
                outgoing.end();
            }
        });
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        origin = `http://127.0.0.1:${server.address().port}`;
        try {
            await use({ origin, requests });
            if (fixtureError) throw fixtureError;
        } finally {
            const closed = once(server, 'close');
            server.close();
            server.closeAllConnections();
            await closed;
        }
    },
    localFixtureOrigin: async ({ recoveryWorker }, use) => {
        await use(recoveryWorker?.origin ?? null);
    }
});

async function expectUsableHomepage(page, origin) {
    const location = new URL(page.url());
    expect(location.origin).toBe(origin);
    expect(location.pathname).toBe('/');
    expect(location.search).toBe('');
    expect(location.hash).toBe('');
    await expect(page.locator('#band-title')).toContainText('Rad Dad');
    await expect(page.locator('.band-hero__grid')).toHaveCSS('display', 'grid');
    await expect(page.locator('.header-socials a')).toHaveCount(3);
    await expect(page.locator('#home a[href="#watch"]')).toBeVisible();
    await expect(page.locator('#home a[href="#contact"]')).toBeVisible();
    const stylesheet = await page.request.get(`${origin}/qr/styles.css`);
    expect(stylesheet.ok()).toBe(true);
    expect(await stylesheet.text()).toContain('.band-hero');
    const calendar = await page.request.get(`${origin}${CALENDAR_PATH}`);
    expect(calendar.ok()).toBe(true);
    expect(await calendar.text()).toContain('BEGIN:VCALENDAR');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}

test('a stale nested link recovers to a working phone homepage without retaining private URL text', async ({ page, recoveryWorker }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(BEFORE_SHOW);
    const { origin, requests } = recoveryWorker;
    const response = await page.goto(`${origin}/past-show/details/?token=fixture-secret#private`);
    expect(response.status()).toBe(200);
    const original = response.request().redirectedFrom();
    expect(original).not.toBeNull();
    const redirect = await original.response();
    expect(redirect.status()).toBe(302);
    expect(redirect.headers()['location']).toBe(`${origin}/#`);
    expect(redirect.headers()['cache-control']).toBe('no-store');
    expect(redirect.headers()['referrer-policy']).toBe('no-referrer');
    await expectUsableHomepage(page, origin);
    await expect(page.locator('html')).not.toHaveAttribute('data-show-phase');
    expect(await page.evaluate(() => typeof window.RadDadShowState)).toBe('undefined');
    const loaded = requests.filter(request => request.url !== original.url());
    expect(loaded.some(request => new URL(request.url).pathname === '/styles.css')).toBe(true);
    expect(loaded.some(request => new URL(request.url).pathname === '/script.js')).toBe(true);
    for (const request of loaded) {
        expect(request.url).not.toContain('fixture-secret');
        expect(request.headers.referer || '').not.toContain('fixture-secret');
    }
});

test('the direct evergreen homepage works without worker interception', async ({ page, baseURL }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(BEFORE_SHOW);
    await page.goto('/');
    await expectUsableHomepage(page, new URL(baseURL).origin);
});

test.describe('worker recovery without JavaScript', () => {
    test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 844 } });

    test('a stale nested HTML link reaches usable cover-band content without JavaScript', async ({ page, recoveryWorker }) => {
        const { origin } = recoveryWorker;
        const response = await page.goto(`${origin}/past-show/details.html?token=fixture-secret#private`);
        expect(response.status()).toBe(200);
        await expectUsableHomepage(page, origin);
        await expect(page.locator('[data-show-share-action]')).toBeHidden();
    });
});

test('existing QR aliases still preserve their query and reach the canonical music page', async ({ page, recoveryWorker }) => {
    const { origin } = recoveryWorker;
    for (const alias of ['/tap', '/nfc/index.html', '/qr/index.html']) {
        const response = await page.goto(`${origin}${alias}?utm_source=fixture`);
        expect(response.status()).toBe(200);
        await expect(page).toHaveURL(`${origin}/qr/?utm_source=fixture`);
        await expect(page.locator('#song')).toBeVisible();
        await expect(page.locator('link[rel="stylesheet"][href^="styles.css"]')).toHaveCount(1);
    }
});

test('owner, reserved API and missing asset navigation keep their errors instead of recovering to a homepage', async ({ page, recoveryWorker }) => {
    const { origin } = recoveryWorker;
    for (const target of ['/show-control', '/SHOW-CONTROL/sets', '/api/fixture-missing', '/assets/fixture-missing.css', '/fixture-missing.js']) {
        const response = await page.goto(`${origin}${target}`);
        expect(response.status(), target).toBe(404);
        expect(response.request().redirectedFrom(), target).toBeNull();
        await expect(page).toHaveURL(`${origin}${target}`);
        await expect(page.locator('#show')).toHaveCount(0);
    }
});

test.describe('missing Worker assets', () => {
    const canonicalPaths = ['/', '/index.html', '/qr/'];
    test.use({ missingWorkerAssets: canonicalPaths });

    test('missing canonical pages cannot create a redirect loop', async ({ page, recoveryWorker: { origin } }) => {
        for (const target of canonicalPaths) {
            const response = await page.goto(`${origin}${target}`);
            expect(response.status(), target).toBe(404);
            expect(response.request().redirectedFrom(), target).toBeNull();
        }
    });
});

test('posting to a missing nested path cannot become a successful homepage navigation', async ({ page, recoveryWorker }) => {
    const { origin } = recoveryWorker;
    await page.goto(`${origin}/`);
    const result = await page.evaluate(async () => {
        const response = await fetch('/past-show/details/', {
            method: 'POST',
            headers: { accept: 'text/html' },
            body: 'synthetic browser fixture'
        });
        return { status: response.status, redirected: response.redirected, url: response.url };
    });
    expect(result.status).toBeGreaterThanOrEqual(400);
    expect(result.redirected).toBe(false);
    expect(result.url).toBe(`${origin}/past-show/details/`);
});
