// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { radDadAnalyticsOrigin, stripRadDadAnalytics } from '../../scripts/lib/site-analytics.mjs';

const script = readFileSync(new URL('../../site-analytics.js', import.meta.url), 'utf8');
const origin = 'https://rad-dad-test.goatcounter.com';
const windows = [];
afterEach(() => windows.splice(0).forEach(window => window.close()));

function visit({
    url = 'https://raddadband.com/?invite=private#secret',
    page = '/',
    referrer = 'https://example.org/path?secret=private#invite',
    visible = true,
    privacy = false,
    webdriver = false,
    doNotTrack = '0',
    blocked = false
} = {}) {
    const { window } = new JSDOM(`
        <script data-rad-dad-analytics="${origin}/count" data-page="${page}"></script>
        <button data-analytics-action="hangout-open"><span>Open Hang Out</span></button>
        <button data-analytics-action="private-name">Unapproved event</button>
        <a href="#contact" data-analytics-action="booking-nav">Book</a>
        <a href="mailto:rad.dad.band@gmail.com" data-analytics-action="booking-email-click">Email</a>
        <a href="tel:+12146970584" data-analytics-action="booking-call-click">Call</a>
        <a href="songbook/" data-analytics-action="songbook-open">Songbook</a>
        <a id="the-middle" data-analytics-action="wildflower-the-middle">Middle</a>
        <a id="linoleum" data-analytics-action="wildflower-linoleum"><span>Linoleum</span></a>
        <a data-analytics-action="wildflower-not-listed">Unlisted show</a>
        <form id="contact"><button type="submit">Send inquiry</button></form>
        <form id="arcade-score"><button type="submit">Save score</button></form>
    `, { url, referrer, runScripts: 'outside-only' });
    windows.push(window);
    const { document, performance } = window;
    const sent = vi.fn().mockResolvedValue({});
    if (blocked) sent.mockImplementation(() => { throw new Error('Blocked'); });
    window.fetch = sent;
    Object.defineProperties(document, {
        currentScript: { value: document.querySelector('script') },
        visibilityState: { get: () => visible ? 'visible' : 'hidden' }
    });
    Object.defineProperties(window.navigator, {
        globalPrivacyControl: { value: privacy },
        webdriver: { value: webdriver },
        doNotTrack: { value: doNotTrack }
    });
    let time = 0;
    let timer;
    vi.spyOn(performance, 'now').mockImplementation(() => time);
    window.setTimeout = (callback, wait) => { timer = { callback, at: time + wait }; };
    window.clearTimeout = () => { timer = undefined; };
    window.eval(script);
    return {
        sent,
        document,
        advance: ms => {
            time += ms;
            if (timer && time >= timer.at) timer.callback();
        },
        setVisible: next => {
            visible = next;
            document.dispatchEvent(new window.Event('visibilitychange'));
        }
    };
}

function payloads(sent) {
    return sent.mock.calls.map(([url]) => Object.fromEntries(url.searchParams));
}

describe('Rad Dad traffic reporting', () => {
    it('requires a separate GoatCounter site code, with analytics off when unset', () => {
        expect(radDadAnalyticsOrigin(undefined)).toBe('');
        expect(radDadAnalyticsOrigin('')).toBe('');
        expect(radDadAnalyticsOrigin('rad-dad-test')).toBe(origin);
        for (const site of ['stalemate', 'stalemateband', 'a.invalid', 'https://rad-dad-test.goatcounter.com', 'test\" onerror=\"x', '-bad']) {
            expect(() => radDadAnalyticsOrigin(site)).toThrow('separate Rad Dad GoatCounter');
        }
    });

    it.each(['raddadband.com', 'www.raddadband.com'])('tracks canonical paths and keeps both aliases internal on %s', host => {
        for (const [path, page] of [['/', '/'], ['/index.html', '/'], ['/qr/', '/qr/'],
            ['/qr/index.html', '/qr/'], ['/play/index.html', '/play/'], ['/play/chess.html', '/play/chess.html']]) {
            for (const source of ['raddadband.com', 'www.raddadband.com']) {
                const { sent } = visit({
                    url: `https://${host}${path}?utm_source=instagram&utm_medium=bio&fbclid=private#contact`,
                    referrer: `https://${source}/?private=1`, page
                });
                expect(payloads(sent)).toEqual([{ p: page, q: '?utm_source=instagram&utm_medium=bio' }]);
            }
        }
    });

    it('keeps one set of listeners and the landing campaign across history changes and page restores', () => {
        const { sent, document, advance } = visit({ url: 'https://www.raddadband.com/?utm_campaign=rd_bio' });
        const win = document.defaultView;
        win.eval(script);
        win.history.replaceState(null, '', '/?utm_campaign=other#contact');
        win.dispatchEvent(new win.Event('pagehide'));
        win.dispatchEvent(new win.Event('pageshow'));
        document.querySelector('span').click();
        advance(30000);
        expect(payloads(sent)).toEqual([
            { p: '/', r: 'https://example.org', q: '?utm_campaign=rd_bio' },
            { p: 'hangout-open', e: '1', q: '?utm_campaign=rd_bio' },
            { p: 'engagement-home-30s', e: '1', q: '?utm_campaign=rd_bio' }
        ]);
    });

    it('discards malformed referrals and tolerates a synchronously blocked collector', () => {
        const { document, setVisible, sent, advance } = visit({ visible: false, blocked: true });
        Object.defineProperty(document, 'referrer', { value: 'not a URL' });
        setVisible(true);
        advance(30000);
        expect(payloads(sent)).toEqual([{ p: '/' }, { p: 'engagement-home-30s', e: '1' }]);
    });

    it('filters private or oversized values inside allowed keys and accepts a later safe value', () => {
        for (const rejected of ['fan@example.org', 'https://example.org/private', '//host/path', 'a\nb', 'promo\n', '  //host/path', 'x'.repeat(129)]) {
            const { sent } = visit({ url: 'https://www.raddadband.com/?utm_source=' +
                encodeURIComponent(rejected) + '&utm_source=ig&utm_content=' + encodeURIComponent(rejected) });
            expect(payloads(sent)[0].q).toBe('?utm_source=ig');
        }
    });

    it('tags every Arcade and Hang Out entry on home and QR without tracking the rules link', () => {
        for (const file of ['index.html', 'qr/index.html']) {
            const html = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
            const { window } = new JSDOM(html, { url: 'https://www.raddadband.com/' + file });
            windows.push(window);
            const links = [...window.document.links];
            const arcade = links.filter(a => a.pathname.startsWith('/play/'));
            const hangout = links.filter(a => a.hostname === 'stalemate-hangout-demo.jeffstory007.workers.dev');
            expect(arcade.length).toBeGreaterThan(0);
            expect(hangout.length).toBeGreaterThan(0);
            for (const a of arcade) expect(a.dataset.analyticsAction, a.href).toBe('arcade-open');
            for (const a of hangout) {
                expect(a.dataset.analyticsAction, a.href).toBe(a.pathname === '/beta/privacy' ? undefined : 'hangout-open');
            }
        }
    });

    it('counts a fixed page and one fixed click without sending URLs, identifiers or duplicate actions', () => {
        const { sent, document } = visit();
        document.querySelector('span').click();
        document.querySelector('span').click();
        document.querySelector('[data-analytics-action="private-name"]').click();
        expect(payloads(sent)).toEqual([{ p: '/', r: 'https://example.org' }, { p: 'hangout-open', e: '1' }]);
        for (const [url, options] of sent.mock.calls) {
            expect(url.origin + url.pathname).toBe(origin + '/count');
            expect(options).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true });
        }
    });

    it('loads harmlessly when evaluated without a browser', () => {
        expect(() => runInNewContext(script, {})).not.toThrow();
    });

    it('omits IP addresses and local device names from pageview referrals', () => {
        for (const origin of ['https://ts.net', 'https://ts.net.example.org']) {
            expect(payloads(visit({ referrer: origin + '/shows' }).sent)).toEqual([{ p: '/', r: origin }]);
        }
        for (const referrer of [
            'http://192.0.2.10:8080/rehearsal', 'https://[2001:db8::1]/show',
            'http://localhost:4173/', 'http://rehearsal/', 'https://stage.local./',
            'http://mixer.home.arpa/', 'http://band.internal/', 'http://preview.lan/',
            'https://piano.fixtureband.ts.net:8443/room', 'https://DESK.FixtureBand.TS.NET./'
        ]) expect(payloads(visit({ referrer }).sent)).toEqual([{ p: '/' }]);
    });

    it('counts visible time once per milestone and pauses for hidden tabs', () => {
        const { sent, advance, setVisible } = visit({ url: 'https://raddadband.com/play/index.html', page: '/play/', visible: false });
        expect(sent).not.toHaveBeenCalled();
        advance(600_000);
        setVisible(true);
        advance(15_000);
        setVisible(false);
        advance(600_000);
        expect(payloads(sent)).toEqual([{ p: '/play/', r: 'https://example.org' }]);
        setVisible(true);
        advance(15_000);
        advance(90_000);
        advance(180_000);
        setVisible(false);
        setVisible(true);
        advance(600_000);
        expect(payloads(sent)).toEqual([
            { p: '/play/', r: 'https://example.org' },
            { p: 'engagement-arcade-30s', e: '1' },
            { p: 'engagement-arcade-120s', e: '1' },
            { p: 'engagement-arcade-300s', e: '1' }
        ]);
    });

    it('forwards only allowlisted campaign parameters and keeps the canonical path', () => {
        const { sent } = visit({
            url: 'https://raddadband.com/?utm_content=hero+spot&email=fan%40example.com&utm_source=ig&fbclid=abc&utm_campaign=rockin%26roll&utm_medium=social&utm_term=secret#the-middle'
        });
        expect(payloads(sent)).toEqual([{
            p: '/',
            q: '?utm_source=ig&utm_medium=social&utm_campaign=rockin%26roll&utm_content=hero%20spot',
            r: 'https://example.org'
        }]);
        const raw = sent.mock.calls.map(([url]) => String(url)).join('\n');
        expect(raw).not.toMatch(/email|fbclid|utm_term|fan@|the-middle|secret/);
        const campaign = new URLSearchParams(payloads(sent)[0].q);
        expect(campaign.get('utm_source')).toBe('ig');
        expect(campaign.get('utm_medium')).toBe('social');
        expect(campaign.get('utm_campaign')).toBe('rockin&roll');
        expect(campaign.get('utm_content')).toBe('hero spot');
    });

    it('reads campaign parameters that sit before a deep anchor', () => {
        for (const hash of ['#the-middle', '#all-the-small-things', '#she', '#contact']) {
            const { sent } = visit({
                url: `https://raddadband.com/?utm_source=poster&token=session-secret&utm_medium=print${hash}`
            });
            expect(payloads(sent), hash).toEqual([{
                p: '/',
                q: '?utm_source=poster&utm_medium=print',
                r: 'https://example.org'
            }]);
            expect(String(sent.mock.calls[0][0]), hash).not.toMatch(/session-secret|token|the-middle|all-the-small-things|#she|#contact/);
        }
    });

    it('omits q when every parameter is outside the allowlist', () => {
        const { sent } = visit({
            url: 'https://raddadband.com/?fbclid=abc&email=fan%40example.com&utm_term=punk&gclid=1&ref=friend#contact'
        });
        expect(payloads(sent)).toEqual([{ p: '/', r: 'https://example.org' }]);
        expect(String(sent.mock.calls[0][0])).not.toMatch(/fbclid|email|utm_term|gclid|ref=|fan@|friend|contact/);
    });

    it('keeps the first non-empty campaign value and ignores blank or broken parameters', () => {
        const { sent } = visit({
            url: 'https://raddadband.com/?utm_source=&utm_source=first&utm_source=second&utm_medium=%&utm_campaign=%20%20&utm_content=bio'
        });
        expect(payloads(sent)[0].q).toBe('?utm_source=first&utm_content=bio');
    });

    it('normalizes campaign names and attaches the same query to booking, performance, and Songbook events', () => {
        const { sent, document } = visit({
            url: 'https://raddadband.com/?UTM_Source=IG&Utm_Medium=Social&utm_campaign=Rockin&utm_content=Hero&email=fan%40example.com#contact'
        });
        document.querySelector('[data-analytics-action="booking-nav"]').click();
        document.querySelector('[data-analytics-action="booking-email-click"]').click();
        document.querySelector('[data-analytics-action="booking-call-click"]').click();
        document.querySelector('#contact').dispatchEvent(new document.defaultView.Event('submit', { bubbles: true, cancelable: true }));
        document.querySelector('#arcade-score').dispatchEvent(new document.defaultView.Event('submit', { bubbles: true, cancelable: true }));
        document.querySelector('#linoleum span').click();
        document.querySelector('[data-analytics-action="songbook-open"]').click();
        document.querySelector('[data-analytics-action="wildflower-not-listed"]').click();
        document.querySelector('[data-analytics-action="booking-email-click"]').click();
        const query = '?utm_source=IG&utm_medium=Social&utm_campaign=Rockin&utm_content=Hero';
        expect(payloads(sent).map(payload => payload.p)).toEqual([
            '/', 'booking-nav', 'booking-email-click', 'booking-call-click', 'booking-inquiry-submit',
            'wildflower-linoleum', 'songbook-open'
        ]);
        for (const payload of payloads(sent)) {
            expect(payload.q).toBe(query);
            expect(payload.p === '/' ? payload.r : payload.e).toBe(payload.p === '/' ? 'https://example.org' : '1');
        }
        expect(sent.mock.calls.map(([url]) => decodeURIComponent(String(url))).join('\n')).not.toMatch(/fan@example\.com|email=/);
    });

    it('keeps Songbook and Wildflower entry points, with booking taps separate from inquiries', () => {
        const home = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
        const qr = readFileSync(new URL('../../qr/index.html', import.meta.url), 'utf8');
        expect(home.match(/href="songbook\/"/g)).toHaveLength(3);
        expect(home).not.toMatch(/rad-dad-songbook\.jeffstory007\.chatgpt\.site/);
        for (const id of ['the-middle', 'all-the-small-things', 'she', 'linoleum', 'tomorrows-another-day']) {
            expect(home, id).toContain(`id="${id}"`);
            expect(home, id).toContain(`data-analytics-action="wildflower-${id}"`);
            expect(qr, id).toContain(`id="${id}"`);
            expect(qr, id).toContain(`data-analytics-action="wildflower-${id}"`);
        }
        expect(home).toContain('data-analytics-action="booking-nav"');
        expect(home).toContain('data-analytics-action="booking-email-click"');
        expect(home).toContain('data-analytics-action="booking-call-click"');
        expect(home).toContain('data-analytics-action="songbook-open"');
        expect(qr).toContain('data-analytics-action="booking-nav"');
        expect(qr).not.toMatch(/href\s*=\s*["'](?:\/|(?:\.{1,2}\/)+)?songbook/i);
    });

    it('removes a stamped Songbook endpoint when building a preview', () => {
        const html = '<html lang="en" data-rad-dad-analytics="https://rad-dad-test.goatcounter.com/count"><head></head>';
        expect(stripRadDadAnalytics(html)).toBe('<html lang="en"><head></head>');
        expect(stripRadDadAnalytics(html)).not.toContain('goatcounter');
    });

    it('skips previews, unapproved routes and browsers with Global Privacy Control enabled', () => {
        for (const config of [
            { url: 'https://rad-dad-design-preview.jeffstory007.chatgpt.site/' },
            { url: 'https://raddadband.com/private/example' },
            { url: 'https://raddadband.com/tap/' },
            { url: 'https://www.raddadband.com.evil.example/' },
            { url: 'https://preview.raddadband.com/' },
            { url: 'http://www.raddadband.com/' },
            { url: 'https://raddadband.com:8443/' },
            { url: 'https://raddadband.com/play/hub.html', page: '/play/hub.html' },
            { url: 'https://www.raddadband.com/', webdriver: true },
            { url: 'https://www.raddadband.com/', doNotTrack: '1' },
            { url: 'https://www.raddadband.com/', privacy: true },
            { privacy: true }
        ]) expect(visit(config).sent).not.toHaveBeenCalled();
    });
});

it('counts a medley click once without the video URL or visitor data', () => {
    const { sent, document } = visit();
    const action = document.createElement('button');
    action.dataset.analyticsAction = 'christmas-medley';
    action.textContent = 'Private fixture';
    document.body.appendChild(action);
    action.click();
    action.click();
    expect(payloads(sent)).toEqual([
        { p: '/', r: 'https://example.org' },
        { p: 'christmas-medley', e: '1' }
    ]);
});
