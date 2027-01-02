// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);

async function page() {
    const html = await readFile(new URL('videos/index.html', root), 'utf8');
    return { html, doc: new JSDOM(html).window.document };
}

async function fileHash(relativePath) {
    const bytes = await readFile(new URL(relativePath, root));
    return createHash('sha256').update(bytes).digest('hex').slice(0, 16);
}

// The band's verified @RadDadBand YouTube IDs (confirmed via the channel's
// oEmbed metadata). Gng_bGLtojI is verified but intentionally not used on
// this page: it credits "Jeff Story | Acoustic", not a full-band Rad Dad
// performance, so including it in the Rad Dad live grid would mislabel it.
const VERIFIED_YOUTUBE_IDS = new Set([
    '4ReFoSZHL7o', '9Re_0wjIbfQ', 'GCy4nHIqV5k', 'iMrxzCQ7lVs',
    'e9mR2sgnJ00', 'PAqeRnmo-eA', 'Gng_bGLtojI'
]);

function youtubeIdsIn(doc) {
    const ids = [];
    for (const a of doc.querySelectorAll('a[href*="youtube.com/watch"]')) {
        ids.push(new URL(a.href).searchParams.get('v'));
    }
    return ids;
}

describe('the Videos page', () => {
    it('exists with the expected title, canonical URL and single h1', async () => {
        const { doc } = await page();
        expect(doc.title).toBe('Rad Dad | Watch Live Videos');
        expect(doc.querySelector('link[rel="canonical"]').href).toBe('https://raddadband.com/videos/');
        expect(doc.querySelectorAll('h1')).toHaveLength(1);
    });

    it('marks Videos current in its own primary nav without touching the homepage anchor contract', async () => {
        const { doc } = await page();
        const nav = doc.querySelector('nav.site-nav');
        const current = nav.querySelector('a[aria-current="page"]');
        expect(current.textContent.trim()).toBe('Videos');
        expect(current.getAttribute('href')).toBe('#videos');
        expect(nav.querySelectorAll('a[aria-current="page"]')).toHaveLength(1);
    });

    it('keeps a clearly labeled, non-linked placeholder for the unpublished Skullboy video', async () => {
        const { doc } = await page();
        const slot = doc.querySelector('#skullboy-rad-dad-show .video-card--placeholder');
        expect(slot).not.toBeNull();
        expect(slot.tagName).not.toBe('A');
        expect(slot.hasAttribute('href')).toBe(false);
        expect(slot.textContent).toContain('Skullboy Rad Dad Show');
        expect(slot.textContent).toMatch(/coming soon/i);
        expect(slot.querySelector('img')).toBeNull();
    });

    it('only ever references verified @RadDadBand YouTube IDs, never a fabricated one', async () => {
        const { doc } = await page();
        const ids = youtubeIdsIn(doc);
        expect(ids.length).toBeGreaterThan(0);
        for (const id of ids) expect(VERIFIED_YOUTUBE_IDS.has(id)).toBe(true);
        // The acoustic Jeff Story cover is verified but deliberately excluded (see docs/VIDEOS_TAB.md).
        expect(ids).not.toContain('Gng_bGLtojI');
        expect(doc.querySelector('[data-video-frame]').hasAttribute('src')).toBe(false);
    });

    it('offers the Wildflower covers plus On the Road Again, each opening the shared inline player', async () => {
        const { doc } = await page();
        const cards = [...doc.querySelectorAll('#videos .video-grid .video-card')];
        expect(cards.map(card => new URL(card.href).searchParams.get('v'))).toEqual([
            '4ReFoSZHL7o', '9Re_0wjIbfQ', 'GCy4nHIqV5k', 'iMrxzCQ7lVs', 'e9mR2sgnJ00', 'PAqeRnmo-eA'
        ]);
        expect(cards.every(card => card.hasAttribute('data-inline-video'))).toBe(true);
        expect(cards.every(card => card.target === '_blank')).toBe(true);
    });

    it('has a direct CTA to the @RadDadBand YouTube channel', async () => {
        const { doc } = await page();
        const ctas = [...doc.querySelectorAll('a[href="https://www.youtube.com/@RadDadBand"]')];
        expect(ctas.length).toBeGreaterThanOrEqual(1);
        expect(ctas.some(cta => cta.classList.contains('button'))).toBe(true);
        for (const cta of ctas) {
            expect(cta.target).toBe('_blank');
            expect(cta.rel.split(' ')).toEqual(expect.arrayContaining(['noopener', 'noreferrer']));
        }
    });

    it('never references a video file directly', async () => {
        const { html } = await page();
        expect(html).not.toMatch(/\.mp4/i);
    });

    it('links its stylesheets and scripts at their current content hash', async () => {
        const { doc } = await page();
        const sheets = [...doc.querySelectorAll('link[rel="stylesheet"]')]
            .map(link => link.getAttribute('href'))
            .filter(href => !href.startsWith('https://'));
        const scripts = [...doc.querySelectorAll('script[src]')]
            .map(script => script.getAttribute('src'))
            .filter(src => !src.startsWith('/'));
        expect(sheets).toEqual([
            `../styles.css?v=${await fileHash('styles.css')}`,
            `../qr/styles.css?v=${await fileHash('qr/styles.css')}`,
            `../raddad.css?v=${await fileHash('raddad.css')}`
        ]);
        expect(scripts).toEqual([
            `../live-video.js?v=${await fileHash('live-video.js')}`,
            `../script.js?v=${await fileHash('script.js')}`
        ]);
    });
});
