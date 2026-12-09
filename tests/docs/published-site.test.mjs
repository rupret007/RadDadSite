import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { buildManifest, linkedAssets, normalizeRadDadHtml, verifyHangOut, verifyOrigin, verifyPicker } from '../../scripts/verify-published.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const RAD_DAD = 'https://raddadband.com/';
const MIRROR = 'https://rupret007.github.io/RadDadSite/';
const SHARED = 'https://stalemate-hangout-demo.jeffstory007.workers.dev';
const GAMES = ['chess', 'turdspades', 'turdanoid', 'crapeights', 'turdrummy', 'turdjack', 'turdtris', 'turdomania', 'turdrush'];
const edgeFooter = '<script>(function(){function c(){var marker="window.__CF$cv$params";}c()})();</script>';

function picker(brand, site) {
    return '<h1>Multiplayer Arcade</h1><ul>' + GAMES.map(game =>
        '<li data-game="' + game + '"><a href="/multiplayer/?table=' + game + '&amp;via=' + brand + '">' + game + '</a></li>'
    ).join('') + '</ul><a href="' + site + 'play/#hub-games">Single-player games</a>';
}

test('compares authored text through the expected Cloudflare homepage rewrites', () => {
    const booking = '<a class="button button--primary" data-analytics-action="booking-email-click" href="';
    const source = '<h1>Rad Dad</h1>' + booking + 'mailto:booking@example.com">Book</a>' +
        '<span class="contact-email">booking@example.com</span></body>';
    const proxied = '<h1>Rad Dad</h1>' + booking + '/cdn-cgi/l/email-protection#abcd">Book</a>' +
        '<span class="contact-email"><a href="/cdn-cgi/l/email-protection" class="__cf_email__" data-cfemail="abcd">[email&#160;protected]</a></span>' +
        '<script data-cfasync="false" src="/cdn-cgi/scripts/a998/cloudflare-static/email-decode.min.js"></script>' +
        edgeFooter + '</body>';
    assert.equal(normalizeRadDadHtml(source), normalizeRadDadHtml(proxied));
    assert.notEqual(normalizeRadDadHtml(source), normalizeRadDadHtml(proxied.replace('Rad Dad', 'Old homepage')));
    assert.notEqual(normalizeRadDadHtml(source), normalizeRadDadHtml(proxied.replace('data-analytics-action', 'data-other')));
});

test('finds local first-level styles and scripts using their real cache pins', () => {
    const document = '<link href="../styles.css?v=a1" rel="stylesheet"><script defer src="assets/suite.js?v=a2"></script>' +
        '<script src="https://other.example/remote.js"></script><link href="art.png" rel="icon">';
    assert.deepEqual([...linkedAssets(document, 'play/index.html')], ['styles.css?v=a1', 'play/assets/suite.js?v=a2']);
});

test('builds the release manifest from the current site documents and their assets', async () => {
    const entries = await buildManifest();
    assert.ok(entries.some(entry => entry.path === '' && entry.edgeSha));
    assert.ok(entries.some(entry => entry.path === 'play/TurdAnoid.html'));
    assert.ok(entries.some(entry => /^play\/assets\/raddad-arcade\.css\?v=[a-f\d]+$/.test(entry.path) && !entry.edgeSha));
    assert.equal(new Set(entries.map(entry => entry.path)).size, entries.length);
});

test('checks the pinned asset on the Pages project path and reports stale bytes', async () => {
    const path = 'play/assets/suite.js?v=a2';
    const manifest = [{ path, sha: sha('reviewed JS') }];
    const fetchOk = async (url, options) => {
        assert.equal(String(url), MIRROR + path);
        assert.equal(options.redirect, 'manual');
        return new Response('reviewed JS');
    };
    await verifyOrigin(MIRROR, manifest, fetchOk);
    await assert.rejects(verifyOrigin(MIRROR, manifest, async () => new Response('old JS')), /suite\.js\?v=a2.*bytes differ/);
});

test('checks the same HTML differently at the Cloudflare domain and on Pages', async () => {
    const html = '<h1>Fresh release</h1></body>';
    const beacon = '<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/vabcdef" ' +
        'integrity="sha512-example" data-cf-beacon=\'{"version":"test"}\' crossorigin="anonymous"></script>\n';
    const onlyEdge = '<h1>Fresh release</h1>' + edgeFooter + beacon + '</body>';
    assert.notEqual(normalizeRadDadHtml(onlyEdge.replace('static.cloudflareinsights.com', 'other.example')), html);
    const manifest = [{ path: 'play/', sha: sha(html), edgeSha: sha(html) }];
    await verifyOrigin(RAD_DAD, manifest, async () => new Response(onlyEdge));
    await verifyOrigin(RAD_DAD, manifest, async () => new Response('<h1>Fresh release</h1>' + beacon + edgeFooter + '</body>'));
    await assert.rejects(verifyOrigin(MIRROR, manifest, async () => new Response(onlyEdge)), /bytes differ/);
    await assert.rejects(verifyOrigin(RAD_DAD, manifest, async () => Response.redirect('https://other.example')),
        /raddadband\.com\/play\/.*HTTP 302/);
});

test('rejects duplicated, missing or wrongly branded multiplayer cards and a wrong Arcade return', () => {
    const fresh = picker('rad-dad', RAD_DAD);
    verifyPicker(fresh, 'rad-dad', RAD_DAD);
    assert.throws(() => verifyPicker(fresh.replace('data-game="turdomania"', 'data-game="chess"'), 'rad-dad', RAD_DAD), /expected game/);
    assert.throws(() => verifyPicker(fresh.replace(/<li data-game="chess".*?<\/li>/, ''), 'rad-dad', RAD_DAD), /expected game/);
    assert.throws(() => verifyPicker(fresh.replace('table=chess&amp;via=rad-dad', 'table=chess&amp;via=stalemate'), 'rad-dad', RAD_DAD), /branded game link/);
    assert.throws(() => verifyPicker(fresh.replace(RAD_DAD + 'play/', 'https://stalemate.band/play/'), 'rad-dad', RAD_DAD), /wrong Arcade return/);
});

test('checks both live link paths without entering rooms or following redirects', async () => {
    const stale = 'https://stalemate.band/';
    const radPicker = SHARED + '/multiplayer/?via=rad-dad';
    const stalePicker = SHARED + '/multiplayer/?via=stalemate';
    const bodies = new Map([
        [RAD_DAD + 'play/', '<a href="' + radPicker + '">Multiplayer</a>'],
        [stale + 'play/', '<a href="' + stalePicker + '">Multiplayer</a>'],
        [radPicker, picker('rad-dad', RAD_DAD)],
        [stalePicker, picker('stalemate', stale)]
    ]);
    const fetched = [];
    const fetchPublic = async (url, options) => {
        const target = String(url);
        assert.ok(bodies.has(target));
        assert.equal(options.method, undefined);
        assert.equal(options.redirect, 'manual');
        fetched.push(target);
        return new Response(bodies.get(target));
    };
    await verifyHangOut({ fetchResource: fetchPublic });
    assert.equal(fetched.length, 4);
    bodies.set(stale + 'play/', '<!-- <a href="' + stalePicker + '">Old Multiplayer</a> --><a href="' + radPicker + '">Multiplayer</a>');
    await assert.rejects(verifyHangOut({ fetchResource: fetchPublic }), /stalemate\.band\/play\/ is missing its branded multiplayer link/);
});

test('uses the Rad Dad Pages entrance in hosted mode and preserves the band-domain return', async () => {
    const radPicker = SHARED + '/multiplayer/?via=rad-dad';
    const stale = 'https://stalemate.band/';
    const stalePicker = SHARED + '/multiplayer/?via=stalemate';
    const bodies = new Map([
        [MIRROR + 'play/', '<a href="' + radPicker + '">Multiplayer</a>'],
        [radPicker, picker('rad-dad', RAD_DAD)],
        [stale + 'play/', '<a href="' + stalePicker + '">Multiplayer</a>'],
        [stalePicker, picker('stalemate', stale)]
    ]);
    await verifyHangOut({
        radDadArcadeBase: MIRROR,
        fetchResource: async url => {
            assert.ok(bodies.has(String(url)), String(url));
            return new Response(bodies.get(String(url)));
        }
    });
});
