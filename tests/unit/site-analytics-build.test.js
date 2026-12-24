// @vitest-environment node
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { JSDOM } from 'jsdom';
import { afterEach, expect, it, vi } from 'vitest';
import { CLIENT_SOURCE_PATHS } from '../../scripts/lib/production-artifact.mjs';
import { addRadDadAnalytics, radDadAnalyticsOrigin, stripRadDadAnalytics } from '../../scripts/lib/site-analytics.mjs';

const origin = radDadAnalyticsOrigin('raddad');
const root = join(import.meta.dirname, '../..');
const htmlFiles = CLIENT_SOURCE_PATHS.filter(path => path.endsWith('.html'));
const tracker = await readFile(join(root, 'site-analytics.js'), 'utf8');
const versionedSrc = 'site-analytics.js?v=' + createHash('sha256').update(tracker).digest('hex').slice(0, 16);
let dir;

async function copyPages() {
    dir = await mkdtemp(join(tmpdir(), 'rad-dad-analytics-'));
    await copyFile(join(root, 'site-analytics.js'), join(dir, 'site-analytics.js'));
    for (const file of htmlFiles) {
        const path = join(dir, file);
        await mkdir(dirname(path), { recursive: true });
        await copyFile(join(root, file), path);
    }
}

afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
});

it('pins the shared script to its contents on every checked-in public page', async () => {
    for (const file of htmlFiles) {
        const html = await readFile(join(root, file), 'utf8');
        const content = ['index.html', 'qr/index.html'].includes(file)
            || (/^play\/[^/]+\.html$/.test(file) && file !== 'play/hub.html');
        const sources = Array.from(html.matchAll(/src="([^"]*site-analytics\.js[^"]*)"/g), match => match[1]);
        for (const base of ['https://example.org/', 'https://example.org/RadDadSite/']) {
            const resolved = sources.map(src => new URL(src, new URL(file, base)).href);
            expect(resolved, file).toEqual(content ? [base + versionedSrc] : []);
        }
    }
});

it('inserts one collector on each content page, skips redirect shells and strips it for previews', async () => {
    await copyPages();
    await addRadDadAnalytics(dir, origin);
    for (const file of htmlFiles) {
        const html = await readFile(join(dir, file), 'utf8');
        const content = ['index.html', 'qr/index.html'].includes(file)
            || (/^play\/[^/]+\.html$/.test(file) && file !== 'play/hub.html');
        const stamped = content || file === 'songbook/index.html';
        expect(html.split('data-rad-dad-analytics="' + origin + '/count"').length - 1, file).toBe(stamped ? 1 : 0);
        const expected = file === 'index.html' ? versionedSrc : '../' + versionedSrc;
        expect(html.includes(`src="${expected}"`), file).toBe(content);
        expect(stripRadDadAnalytics(html), file).not.toContain(origin);
        expect(stripRadDadAnalytics(html), file).not.toMatch(/src\s*=\s*["'][^"']*site-analytics\.js/i);
    }
    const stampedHome = await readFile(join(dir, 'index.html'), 'utf8');
    await addRadDadAnalytics(dir, origin);
    expect(await readFile(join(dir, 'index.html'), 'utf8')).toBe(stampedHome);
});

it('keeps one checked-in Rad Dad collector and strips it when the build has analytics off', async () => {
    await copyPages();
    const watched = ['index.html', 'qr/index.html', 'play/index.html', 'play/turdtris.html', 'songbook/index.html', 'play/hub.html'];
    const before = Object.fromEntries(await Promise.all(watched.map(async file => [file, await readFile(join(dir, file), 'utf8')])));
    expect(before['index.html']).toContain(`data-rad-dad-analytics="${origin}/count" data-page="/"`);
    expect(before['qr/index.html']).toContain(`data-rad-dad-analytics="${origin}/count" data-page="/qr/"`);
    expect(before['play/index.html']).toContain(`data-rad-dad-analytics="${origin}/count" data-page="/play/"`);
    expect(before['play/turdtris.html']).toContain(`connect-src 'self' ${origin};`);
    expect(before['play/turdtris.html'].split(`data-rad-dad-analytics="${origin}/count"`).length - 1).toBe(1);
    expect(before['songbook/index.html']).toContain(`data-rad-dad-analytics="${origin}/count"`);
    expect(before['songbook/index.html']).not.toMatch(/src\s*=\s*["'][^"']*site-analytics\.js/i);
    expect(before['play/hub.html']).not.toContain('goatcounter');
    await addRadDadAnalytics(dir, origin);
    for (const file of watched) {
        expect(await readFile(join(dir, file), 'utf8'), file).toBe(before[file]);
    }
    await addRadDadAnalytics(dir, '');
    for (const file of ['index.html', 'qr/index.html', 'play/index.html', 'play/turdtris.html']) {
        const html = await readFile(join(dir, file), 'utf8');
        expect(html, file).not.toContain('goatcounter');
        expect(html, file).not.toContain('data-rad-dad-analytics');
        expect(html, file).not.toMatch(/src\s*=\s*["'][^"']*site-analytics\.js/i);
    }
    const songbook = await readFile(join(dir, 'songbook/index.html'), 'utf8');
    expect(songbook).toContain('<html lang="en">');
    expect(songbook).not.toContain('goatcounter');
    expect(songbook).not.toMatch(/src\s*=\s*["'][^"']*site-analytics\.js/i);
    const play = await readFile(join(dir, 'play/turdtris.html'), 'utf8');
    expect(play).toContain("connect-src 'self';");
    expect(play).not.toContain(origin);
});

it('replaces the checked-in collector with the configured site exactly once', async () => {
    await copyPages();
    const other = radDadAnalyticsOrigin('rad-dad-test');
    await addRadDadAnalytics(dir, other);
    await addRadDadAnalytics(dir, other);
    for (const [file, page] of [['index.html', '/'], ['qr/index.html', '/qr/'], ['play/turdtris.html', '/play/turdtris.html']]) {
        const html = await readFile(join(dir, file), 'utf8');
        expect(html, file).not.toContain('raddad.goatcounter.com');
        expect(html.split(`data-rad-dad-analytics="${other}/count" data-page="${page}"`).length - 1, file).toBe(1);
    }
    const play = await readFile(join(dir, 'play/turdtris.html'), 'utf8');
    expect(play.split(`connect-src 'self' ${other};`).length - 1).toBe(1);
    const songbook = await readFile(join(dir, 'songbook/index.html'), 'utf8');
    expect(songbook.split(`data-rad-dad-analytics="${other}/count"`).length - 1).toBe(1);
    expect(songbook).not.toMatch(/src\s*=\s*["'][^"']*site-analytics\.js/i);
    expect(songbook).not.toContain('raddad.goatcounter.com');
});

it('counts the raw mirror homepage once, including campaign clicks', async () => {
    const html = await readFile(join(root, 'index.html'), 'utf8');
    const { window } = new JSDOM(html, {
        url: 'https://raddadband.com/?utm_source=facebook&utm_medium=organic&utm_campaign=rd_middle_fb_org&fbclid=private#the-middle',
        referrer: 'https://www.facebook.com/people/Rad-Dad/61581475409339/',
        runScripts: 'outside-only',
        pretendToBeVisual: true
    });
    try {
        const doc = window.document;
        const collectors = [...doc.querySelectorAll('script[data-rad-dad-analytics]')];
        expect(collectors).toHaveLength(1);
        expect(collectors[0].getAttribute('src')).toBe(versionedSrc);
        Object.defineProperty(doc, 'currentScript', { value: collectors[0] });
        window.fetch = vi.fn().mockResolvedValue({});
        window.eval(tracker);
        expect(doc.documentElement.hasAttribute('data-rad-dad-counting')).toBe(true);
        doc.querySelector('#the-middle').click();
        doc.querySelector('a[href="https://music.amazon.com/tracks/B0FHPB9FN7"]').click();
        doc.querySelector('a[data-analytics-action="songbook-open"]').click();
        doc.querySelector('a[data-analytics-action="booking-nav"]').click();
        doc.querySelector('a[data-analytics-action="booking-email-click"]').click();
        doc.querySelector('a[data-analytics-action="booking-call-click"]').click();
        doc.querySelector('a[data-analytics-action="arcade-open"]').click();
        window.eval(tracker);
        doc.querySelector('#the-middle').click();
        const requests = window.fetch.mock.calls.map(([url]) => {
            expect(url.origin + url.pathname).toBe(`${origin}/count`);
            expect(String(url)).not.toMatch(/fbclid/);
            return Object.fromEntries(url.searchParams);
        });
        const q = '?utm_source=facebook&utm_medium=organic&utm_campaign=rd_middle_fb_org';
        expect(requests.map(request => request.p)).toEqual([
            '/', 'wildflower-the-middle', 'music-link-click', 'songbook-open',
            'booking-nav', 'booking-email-click', 'booking-call-click', 'arcade-open'
        ]);
        for (const request of requests) expect(request.q).toBe(q);
    } finally {
        window.close();
    }
});

it.each([
    ['play/index.html', '/play/'],
    ['play/turdtris.html', '/play/turdtris.html']
])('counts one raw %s pageview for the Turdtris campaign', async (file, page) => {
    const html = await readFile(join(root, file), 'utf8');
    expect(html).toContain(`connect-src 'self' ${origin};`);
    const { window } = new JSDOM(html, {
        url: `https://www.raddadband.com${page}?utm_campaign=rd_turdtris_fb_org&fbclid=private`,
        runScripts: 'outside-only',
        pretendToBeVisual: true
    });
    try {
        const doc = window.document;
        const collector = doc.querySelector('script[data-rad-dad-analytics]');
        expect(doc.querySelectorAll('script[data-rad-dad-analytics]')).toHaveLength(1);
        expect(collector.dataset.page).toBe(page);
        Object.defineProperty(doc, 'currentScript', { value: collector });
        window.fetch = vi.fn().mockResolvedValue({});
        window.eval(tracker);
        expect(doc.documentElement.hasAttribute('data-rad-dad-counting')).toBe(true);
        expect(window.fetch).toHaveBeenCalledTimes(1);
        const [url] = window.fetch.mock.calls[0];
        expect(url.origin + url.pathname).toBe(`${origin}/count`);
        expect(url.searchParams.get('p')).toBe(page);
        expect(url.searchParams.get('q')).toBe('?utm_campaign=rd_turdtris_fb_org');
        expect(String(url)).not.toMatch(/fbclid/);
    } finally {
        window.close();
    }
});

it.each(['https://raddadband.com', 'https://www.raddadband.com'])('uses the built collector and real booking link on %s', async host => {
    await copyPages();
    await addRadDadAnalytics(dir, origin);
    const html = await readFile(join(dir, 'index.html'), 'utf8');
    const { window } = new JSDOM(html, {
        url: host + '/?utm_campaign=rd_test&fbclid=private&utm_source=instagram&utm_medium=bio#contact',
        referrer: 'https://www.instagram.com/rad.dad.band/?secret=private',
        runScripts: 'outside-only',
        pretendToBeVisual: true
    });
    try {
        const doc = window.document;
        const collector = doc.querySelector('script[data-rad-dad-analytics]');
        Object.defineProperty(doc, 'currentScript', { value: collector });
        window.fetch = vi.fn().mockResolvedValue({});
        window.eval(tracker);
        doc.querySelector('a[data-analytics-action="booking-nav"]').click();
        const requests = window.fetch.mock.calls.map(([url]) => {
            expect(url.origin + url.pathname).toBe('https://raddad.goatcounter.com/count');
            return Object.fromEntries(url.searchParams);
        });
        const q = '?utm_source=instagram&utm_medium=bio&utm_campaign=rd_test';
        expect(requests).toEqual([{ p: '/', q, r: 'https://www.instagram.com' }, { p: 'booking-nav', e: '1', q }]);
    } finally {
        window.close();
    }
});

it('fails a configured build when the homepage cannot receive its tag', async () => {
    await copyPages();
    await writeFile(join(dir, 'index.html'), '<html><body>Missing head</body></html>');
    await expect(addRadDadAnalytics(dir, origin)).rejects.toThrow(/clean head.*index\.html/);
});
