// @vitest-environment node
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';

const html = readFileSync(new URL('../../songbook/index.html', import.meta.url), 'utf8');
const destination = 'https://rad-dad-songbook.jeffstory007.chatgpt.site/';

function openSongbook(url, { endpoint = '', referrer = '', webdriver = false, privacy = false } = {}) {
    const stripped = html.replace(/\sdata-rad-dad-analytics="[^"]*"/g, '');
    const page = endpoint
        ? stripped.replace('<html lang="en">', `<html lang="en" data-rad-dad-analytics="${endpoint}">`)
        : stripped;
    const virtualConsole = new VirtualConsole();
    const errors = [];
    virtualConsole.on('jsdomError', error => errors.push(error));
    const fetchCalls = [];
    const dom = new JSDOM(page, {
        url,
        ...(referrer ? { referrer } : {}),
        runScripts: 'dangerously',
        virtualConsole,
        beforeParse(window) {
            window.fetch = vi.fn((countUrl, options) => {
                fetchCalls.push({ url: String(countUrl), options });
                return Promise.resolve({});
            });
            if (webdriver) Object.defineProperty(window.navigator, 'webdriver', { value: true });
            if (privacy) Object.defineProperty(window.navigator, 'globalPrivacyControl', { value: true });
        }
    });
    return { dom, errors, fetchCalls, window: dom.window };
}

function refreshUrl(dom) {
    const meta = [...dom.window.document.querySelectorAll('meta[http-equiv="refresh"]')]
        .map(node => node.getAttribute('content'))
        .find(content => content && content.includes('url='));
    expect(meta).toBeTruthy();
    return meta.slice(meta.indexOf('url=') + 4);
}

describe('Songbook redirect', () => {
    it('keeps allowlisted campaign parameters that appear before a fragment', () => {
        const { dom, errors, fetchCalls } = openSongbook(
            'https://raddadband.com/songbook/?utm_content=hero+spot&email=fan%40example.com&utm_source=ig&fbclid=abc&utm_campaign=rockin%26roll&utm_medium=social&utm_term=secret#the-middle'
        );
        const landed = new URL(refreshUrl(dom));
        expect(landed.origin + landed.pathname).toBe(destination);
        expect(landed.searchParams.get('utm_source')).toBe('ig');
        expect(landed.searchParams.get('utm_medium')).toBe('social');
        expect(landed.searchParams.get('utm_campaign')).toBe('rockin&roll');
        expect(landed.searchParams.get('utm_content')).toBe('hero spot');
        expect(landed.search).not.toMatch(/email|fbclid|utm_term|fan@|the-middle/);
        expect(landed.hash).toBe('');
        expect(fetchCalls).toEqual([]);
        expect(errors.some(error => /not implemented: navigation/i.test(String(error)))).toBe(true);
        dom.window.close();
    });

    it('drops a query that has no allowlisted campaign parameter', () => {
        const { dom, fetchCalls } = openSongbook('https://raddadband.com/songbook/?source=shortcut-test&gclid=1#example');
        expect(refreshUrl(dom)).toBe(destination);
        expect(fetchCalls).toEqual([]);
        dom.window.close();
    });

    it('counts a direct tagged visit before redirecting and skips a same-origin click', () => {
        const endpoint = 'https://rad-dad-test.goatcounter.com/count';
        const direct = openSongbook(
            'https://raddadband.com/songbook/?utm_source=ig&fbclid=abc&utm_medium=social#she',
            { endpoint, referrer: 'https://example.org/post?secret=1' }
        );
        expect(direct.fetchCalls).toHaveLength(1);
        const count = new URL(direct.fetchCalls[0].url);
        expect(count.origin + count.pathname).toBe(endpoint);
        expect(count.searchParams.get('p')).toBe('songbook-open');
        expect(count.searchParams.get('e')).toBe('1');
        expect(count.searchParams.get('q')).toBe('?utm_source=ig&utm_medium=social');
        expect(direct.fetchCalls[0].url).not.toMatch(/fbclid|secret|#she/);
        expect(direct.fetchCalls[0].options).toMatchObject({
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            keepalive: true
        });
        direct.window.close();

        const fromHome = openSongbook(
            'https://raddadband.com/songbook/?utm_source=ig',
            { endpoint, referrer: 'https://raddadband.com/?utm_source=ig' }
        );
        expect(fromHome.fetchCalls).toEqual([]);
        expect(new URL(refreshUrl(fromHome.dom)).searchParams.get('utm_source')).toBe('ig');
        fromHome.window.close();

        const automated = openSongbook('https://raddadband.com/songbook/?utm_source=ig', { endpoint, webdriver: true });
        expect(automated.fetchCalls).toEqual([]);
        automated.window.close();

        const optedOut = openSongbook('https://raddadband.com/songbook/?utm_source=ig', { endpoint, privacy: true });
        expect(optedOut.fetchCalls).toEqual([]);
        optedOut.window.close();
    });

    it('counts direct visits on either host once and ignores referrals from either band alias', () => {
        const endpoint = 'https://rad-dad-test.goatcounter.com/count';
        for (const host of ['raddadband.com', 'www.raddadband.com']) {
            for (const source of ['', 'https://raddadband.com/', 'https://www.raddadband.com/']) {
                const result = openSongbook(`https://${host}/songbook/?utm_campaign=rd_bio&utm_source=fan%40example.net&utm_medium=%2F%2Fbad&utm_content=a%00b`,
                    { endpoint, referrer: source });
                expect(refreshUrl(result.dom)).toBe(destination + '?utm_campaign=rd_bio');
                expect(result.fetchCalls).toHaveLength(source ? 0 : 1);
                if (!source) expect(new URL(result.fetchCalls[0].url).searchParams.get('q')).toBe('?utm_campaign=rd_bio');
                result.window.close();
            }
        }
    });

    it('still redirects on previews and lookalike origins without sending counts', () => {
        for (const base of ['https://www.raddadband.com.invalid', 'http://www.raddadband.com', 'https://preview.raddadband.com']) {
            const result = openSongbook(base + '/songbook/?utm_content=' + 'z'.repeat(129),
                { endpoint: 'https://rad-dad-test.goatcounter.com/count' });
            expect(result.fetchCalls).toEqual([]);
            expect(refreshUrl(result.dom)).toBe(destination);
            result.window.close();
        }
    });

    it('counts one direct visit from the checked-in Rad Dad collector', () => {
        expect(html.match(/data-rad-dad-analytics="https:\/\/raddad\.goatcounter\.com\/count"/g)).toHaveLength(1);
        const virtualConsole = new VirtualConsole();
        const fetchCalls = [];
        const dom = new JSDOM(html, {
            url: 'https://www.raddadband.com/songbook/?utm_campaign=rd_songbook_fb_org&fbclid=private#she',
            referrer: 'https://www.facebook.com/people/Rad-Dad/61581475409339/',
            runScripts: 'dangerously',
            virtualConsole,
            beforeParse(window) {
                window.fetch = vi.fn(countUrl => {
                    fetchCalls.push(String(countUrl));
                    return Promise.resolve({});
                });
            }
        });
        expect(fetchCalls).toHaveLength(1);
        const count = new URL(fetchCalls[0]);
        expect(count.origin + count.pathname).toBe('https://raddad.goatcounter.com/count');
        expect(count.searchParams.get('p')).toBe('songbook-open');
        expect(count.searchParams.get('e')).toBe('1');
        expect(count.searchParams.get('q')).toBe('?utm_campaign=rd_songbook_fb_org');
        expect(fetchCalls[0]).not.toMatch(/fbclid|#she/);
        dom.window.close();
    });

    it('still offers the clean continue link when JavaScript has not rewritten it', () => {
        expect(html).toContain(`<noscript>`);
        expect(html).toContain(`content="0; url=${destination}"`);
        expect(html).toContain('data-songbook-continue');
        expect(html).toContain(`href="${destination}"`);
        expect(html).toContain('name="referrer" content="no-referrer"');
    });
});
