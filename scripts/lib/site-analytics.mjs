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

export async function addRadDadAnalytics(clientRoot, origin) {
    if (!origin) return;
    const songbookPath = join(clientRoot, 'songbook/index.html');
    const songbook = await readFile(songbookPath, 'utf8');
    // Preview fixtures reuse this helper with placeholder HTML. Only the real
    // redirect page carries the Songbook host, and that page must be stamped.
    if (songbook.includes('rad-dad-songbook.jeffstory007.chatgpt.site')) {
        const stamped = songbook.replace(
            '<html lang="en">',
            `<html lang="en" data-rad-dad-analytics="${origin}/count">`
        );
        if (stamped === songbook || !stamped.includes(`data-rad-dad-analytics="${origin}/count"`)) {
            throw new Error('Cannot stamp the Songbook redirect with the analytics endpoint.');
        }
        await writeFile(songbookPath, stamped);
    }
    for (const file of ['index.html', 'qr/index.html', ...arcadePages]) {
        const path = join(clientRoot, file);
        const page = `/${file.replace(/index\.html$/, '')}`;
        let html = await readFile(path, 'utf8');
        if (html.split('</head>').length !== 2 || html.includes('data-rad-dad-analytics=')) {
            throw new Error(`Expected one clean head for Rad Dad analytics in ${file}.`);
        }
        if (file.startsWith('play/')) {
            html = html.replace(`${arcadeConnectPolicy};`, `${arcadeConnectPolicy} ${origin};`);
            if (!html.includes(`${arcadeConnectPolicy} ${origin};`)) {
                throw new Error(`Cannot set the analytics content policy in ${file}.`);
            }
        }
        html = html.replace('</head>', `<script defer src="/site-analytics.js" data-rad-dad-analytics="${origin}/count" data-page="${page}"></script>\n</head>`);
        await writeFile(path, html);
    }
}

export function stripRadDadAnalytics(html) {
    return html
        .replace(/<script\b[^>]+data-rad-dad-analytics="[^"]+"[^>]*><\/script>\s*/g, '')
        .replace(/\sdata-rad-dad-analytics="[^"]+"/g, '')
        .replace(/connect-src 'self' https:\/\/[a-z0-9-]+\.goatcounter\.com;/g, `${arcadeConnectPolicy};`);
}
