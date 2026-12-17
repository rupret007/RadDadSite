// @vitest-environment node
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
let dir;

async function copyPages() {
    dir = await mkdtemp(join(tmpdir(), 'rad-dad-analytics-'));
    for (const file of htmlFiles) {
        const path = join(dir, file);
        await mkdir(dirname(path), { recursive: true });
        await copyFile(join(root, file), path);
    }
}

afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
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
        expect(html.includes('src="/site-analytics.js"'), file).toBe(content);
        expect(stripRadDadAnalytics(html), file).not.toContain(origin);
        expect(stripRadDadAnalytics(html), file).not.toContain('src="/site-analytics.js"');
    }
    await expect(addRadDadAnalytics(dir, origin)).rejects.toThrow();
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
