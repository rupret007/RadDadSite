import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CLIENT_SOURCE_PATHS } from './production-artifact.mjs';

export function radDadAnalyticsOrigin(site) {
    if (!site) return '';
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(site) || ['stalemate', 'stalemateband'].includes(site)) {
        throw new Error('RAD_DAD_GOATCOUNTER_SITE must be a separate Rad Dad GoatCounter site code.');
    }
    return `https://${site}.goatcounter.com`;
}

// The legacy hub immediately redirects to /play/. Count only its destination.
const arcadePages = CLIENT_SOURCE_PATHS.filter(path => path !== 'play/hub.html' && /^play\/[^/]+\.html$/.test(path));
const arcadeConnectPolicy = "connect-src 'self'";
const contentPages = ['index.html', 'qr/index.html', ...arcadePages];

function collectorTag(origin, page, version) {
    return `<script defer src="${page === '/' ? '' : '../'}site-analytics.js?v=${version}" data-rad-dad-analytics="${origin}/count" data-page="${page}"></script>`;
}

export async function addRadDadAnalytics(clientRoot, origin) {
    const version = origin
        ? createHash('sha256').update(await readFile(join(clientRoot, 'site-analytics.js'))).digest('hex').slice(0, 16)
        : '';
    const songbookPath = join(clientRoot, 'songbook/index.html');
    const songbook = await readFile(songbookPath, 'utf8');
    // Preview fixtures reuse this helper with placeholder HTML. Only the real
    // redirect page carries the Songbook host, and that page must be stamped.
    // Strip first so a checked-in collector is replaced or removed, never doubled.
    const strippedSongbook = stripRadDadAnalytics(songbook);
    if (!origin) {
        if (strippedSongbook !== songbook) await writeFile(songbookPath, strippedSongbook);
    } else if (songbook.includes('rad-dad-songbook.jeffstory007.chatgpt.site')) {
        const stamped = strippedSongbook.replace(
            '<html lang="en">',
            `<html lang="en" data-rad-dad-analytics="${origin}/count">`
        );
        if (stamped === strippedSongbook || stamped.split('data-rad-dad-analytics=').length !== 2) {
            throw new Error('Cannot stamp the Songbook redirect with the analytics endpoint.');
        }
        if (stamped !== songbook) await writeFile(songbookPath, stamped);
    }

    for (const file of contentPages) {
        const path = join(clientRoot, file);
        const original = await readFile(path, 'utf8');
        let html = stripRadDadAnalytics(original);
        if (!origin) {
            if (html !== original) await writeFile(path, html);
            continue;
        }
        const page = `/${file.replace(/index\.html$/, '')}`;
        if (html.split('</head>').length !== 2 || html.includes('data-rad-dad-analytics=')) {
            throw new Error(`Expected one clean head for Rad Dad analytics in ${file}.`);
        }
        if (file.startsWith('play/')) {
            const policy = `${arcadeConnectPolicy};`;
            if (html.split(policy).length !== 2) {
                throw new Error(`Cannot set the analytics content policy in ${file}.`);
            }
            html = html.replace(policy, `${arcadeConnectPolicy} ${origin};`);
        }
        const tag = collectorTag(origin, page, version);
        html = html.replace('</head>', `${tag}\n</head>`);
        if (html.split(tag).length !== 2) {
            throw new Error(`Expected one analytics collector in ${file}.`);
        }
        if (html !== original) await writeFile(path, html);
    }
}

export function stripRadDadAnalytics(html) {
    return html
        .replace(/<script\b[^>]+data-rad-dad-analytics="[^"]+"[^>]*><\/script>\s*/g, '')
        .replace(/\sdata-rad-dad-analytics="[^"]+"/g, '')
        .replace(/connect-src 'self' https:\/\/[a-z0-9-]+\.goatcounter\.com;/g, `${arcadeConnectPolicy};`);
}
