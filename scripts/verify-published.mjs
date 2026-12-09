import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAD_DAD = 'https://raddadband.com/';
const PAGES = 'https://rupret007.github.io/RadDadSite/';
const STALEMATE = 'https://stalemate.band/';
const HANG_OUT = 'https://stalemate-hangout-demo.jeffstory007.workers.dev';
const GAMES = [
    'chess', 'turdspades', 'turdanoid', 'crapeights', 'turdrummy',
    'turdjack', 'turdtris', 'turdomania', 'turdrush'
];
const DOCUMENTS = [
    'index.html', 'play/index.html', 'play/neon-arkanoid.html',
    ...GAMES.map(game => 'play/' + (game === 'turdanoid' ? 'TurdAnoid' : game) + '.html')
];
const ROOT = new URL('../', import.meta.url);

const EDGE_BEACON = /<script\b(?=[^>]*\ssrc="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\/v[a-f\d]+")(?=[^>]*\sdata-cf-beacon=)[^>]*><\/script>(?:\r?\n)?(?=<\/body>)/gi;
const EDGE_CHALLENGE = /<script>\(function\(\)\{function c\(\)\{[^<\r\n]+__CF\$cv\$params[^<\r\n]+<\/script>(?=<\/body>)/g;

function digest(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

// The legacy Cloudflare proxy rewrites the booking email and appends its own
// challenge script. Compare every other byte of the band's authored HTML.
export function normalizeRadDadHtml(html) {
    return html
        // The challenge and analytics beacon can arrive in either order.
        .replace(EDGE_CHALLENGE, '')
        .replace(EDGE_BEACON, '')
        .replace(EDGE_CHALLENGE, '')
        .replace(/<script data-cfasync="false" src="\/cdn-cgi\/scripts\/[a-f0-9]+\/cloudflare-static\/email-decode\.min\.js"><\/script>/g, '')
        .replace(/(<a class="button button--primary" data-analytics-action="booking-email-click" href=")(?:mailto:[^"]+|\/cdn-cgi\/l\/email-protection#[a-f0-9]+)"/g, '$1[booking email]"')
        .replace(/<span class="contact-email">(?:[^<]*|<a href="\/cdn-cgi\/l\/email-protection" class="__cf_email__" data-cfemail="[a-f0-9]+">\[email&#160;protected\]<\/a>)<\/span>/g, '<span class="contact-email">[booking email]</span>');
}

export function linkedAssets(html, document) {
    const assets = new Set();
    const page = new URL(document, RAD_DAD);
    for (const [, ref] of html.matchAll(/<(?:script|link)\b[^>]*?(?:\ssrc|\shref)="([^"]+)"/gi)) {
        const url = new URL(ref.replaceAll('&amp;', '&'), page);
        if (url.origin !== page.origin || !/^\/(?:play\/)?[a-z\d][a-z\d/_.-]*\.(?:css|m?js)$/i.test(url.pathname)) continue;
        assets.add(url.pathname.slice(1) + url.search);
    }
    return assets;
}

export async function buildManifest(root = ROOT) {
    const entries = [];
    const assets = new Set();
    for (const file of DOCUMENTS) {
        const html = await readFile(new URL(file, root), 'utf8');
        entries.push({
            path: file.endsWith('index.html') ? file.slice(0, -'index.html'.length) : file,
            sha: digest(html),
            edgeSha: digest(normalizeRadDadHtml(html))
        });
        for (const asset of linkedAssets(html, file)) assets.add(asset);
    }
    for (const path of [...assets].sort()) {
        const file = await readFile(new URL(path.split('?')[0], root));
        entries.push({ path, sha: digest(file) });
    }
    return entries;
}

async function get(url, fetchResource, timeoutMs = 8000) {
    const response = await fetchResource(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'user-agent': 'RadDadSite published-site verifier' }
    });
    if (response.status !== 200) throw new Error(String(url) + ' returned HTTP ' + response.status);
    return Buffer.from(await response.arrayBuffer());
}

export async function verifyOrigin(base, manifest, fetchResource = fetch, deadline = Infinity) {
    for (const entry of manifest) {
        const url = new URL(entry.path, base);
        try {
            const bytes = await get(url, fetchResource, Math.min(8000, Math.max(1, deadline - Date.now())));
            const edgeHtml = base === RAD_DAD && entry.edgeSha;
            const actual = digest(edgeHtml ? normalizeRadDadHtml(bytes.toString('utf8')) : bytes);
            const expected = edgeHtml ? entry.edgeSha : entry.sha;
            if (actual !== expected) {
                throw new Error('bytes differ from the reviewed file (expected ' +
                    expected.slice(0, 12) + ', received ' + actual.slice(0, 12) + ')');
            }
        } catch (error) {
            throw new Error(String(url) + ' — ' + error.message);
        }
    }
}

function anchors(html) {
    return Array.from(html.replace(/<!--[\s\S]*?-->/g, '')
        .matchAll(/<a\b[^>]*\shref="([^"]+)"[^>]*>/gi), ([, href]) => href.replaceAll('&amp;', '&'));
}

export function verifyPicker(html, brand, bandSite) {
    const cards = [...html.matchAll(/<li data-game="([a-z\d]+)"[^>]*>([\s\S]*?)<\/li>/g)];
    if (!/<h1>\s*Multiplayer Arcade\s*<\/h1>/.test(html) || cards.length !== GAMES.length ||
        new Set(cards.map(([, game]) => game)).size !== GAMES.length ||
        cards.some(([, game, card]) => !GAMES.includes(game) || !anchors(card).includes('/multiplayer/?table=' + game + '&via=' + brand))) {
        throw new Error('The shared multiplayer picker is missing an expected game or branded game link for ' + brand + '.');
    }
    const back = new URL('play/#hub-games', bandSite).href;
    if (!anchors(html).includes(back)) throw new Error('The shared multiplayer picker has the wrong Arcade return link for ' + brand + '.');
}

export async function verifyHangOut({ fetchResource = fetch, radDadArcadeBase = RAD_DAD } = {}) {
    const entries = [
        { brand: 'rad-dad', arcadeBase: radDadArcadeBase, site: RAD_DAD },
        { brand: 'stalemate', arcadeBase: STALEMATE, site: STALEMATE }
    ];
    for (const { brand, arcadeBase, site } of entries) {
        const picker = HANG_OUT + '/multiplayer/?via=' + brand;
        const arcade = new URL('play/', arcadeBase);
        if (!anchors((await get(arcade, fetchResource)).toString('utf8')).includes(picker)) {
            throw new Error(String(arcade) + ' is missing its branded multiplayer link.');
        }
        verifyPicker((await get(picker, fetchResource)).toString('utf8'), brand, site);
    }
}

async function waitForPublication(origins, manifest, timeout) {
    const deadline = timeout ? Date.now() + timeout : Infinity;
    for (;;) {
        const outcomes = await Promise.allSettled(origins.map(base => verifyOrigin(base, manifest, fetch, deadline)));
        const failures = outcomes.filter(outcome => outcome.status === 'rejected').map(outcome => outcome.reason.message);
        if (failures.length === 0) return;
        const remaining = deadline - Date.now();
        if (!timeout || remaining <= 0) throw new Error(failures.join('\n'));
        console.log(failures.join('\n'));
        await sleep(Math.min(30_000, remaining));
    }
}

async function main() {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fileURLToPath(ROOT), encoding: 'utf8' }).trim();
    if (process.env.RAD_DAD_EXPECT_SITE_SHA && process.env.RAD_DAD_EXPECT_SITE_SHA !== sha) {
        throw new Error('Publication verification must run from the expected site commit.');
    }
    const pagesOnly = process.argv.includes('--pages-only');
    const origins = pagesOnly ? [PAGES] : [RAD_DAD, PAGES];
    const manifest = await buildManifest();
    console.log('Checking ' + manifest.length + ' public files against ' + sha);
    await waitForPublication(origins, manifest, process.argv.includes('--wait') ? 20 * 60_000 : 0);
    for (const origin of origins) console.log('Reviewed files match at ' + origin);
    await verifyHangOut({ radDadArcadeBase: pagesOnly ? PAGES : RAD_DAD });
    console.log('Both branded Arcade entrances and all nine multiplayer links passed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}
